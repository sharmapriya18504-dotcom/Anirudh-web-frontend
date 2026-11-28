# Production readiness

Audit date: 13 November 2026. This is a read-only checklist for the Next.js app in this directory. Nothing was deployed. The local database, schema, environment files, DNS, and the live Vite site were not changed.

Local preview: http://localhost:3023

The directory is still linked to the existing Vercel project `anirudh-kumar` (`https://anirudh-kumar.vercel.app`). Do not deploy from this link. Do not attach `https://anirudhkumar.in` or `https://www.anirudhkumar.in`.

## Completed

- Next.js 15.5.29 production build passed on 13 November 2026: compiled successfully, lint finished, 28 static pages.
- `npm audit` reported 0 vulnerabilities. Prisma client and Prisma CLI are 5.22.0. The datasource provider is `mysql`.
- Local MySQL content used by the preview is real. The last dashboard check matched the database: 10 posts, 6 services, 3 case studies, 3 testimonials, 0 enquiries. No dummy visitor, revenue, or growth figures are in the admin dashboard.
- Admin sign-in, logout, session revoke, idle expiry, CSRF, and untrusted-origin rejection were tested locally. The admin cookie is HttpOnly. The CSRF cookie is readable by the page and must be sent as `X-CSRF-Token`.
- The newest local backup exists and was inspected without being imported:
  - `backups/anirudh_cms-2026-11-12T13-23-17-249Z.sql`
  - 216,437 bytes
  - 28 `CREATE TABLE` statements, including `admins`, `blog_posts`, `services`, `admin_sessions`, and `media`
  - `media.cloudinary_public_id` is present
  - 6 ENUM columns, 13 JSON columns, 9 foreign keys
  - 26 `utf8mb4_0900_ai_ci` uses and 11 `utf8mb4_unicode_ci` uses
- Two older backups remain from 11 November 2026. Use the 12 November file for a future copy. Do not import any of them until a new empty hosted database is approved.
- `vercel.json` still says `"framework": "vite"` and rewrites every path to `index.html`. That file was not edited. The live Vite project and `anirudhkumar.in` were not changed.
- A read-only homepage check of `https://anirudh-kumar.vercel.app` during the same day's test run returned the Vite site, not this Next.js app.

## Required before a new hosting project

These are required for the Next.js application itself. Set them only on the new host, after a hosted MySQL 8 database exists. Do not copy the local `DATABASE_URL`, admin password, or `JWT_SECRET`.

| Variable | Role |
|---|---|
| `DATABASE_URL` | Prisma connection string. Shape: `mysql://USER:PASSWORD@HOST:PORT/anirudh_cms?sslaccept=strict&connection_limit=5`. Percent-encode reserved characters in the password. The database must be MySQL 8.0, empty before restore, charset `utf8mb4`. |
| `COOKIE_SECURE` | Must be the exact value `true` on HTTPS. The app adds the Secure flag only when this value is `true`. The local value is not `true`, which is correct for http://localhost:3023. |
| `TRUSTED_ORIGINS` | Comma-separated browser origins allowed to call admin mutations. The code already allows localhost ports 3023 and 3000, `https://anirudhkumar.in`, and `https://www.anirudhkumar.in`. A new `https://` project origin is not in that list. Add only that new origin. Login and other state-changing admin requests from any other origin return 403. |

Leave these unset on the new host:

| Variable | Why it stays unset |
|---|---|
| `CANONICAL_REDIRECT` | Must not be `true`. When it is `true`, `middleware.js` redirects the host `anirudh-kumar.vercel.app` to `https://anirudhkumar.in`. |
| `NEXT_PUBLIC_API_URL` | Leave empty. The browser then calls this same Next.js app. Production `rewrites()` returns an empty list, so the app does not proxy to the local Express server. |
| `NEXT_PUBLIC_CLOUDINARY_*` | Do not create any public Cloudinary variable. The secret must stay server-side. |

## Optional until real accounts exist

### Cloudinary — not configured, upload not tested

The site runs without Cloudinary. Upload, replace, and delete return 503 until all three server variables are set:

- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

Both the root `.env` and `server/.env` currently have these three names present and empty. The cloud name must match `^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`. Uploads are signed with the API secret, sent to `https://api.cloudinary.com/v1_1/<cloud-name>/image/upload`, and stored in the folder `anirudh-kumar`. Deletes use the image destroy endpoint. Accepted files are PNG, JPEG, WEBP, and GIF, at most 5 MB, checked by magic bytes before the credential check. `next.config.mjs` already allows images from `res.cloudinary.com`.

Do not invent credentials. A real upload, replace, and delete remain **not tested**.

### Email — not configured, and the Next.js route does not send mail

`app/api/admin/forgot-password/route.js` always returns 503 with “Email delivery is not configured.” It does not read SMTP variables.

The Express server in `server/` can send mail when these are set, but that server is not part of the Next.js production runtime:

- `SMTP_HOST` (empty locally; mail stays off)
- `SMTP_PORT` (local example uses 587; port 465 is treated as implicit TLS)
- `SMTP_USER`
- `SMTP_PASSWORD`
- `SMTP_FROM` (falls back to `SMTP_USER`)
- `PUBLIC_SITE_URL` (used only to build the reset link)
- `NOTIFY_EMAIL` (optional enquiry alert in the Express public route)

