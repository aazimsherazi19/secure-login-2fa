import { policy } from '../config/env.js';
import { query, queryOne, withTransaction } from '../config/db.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { CHALLENGE, readToken, signToken } from '../utils/tokens.js';
import {
  assertIpAllowed, clearAccountFailures, recordAccountFailure, recordAttempt, recordHistory,
} from './activity.service.js';
import { comparePassword, hashPassword } from './password.service.js';
import { createSession } from './session.service.js';
import { consumeCode } from './two-factor.service.js';

// One message for unknown email, wrong password and locked account, so none of them can be told apart.
const loginRejected = () =>
  new AppError(
    401, 'LOGIN_FAILED',
    'Email or password is incorrect. After several failed attempts, an account is locked for 15 minutes.',
  );
const challengeInvalid = () =>
  new AppError(401, 'CHALLENGE_INVALID', 'This verification has expired or was already used. Log in again.');

export async function register({ fullName, email, password }) {
  const duplicate = () =>
    new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists.', {
      email: 'An account with this email already exists',
    });
  if (await queryOne('SELECT id FROM users WHERE email = ?', [email])) throw duplicate();
  const hash = await hashPassword(password);
  try {
    const result = await query('INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)', [fullName, email, hash]);
    return { id: result.insertId, fullName, email };
  } catch (error) {
    // Two registrations at the same moment: the unique key decides.
    if (error.code === 'ER_DUP_ENTRY') throw duplicate();
    throw error;
  }
}

const findForLogin = (field, value, executor) =>
  queryOne(
    `SELECT u.id, u.email, u.password_hash, COALESCE(u.locked_until > UTC_TIMESTAMP(), FALSE) AS is_locked,
            COALESCE(t.is_enabled, FALSE) AS has_two_factor
       FROM users u LEFT JOIN user_two_factor t ON t.user_id = u.id
      WHERE u.${field === 'id' ? 'id' : 'email'} = ?`,
    [value],
    executor,
  );

async function completeLogin(user, client, method, tx) {
  await clearAccountFailures(user.id, tx);
  await recordAttempt(user.email, client, true, tx);
  await recordHistory(user.id, client, { successful: true, method }, tx);
  return createSession(user.id, tx);
}

export async function login({ email, password }, client) {
  await assertIpAllowed(client);
  const user = await findForLogin('email', email);
  const matches = await comparePassword(password, user?.password_hash);
  // Read again: parallel guesses may have locked the account while bcrypt was running.
  const current = user && (await findForLogin('id', user.id));

  if (!current || current.is_locked || !matches) {
    await recordAttempt(email, client, false);
    if (current) {
      const reason = current.is_locked ? 'account_locked' : 'wrong_password';
      await recordHistory(current.id, client, { successful: false, method: 'password', reason });
      if (!current.is_locked) await recordAccountFailure(current.id);
    }
    throw loginRejected();
  }

  if (current.has_two_factor) {
    const id = randomToken();
    await query(
      `INSERT INTO two_factor_challenges (user_id, token_hash, expires_at)
       VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))`,
      [current.id, sha256(id), policy.challengeSeconds],
    );
    return { challengeToken: signToken(CHALLENGE, id, current.id, policy.challengeSeconds) };
  }
  return { sessionToken: await withTransaction((tx) => completeLogin(current, client, 'password', tx)) };
}

const findChallenge = (claims, executor, lock = '') =>
  queryOne(
    `SELECT id, user_id, attempts, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at) AS seconds_left FROM two_factor_challenges
      WHERE token_hash = ? AND user_id = ? AND consumed_at IS NULL AND expires_at > UTC_TIMESTAMP()${lock}`,
    [sha256(claims.id), claims.userId],
    executor,
  );

export async function describeChallenge(token) {
  const claims = readToken(CHALLENGE, token);
  const challenge = claims && (await findChallenge(claims));
  if (!challenge) throw challengeInvalid();
  // Seconds rather than a time of day, because the clocks of the database and the browser can differ.
  return { secondsLeft: Number(challenge.seconds_left), attemptsLeft: policy.challengeMaxAttempts - challenge.attempts };
}

export async function verifyChallenge(token, input, client) {
  const claims = readToken(CHALLENGE, token);
  if (!claims) throw challengeInvalid();
  await assertIpAllowed(client);

  // Failures are returned, not thrown, because throwing would roll back the attempt counters.
  const outcome = await withTransaction(async (tx) => {
    // The row lock makes simultaneous submissions wait, so only one can complete the challenge.
    const challenge = await findChallenge(claims, tx, ' FOR UPDATE');
    if (!challenge) return { invalid: true };
    const close = () =>
      query('UPDATE two_factor_challenges SET consumed_at = UTC_TIMESTAMP() WHERE id = ?', [challenge.id], tx);

    const user = await findForLogin('id', challenge.user_id, tx);
    if (user.is_locked || !user.has_two_factor) {
      await close();
      return { invalid: true };
    }
    if (await consumeCode(user.id, input, tx)) {
      await close();
      return { sessionToken: await completeLogin(user, client, input.method, tx) };
    }

    const attemptsLeft = policy.challengeMaxAttempts - challenge.attempts - 1;
    await query('UPDATE two_factor_challenges SET attempts = attempts + 1 WHERE id = ?', [challenge.id], tx);
    if (attemptsLeft <= 0) await close();
    await recordAttempt(user.email, client, false, tx);
    await recordAccountFailure(user.id, tx);
    await recordHistory(user.id, client, { successful: false, method: input.method, reason: 'wrong_code' }, tx);
    return { attemptsLeft };
  });

  if (outcome.sessionToken) return outcome.sessionToken;
  if (outcome.invalid || outcome.attemptsLeft <= 0) throw challengeInvalid();
  throw new AppError(401, 'WRONG_CODE', 'That code is not correct or was already used.', {
    code: `${outcome.attemptsLeft} ${outcome.attemptsLeft === 1 ? 'try' : 'tries'} left`,
  });
}

export async function cancelChallenge(token) {
  const claims = readToken(CHALLENGE, token);
  if (claims) {
    await query(
      'UPDATE two_factor_challenges SET consumed_at = UTC_TIMESTAMP() WHERE token_hash = ? AND consumed_at IS NULL',
      [sha256(claims.id)],
    );
  }
}
