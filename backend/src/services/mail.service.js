import fs from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { backendRoot, env } from '../config/env.js';

export const mailFolder = path.join(backendRoot, '.mail');

async function saveToFile({ to, subject, text }) {
  await fs.mkdir(mailFolder, { recursive: true });
  const file = path.join(mailFolder, `${new Date().toISOString().replace(/[:.]/g, '-')}.txt`);
  await fs.writeFile(file, `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { mode: 0o600 });
  // The file name only: the message contains a reset token.
  console.log(`[mail] Saved to backend/.mail/${path.basename(file)}`);
}

function smtpSender() {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, requireTLS: env.SMTP_PORT !== 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });
  return (message) => transport.sendMail({ from: env.MAIL_FROM, ...message });
}

// Email over HTTPS, for hosts that block SMTP. Railway does on its Free, Trial and Hobby plans.
async function sendWithBrevo({ to, subject, text }) {
  const [, name, email] = env.MAIL_FROM.match(/^(.*?)\s*<(.+)>$/) ?? [null, 'Secure Login', env.MAIL_FROM];
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name, email }, to: [{ email: to }], subject, textContent: text }),
    signal: AbortSignal.timeout(10_000),
  });
  // The status only: the message contains a reset token.
  if (!response.ok) throw new Error(`Brevo refused the email (HTTP ${response.status}).`);
}

let sender = { file: saveToFile, brevo: sendWithBrevo, smtp: smtpSender() }[env.MAIL_MODE];
export const setMailSender = (replacement) => { sender = replacement; };
export const sendMail = (message) => sender(message);
