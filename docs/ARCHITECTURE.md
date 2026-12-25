# Architecture and implementation plan

Secure Login System with Two-Factor Authentication (2FA)
Information Security semester project by Muhammad Aazim (70269) and Amna Ghafoor (70265)

## 1. Overview

```
Browser (React + Vite, :5180)
   |  /api/* proxied by Vite, so the browser sees one origin
   v
Express API (:5050)
   helmet -> cookies -> origin + CSRF check -> rate limit -> Zod -> controller -> service
   |
   v
MySQL (mysql2 pool, prepared statements)
```

Ports 5173, 5000 and 3306 are deliberately avoided so the project can run next to other local projects.

Online, Vercel serves the built React site and runs the same Express app as a function, on one address:

```
Browser --HTTPS--> Vercel (site + /api function, Singapore) --TLS--> TiDB Cloud
```

On Railway, one container serves the built React site and the API on the same address, and MySQL is a second service in the same private network:

```
Browser --HTTPS--> Railway edge --> app container (site + /api) --WireGuard--> MySQL
```

## 2. Folder structure

```
backend/
  database/schema.sql     importable schema
  src/config              environment, connection pool
  src/routes              URL -> middleware -> controller
  src/controllers         HTTP only: read request, set cookies, send JSON
  src/services            business rules and SQL
  src/middleware          auth, CSRF, rate limits, validation, errors
  src/validators          Zod schemas
  src/utils               AES-256-GCM, hashing, errors, cookies
  tests                   integration tests against a real test database
frontend/
  src/pages, components, context, services
```

## 3. Database

| Table | Purpose |
| --- | --- |
| `users` | Profile, bcrypt hash, failure counter, lock expiry |
| `user_two_factor` | One row per user: encrypted TOTP secret, enabled flag, last used time step |
| `backup_codes` | Keyed hashes of recovery codes with `used_at` |
| `sessions` | Server-side record of each session, so logout really revokes it |
| `two_factor_challenges` | Short-lived, single-use step between password and OTP |
| `login_attempts` | Attempts per submitted email (as a keyed hash) and IP, used for throttling |
| `login_history` | What the user sees in the dashboard |
| `rate_limits` | Request counters shared by every running copy of the API |
| `password_reset_tokens` | SHA-256 of single-use, expiring tokens |

`sessions` and `two_factor_challenges` are additions to the suggested list. A JWT alone cannot be revoked or used once; a database row can.

## 4. Login flow

1. `POST /api/auth/login` checks the password. Unknown emails are compared with a dummy bcrypt hash so timing and the message are the same.
2. Without 2FA: a session row is created and its JWT is set in an HTTP-only cookie.
3. With 2FA: no session. A challenge row is created and a separate, restricted, 5-minute cookie is set. Protected routes do not accept it.
4. `POST /api/auth/2fa/verify` locks the challenge row, checks expiry, attempts and prior use, then verifies the TOTP or backup code. Only then is a session created and the challenge consumed, in one transaction.

## 5. Security decisions

| Threat | Control |
| --- | --- |
| Password theft from the database | bcrypt, cost 12 |
| TOTP secret theft from the database | AES-256-GCM, random IV, user ID bound as additional data |
| Token theft through XSS | HTTP-only cookies, React escaping, Content Security Policy |
| CSRF | SameSite=Strict, Origin check, and a signed double-submit token |
| SQL injection | Prepared statements only |
| Password guessing | Per-IP rate limit, per-account lockout |
| OTP guessing | Five attempts per challenge, failures count toward the account lockout |
| OTP replay | Last accepted time step is stored; the same code is refused twice |
| Account enumeration | Same response for wrong email, wrong password, locked account and forgot-password |
| Reading or faking the database connection | TLS with certificate and host name checks, required when MySQL is on another computer. The one exception is Railway's private network, which is encrypted with WireGuard |
| A break-in to the running website reaching the whole database server | The site uses an account that can only read and write rows. The administrator's login is removed before it starts |
| Stolen session after a password change | Other sessions are revoked |

Registration does say when an email already exists, because the specification requires duplicate rejection. It is rate limited.

## 6. Library choices

- `otplib` instead of `speakeasy`: speakeasy has not been released since 2017, and the brief allows a maintained alternative.
- Password reset email uses `nodemailer`. Without SMTP settings, development mode writes the message to `backend/.mail/` (ignored by Git), so the token never appears in logs. `MAIL_MODE=brevo` sends over HTTPS for hosts that block SMTP.

## 7. Phases

1. Inspect the workspace
2. This plan
3. MySQL and backend configuration
4. Registration and password login
5. TOTP setup and verification
6. Backup codes
7. Dashboard, history and password management APIs
8. React frontend
9. Hardening
10. Automated tests and browser check
11. README and final instructions
