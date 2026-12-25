# Secure Login System with Two-Factor Authentication (2FA)

Information Security semester project

- Muhammad Aazim (70269)
- Amna Ghafoor (70265)

A full-stack login system: React and Tailwind CSS in front, Express and MySQL behind. Users register, log in, protect their account with Google Authenticator or Microsoft Authenticator, and can recover with single-use backup codes.

The design and the reasons behind it are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## What you need

- Node.js 22 or newer
- MySQL 8.0 or newer, or a free TiDB Cloud Starter database (MariaDB, including the one in XAMPP, is not supported)

## First-time setup

Run these from the project folder.

### 1. Install packages and create secrets

```powershell
npm run setup
```

This also creates `backend/.env` with new random passwords and keys. It never replaces an existing `.env`. The file is private: do not share or commit it.

### 2. Database

Choose one.

**A. Portable MySQL, no installation**

1. Download the "Windows (x86, 64-bit), ZIP Archive" of MySQL 8.4 from <https://dev.mysql.com/downloads/mysql/8.4.html>.
2. Unpack it into a folder named `.mysql` inside this project, so that `.mysql/mysql-8.4.x-winx64/bin/mysqld.exe` exists.
3. Start it and leave the window open:

```powershell
npm run mysql
```

**B. A MySQL server you already have**

In `backend/.env`, set `DB_PORT` (usually `3306`), `DB_ADMIN_USER` and `DB_ADMIN_PASSWORD`.

**C. TiDB Cloud Starter, free and shared by several computers**

TiDB is compatible with MySQL but is a different database product, so check that your course accepts it.

1. Create a Starter instance at <https://tidbcloud.com>.
2. Choose **Connect**, then **Generate Password**.
3. In `backend/.env`, set `DB_HOST`, `DB_PORT=4000`, `DB_ADMIN_USER` (with its prefix, like `3pTAoNNegb47Uc8.root`), `DB_ADMIN_PASSWORD` and `DB_SSL=verify-full`. `DB_SSL_CA` stays empty. Leave `DB_NAME=secure_login` as it is: it is not the name of your TiDB instance.

`npm run db:init` adds the same prefix to `DB_USER` for you.

**D. Another cloud MySQL server**

Use a provider that offers MySQL 8. In `backend/.env`, set `DB_HOST`, `DB_PORT`, `DB_ADMIN_USER` and `DB_ADMIN_PASSWORD` from the provider, and `DB_SSL=verify-full`. If the provider gives you a CA certificate, save it as `backend/ca.pem` and set `DB_SSL_CA=ca.pem`. The backend refuses to reach another computer without TLS.

For C and D: every computer that shares the database needs the same `backend/.env`, because the keys in it decrypt the stored 2FA secrets. Pass it on privately, never through Git or a group chat. Allow only the addresses you need in the provider's firewall.

### 3. Create the tables

In a second window:

```powershell
npm run db:init
```

This creates `secure_login`, a separate `secure_login_test` for the automated tests, and an application account that can only read and write rows.

The schema can also be imported by hand from [backend/database/schema.sql](backend/database/schema.sql). In that case, create the account named in `DB_USER` yourself.

## Run it

Start MySQL first (`npm run mysql` for option A). A cloud database only needs an internet connection. Then choose one.

For a demonstration, everything on <http://localhost:5050>:

```powershell
npm run build
```

```powershell
npm start
```

For development, with live reload on <http://localhost:5180>:

```powershell
npm run dev
```

Password reset links use `APP_URL` in `backend/.env`. It is `http://localhost:5180` at first. Change it to `http://localhost:5050` when you use `npm start`.

## The online version on Vercel

<https://secure-login-2fa.vercel.app>

The code is in a private GitHub repository. Vercel serves the React site and runs the API as one function in Singapore, next to the TiDB database. The online and local versions share that database, so an account works in both.

To publish a change, push it to the `main` branch, and Vercel updates the site in about a minute:

```powershell
git add -A
git commit -m "Describe the change"
git push
```

Run `npm test` before pushing. Vercel does not run the tests.

- `vercel.json` holds the build and header settings, and `api/index.mjs` starts the API.
- The settings are in the Vercel project under **Settings, Environment Variables**, for Production only. The encryption keys must stay the same as in `backend/.env`, or stored 2FA secrets stop working. The database administrator's login is not there.
- After a change to `backend/database/schema.sql`, run `npm run db:init` on this computer.
- `MAIL_MODE=off` turns off password reset by email until an email account is set up.

## Put it on the internet with Railway

This is optional and has not been tried yet: the project runs on your own computer with the database from step 2.

One Railway project holds two services: MySQL, and one app service that serves both the React site and the API. They share one address, so the login cookies stay `SameSite=Strict`. The database stays private inside the project. Anyone can use the site from anywhere, but nobody can reach the database directly.

1. At <https://railway.com>, create a project and add **MySQL**. Keep the service name `MySQL`.
2. Add an empty service for the app. In **Settings, Networking**, generate a domain. Do this before the first deployment.
3. Create the settings file:

```powershell
npm run railway:env
```

