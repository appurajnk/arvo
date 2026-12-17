# Arvo

A unified CRM and project-management tool for an advertising agency: client brands, campaigns, employee assignments, approvals, and a Jira-style project tool (backlog, sprints, kanban, table view, burndown) in one app with one task model.

- **Stack**: Next.js 15 (App Router, TypeScript), Prisma, PostgreSQL, Auth.js (Google sign-in), Tailwind CSS
- **Deploy**: one Docker image (no compose), PostgreSQL as a separate database, built for Coolify
- **Design decisions**: see [PLAN.md](PLAN.md)

## How it fits together

```
Client brand → Project → Campaign (an epic) → Task → Subtask
```

- A **task** is one record everywhere. It can be a quick standalone assignment, or live in a project where it appears in the backlog, sprints, board and table. A task created from the CRM screens and one created in a project are the same thing.
- A **campaign** is an epic inside a brand's project, with promotion type, dates, budget and status.
- **Roles** are fully custom: a matrix of module × action with a scope (own / member / all). A person can hold several roles and picks one **persona** after signing in; only that role's permissions apply.
- The **platform admin** configures everything else in the app: Google sign-in, file storage (S3 / Cloudflare R2), email (SMTP / SendGrid), AI key, branding, locale, reminders.

## Configuration

Only four environment variables exist. Everything else is set in the platform panel and stored encrypted in the database.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | Long random string. Signs sessions and derives the key that encrypts stored secrets. **Do not change it later** or stored secrets become unreadable. |
| `PLATFORM_ADMIN_EMAIL` | Google account that becomes the platform admin on first start |
| `APP_URL` | Public URL, no trailing slash, e.g. `https://arvo.example.com` |

## First run

1. Start the app. Migrations run automatically, then the default agency, roles, the platform admin and demo data are created.
2. Until Google sign-in is configured, `<APP_URL>/setup` is open. It asks for the platform admin email (the `PLATFORM_ADMIN_EMAIL` value) instead of a token, so nothing changes between restarts.
3. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials) create an **OAuth client ID** of type *Web application* and add this **Authorised redirect URI**:
   `<APP_URL>/api/auth/callback/google`
4. Open `<APP_URL>/setup`, enter the platform admin email, the client ID and the client secret. The page closes once they are saved.
5. Sign in with the `PLATFORM_ADMIN_EMAIL` Google account. Choose **Platform Admin** to configure storage, email and branding, or **Admin** to use the workspace.
6. Invite people under **Agency → Employees**. Sign-in is refused for any Google account that has not been added there.

Demo brands, people, projects and tasks are loaded on first start. Remove them under **Platform → Demo data**.

## Run locally with Docker

```bash
docker network create arvo
docker run -d --name arvo-db --network arvo -e POSTGRES_USER=arvo -e POSTGRES_PASSWORD=arvo -e POSTGRES_DB=arvo postgres:17-alpine

docker build -t arvo .
docker run --rm --name arvo --network arvo -p 3000:3000 \
  -e DATABASE_URL=postgresql://arvo:arvo@arvo-db:5432/arvo \
  -e AUTH_SECRET=$(openssl rand -hex 32) \
  -e PLATFORM_ADMIN_EMAIL=you@gmail.com \
  -e APP_URL=http://localhost:3000 \
  arvo
```

Then follow *First run* using `http://localhost:3000`. For local testing the Google redirect URI is `http://localhost:3000/api/auth/callback/google`.

## Deploy on Coolify

1. Create a **PostgreSQL** database resource and copy its internal URL.
2. Create an **Application** from this repository with build pack **Dockerfile**, exposed port **3000**, and your domain.
3. Add the four environment variables above (`DATABASE_URL` = the internal URL).
4. Health check path: `/api/health`.
5. Add three **Scheduled Tasks** on the application (they run inside the app container):