`nodemailer` is imported by `server/src/mail.js` and is not listed in `package.json`. Filling SMTP variables in the Next.js host would not make forgot-password work. Password reset by emailed link stays **not tested** and is not available in the Next.js app until that route is implemented. Admins can still change a known current password while signed in.

## Not used by the Next.js runtime

These exist for the Express server, backups, or tests. Do not treat them as Next.js production requirements and do not copy their local values to the host.

- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` — used by `npm run db:backup` and Express.
- `JWT_SECRET` — the Next.js admin cookie is a random session token stored as a SHA-256 hash. Next.js login does not read this secret.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` — local test and bootstrap values. Production login checks the bcrypt hash in `admins`.
- `CORS_ORIGIN`, `PORT` — Express only. Next.js allows origins through `TRUSTED_ORIGINS` and the fixed list in `src/lib/requestOrigin.js`.

## Database and migration procedure

Prisma 5.22.0 with `provider = "mysql"` matches a hosted MySQL 8.0 database. The schema has 28 mapped tables and 6 enums. It uses JSON, integer foreign keys, `utf8mb4`, `MEDIUMTEXT`, and fractional-second-free `TIMESTAMP(0)` / `DATETIME(0)`.

Use MySQL 8.0. The 12 November dump uses `utf8mb4_0900_ai_ci` on the tables. MySQL 5.7 and MariaDB cannot restore that collation unchanged. Do not use the local server at `127.0.0.1` as production.

The three local migration folders are:

1. `20261111145740_baseline` — marked applied locally. Its SQL was not executed against the existing local database. Do not run it locally.
2. `20261111164600_admin_sessions`
3. `20261111184700_media_cloudinary`

The newest dump already contains the session table and the Cloudinary column. For a future approved copy onto a new empty database:

1. Create an empty MySQL 8.0 database named `anirudh_cms`.
2. Restore `backups/anirudh_cms-2026-11-12T13-23-17-249Z.sql` into that empty database. Do not restore it over the local database.
3. Do not run `prisma migrate dev`, `prisma migrate reset`, `prisma db push`, or `prisma migrate deploy` after that restore. Deploy would try to add objects the dump already has.
4. From the new database only, mark the three folders applied with `prisma migrate resolve --applied`.
5. After restore, remove rows from `admin_sessions` and unused `password_resets`. Keep the content tables and the one admin account. Local session tokens should not be reused on the host.
6. Confirm counts before any launch: posts 10, services 6, case studies 3, testimonials 3, enquiries 0, and one admin. Do not add sample enquiries or analytics.

The dump also contains `LOCK TABLES`, `ALTER TABLE ... DISABLE KEYS`, and a `CREATE DATABASE` statement. Those are normal for this `mysqldump` and are accepted by MySQL 8.0. They were not executed as part of this audit.

## New Vercel project, when deployment is later approved

Do not deploy now. When a new project is created later:

- Create a different Vercel project. Do not run a link or deploy that updates `.vercel/project.json` for `anirudh-kumar`.
- Do not add a custom domain. Leave `anirudhkumar.in` on the current Vite site.
- The current `vercel.json` would build and serve the Vite single-page app. A Next.js project needs the Next.js framework, `next build`, and no catch-all rewrite to `index.html`. Change that only for the new project, in a way that cannot replace the live Vite deployment.
- Set `DATABASE_URL`, `COOKIE_SECURE=true`, and `TRUSTED_ORIGINS` to the new `https://` origin before the first admin login.
- Leave Cloudinary and SMTP empty until real accounts exist.
- Node server routes are required. Admin and public content routes use `runtime = 'nodejs'`.

## Security requirements already in the app

- State-changing admin requests require a trusted `Origin` or `Referer`, a live `ak_admin` session, and a matching `X-CSRF-Token`.
- Missing session returns 401. Missing CSRF, a bad CSRF token, or an untrusted origin returns 403.
- Sessions last 12 hours absolute and 2 hours idle. Password change and reset revoke open sessions.
- Passwords in the Next.js app must be 8 to 72 characters and include a letter and a number. The hash is bcrypt.
- Login lockout is stored in `admins.failed_logins` and `admins.locked_until` after 8 failures. A separate 8-attempt counter is kept in process memory for 15 minutes. On a serverless host that memory counter is not shared between instances. The database lock still applies.
- The memory counter reads the first `X-Forwarded-For` value. That is the value a client can send. Treat the database lock as the durable control.
- `poweredByHeader` is false. Public content is sanitized before it is stored. Drafts are omitted from the public blog and the sitemap.
- Local cookies are not Secure. Production must set `COOKIE_SECURE=true`.

## Pending

- A hosted MySQL 8.0 database and a new `DATABASE_URL` that does not point at `127.0.0.1`.
- A new Vercel project that is not `anirudh-kumar`, with Next.js selected and no custom domain.
- `COOKIE_SECURE=true` and `TRUSTED_ORIGINS` set to that new origin only.
- A decision, at deploy time, about how the new project avoids the Vite rewrite in `vercel.json` without changing the live project.
- Restore of the 12 November backup into the new empty database, followed by `prisma migrate resolve --applied`, then deletion of copied sessions and reset tokens.
- Implementation of forgot-password in the Next.js route if emailed reset is required. SMTP variables alone do not enable it.

## Untested

- Cloudinary upload, replace, and delete with real credentials.
- Email delivery and the forgot-password link. The Next.js route returns 503.
- Any production host, hosted MySQL connection, TLS cookie, or non-local trusted origin.
- Import of the SQL backup. It was inspected only.