4. Open the app service's **Variables**, choose **Raw Editor**, and paste the contents of `backend/.env.railway`. Keep that file private and keep a copy.
5. Install the [Railway CLI](https://docs.railway.com/cli), then sign in, choose the project and app service, and upload:

```powershell
railway login
```

```powershell
railway link
```

```powershell
railway up
```

Railway builds the `Dockerfile`. On each start the container creates any missing tables, forgets the database administrator's login, and then starts the site.

Railway's Free plan gives $5 of use a month, puts idle services to sleep and stops them when the $5 is spent. The first visit after a pause can be slow or show an error once, so open the site a few minutes before a demonstration.

## Password reset emails

With `MAIL_MODE=file`, each email is saved as a text file in `backend/.mail`. Open the newest one and follow its link. To send real email, set `MAIL_MODE=smtp` and the `SMTP_` values.

Railway blocks SMTP below its Pro plan. There, use [Brevo](https://www.brevo.com), which has a free plan: verify a sender address, create an API key, and set `MAIL_MODE=brevo`, `BREVO_API_KEY` and `MAIL_FROM=Secure Login <your verified address>`. Mail from a Gmail or similar address may land in spam. Until this is set, the deployed site cannot deliver reset emails.

## Demonstration script

1. Register an account, then log in. There is one step, and the dashboard shows a warning.
2. Choose **Turn on 2FA**, confirm the password and scan the QR code with an authenticator app.
3. Enter the code and save the backup codes.
4. Log out and log in again. The password alone no longer opens the dashboard: try `/dashboard` before entering the code.
5. Log out, log in and choose **Use a backup code**. Try the same code again: it is refused.
6. Enter a wrong password five times. The right password is then refused for 15 minutes.
7. Open **Login history** to see every attempt.

To unlock an account early, reset its password.

## Tests

The database must be reachable. With a cloud database the tests take about two minutes.

```powershell
npm test
```

The tests call the real API against the real `secure_login_test` database. They erase that database first, and never touch `secure_login`.

| Required scenario | Test file |
| --- | --- |
| Registration, duplicate email | `auth.test.js` |
| Login without 2FA, wrong password | `auth.test.js` |
| 2FA setup, wrong code, valid code | `two-factor.test.js` |
| Expired challenge, reused challenge | `two-factor.test.js` |
| Backup code login, reused backup code | `two-factor.test.js` |
| Rate limits, account lockout | `brute-force.test.js` |
| Dashboard without login, logout | `auth.test.js` |
| Reset token expiry and reuse | `password.test.js` |

`db-tls.test.js` and `hosting.test.js` cover the database connection rules and the settings used on Railway.

## API

All addresses start with `/api`. Requests that change something need the `X-CSRF-Token` header from `GET /auth/csrf`.

| Method and path | Purpose | Login needed |
| --- | --- | --- |
| `POST /auth/register` | Create an account | No |
| `POST /auth/login` | Step 1: password | No |
| `GET /auth/2fa/challenge` | Time and tries left | Challenge |
| `POST /auth/2fa/verify` | Step 2: authenticator or backup code | Challenge |
| `POST /auth/logout` | End the session | No |
| `POST /auth/forgot-password` | Request a reset link | No |
| `POST /auth/reset-password` | Set a new password with the link | No |
| `GET /auth/me` | Current user | Yes |
| `GET /user/dashboard` | Dashboard data | Yes |
| `GET /user/login-history` | Login history | Yes |
| `PATCH /user/profile` | Change name | Yes |
| `POST /user/password` | Change password | Yes |
| `POST /2fa/setup` | Create a secret and QR code | Yes, and password |
| `POST /2fa/enable` | Confirm the first code | Yes |
| `POST /2fa/disable` | Turn 2FA off | Yes, password and code |
| `POST /2fa/backup-codes` | Replace backup codes | Yes, password and code |

## Before using it on another host

- Serve it over HTTPS and set `COOKIE_SECURE=true`, `NODE_ENV=production`, `APP_ORIGINS` and `APP_URL`.
- Set `TRUST_PROXY` to the number of proxies in front of it, or `CLIENT_IP_HEADER` to a header the proxy always overwrites, so that the real client address is recorded.
- Set `MAIL_MODE=smtp` or `MAIL_MODE=brevo`.
- Keep a safe copy of `TOTP_ENCRYPTION_KEY` and `HASH_PEPPER`. Without them, authenticator codes and backup codes stop working.

## Known limits

- Anyone who knows an email address can lock that account for 15 minutes by entering wrong passwords. Resetting the password unlocks it.
- Registration says when an email is already in use, because the assignment requires it.
- The general limit of 200 requests a minute is counted separately by each running copy of the API. All other limits, and the account lockout, are kept in the database.

## Problems

| Message | What to do |
| --- | --- |
| Cannot use the database | Start MySQL, or check your internet connection for a cloud database. Then run `npm run db:init` |
| MySQL was not found in the .mysql folder | Follow option A above |
| Port 5050, 5180 or 3307 is in use | Close the other program. To move the API, change `PORT` in `backend/.env` and the address in `frontend/vite.config.js` |
| Authenticator codes are refused | Turn on automatic date and time on the phone and the computer |