| Name | Command | Frequency |
|---|---|---|
| Deadline reminders | `node scripts/jobs.mjs reminders` | `0 9 * * *` |
| Sprint snapshots | `node scripts/jobs.mjs snapshots` | `55 23 * * *` |
| Email outbox | `node scripts/jobs.mjs outbox` | `*/5 * * * *` |

Reminders create in-app notifications (and emails when email is configured). Snapshots feed the burndown chart. The outbox job sends queued emails.

## File storage notes

Uploads go straight from the browser to the bucket using short-lived signed URLs, so the bucket needs a CORS rule that allows `PUT` and `GET` from your `APP_URL` origin:

```json
[{ "AllowedOrigins": ["https://arvo.example.com"], "AllowedMethods": ["GET", "PUT"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600 }]
```

For Cloudflare R2 use endpoint `https://<account-id>.r2.cloudflarestorage.com` and region `auto`.

## Work limits, time tracking and phone notifications

**Work limits** (platform panel → Work limits). Each person may have a set number of tasks in progress (default 1) and on pause (default 2) at once; 0 switches a limit off. A move or pause that would go over is refused with a message saying what to finish, pause or move back first. Every in-progress column counts, including review columns. Campaigns are not limited, and a task with subtasks does not use a slot itself.

**Automatic timer.** The timer starts when a task enters an in-progress column, stops while it is paused (Pause / Resume on the card and in the task view) and ends when the task is done. It counts clock time, so a task left in progress overnight keeps counting. Results are under **Time analytics** in the agency app, for roles with the Reports permission.

**Phone notifications through ntfy** (agency app → Phone notifications, needs "Agency settings: Manage"). The agency admin switches it on, chooses the server (https://ntfy.sh by default, or a self-hosted ntfy server with an optional access token) and which kinds of alert go to phones. Each person then opens Notifications → "Notifications on your phone" and presses "Set up my phone", which shows a 6-digit code and a QR code. On the phone they open `/pair` (or scan the QR code), enter the code, and the page hands their private topic to the ntfy app: one tap on Android, copy and paste on iPhone. The code works once and expires after 10 minutes; the phone does not need to be signed in. Topics are five short made-up words (for example `arvo-leda-fudi-pano-pezo-jibu`) so they can also be typed by hand. Topic names act like passwords: anyone who knows one can read that person's alerts, and alert text passes through the ntfy server.

**Google Drive links.** A task can hold links to Drive, Docs, Sheets, Slides and Forms. If the file is shared as "Anyone with the link", its title and preview image are shown. The server only ever requests drive.google.com and docs.google.com.

Database tests for the limits and timer run when `TEST_DATABASE_URL` points at a migrated PostgreSQL: `TEST_DATABASE_URL=... npx vitest run tests/db.test.ts`.

## Development

```bash
npm install
cp .env.example .env        # fill in the four variables
npx prisma migrate deploy
npm run dev
npm test                    # unit tests (permissions, sprint maths, encryption)
npm run typecheck
```

## Manual test checklist

1. Sign in as the platform admin → persona picker shows *Platform Admin* and *Admin*.
2. Try a Google account that was not invited → sign-in is refused with an explanation.
3. **Employees**: invite a person with two roles → they get a persona picker and can switch from the top bar.
4. **Roles & permissions**: create a role limited to "own" tasks → that persona sees only its own work and menus.
5. **Client brands** → add a brand. **Projects** → create a project for it. **Campaigns** → add a campaign.
6. **New task** with no project → appears in *All tasks*, *My work* and the *All work board*. Open it and choose a project → it gets a key (e.g. `FM-12`) and appears in that project's backlog.
7. Backlog: create a sprint, drag tasks in, start it. Board: drag cards between columns. Table: sort and filter. Complete the sprint and check Reports (burndown, velocity).
8. Submit a task for review → approve or request changes from **Approvals**.
9. Upload a file to a task (needs storage configured). Send a test email (needs email configured). Test the AI connection.
10. Run `node scripts/jobs.mjs reminders` in the container → assignees of due and overdue tasks get notifications.
