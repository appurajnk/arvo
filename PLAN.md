# Arvo — unified CRM + Project Management (plan)

Product name: **Arvo** (replaces the prototype's "Agency Desk"). Used as the default app name, page titles, package name and Docker image name; the displayed agency name and logo remain configurable in the platform panel.

## Context

An ad agency needs one system to track work assigned to employees across client brands' digital and offline promotions. A single-file HTML prototype (localStorage, fake role switcher) proved the CRM flow. This build turns it into a real multi-user web app and adds a Jira-style project tool, Google login, a platform admin panel, and Coolify deployment. It is one unified CRM and project management tool: one login, one database, one Docker image. There is a single task record — a task created from the CRM and a task created from the project tool are the same thing, visible in both. The same holds for every entity: one set of users/employees, roles, client brands, campaigns, projects, comments, attachments and notifications, shared by the CRM and project screens. Nothing is duplicated between the two sides.

## Decisions confirmed with the user

| Area | Decision |
|---|---|
| Stack | Next.js full-stack (TypeScript), Prisma, PostgreSQL |
| Login | Google only, **invite-only by email**; no dev bypass |
| Tenancy | Single agency now, **tenant-ready** (`organizationId` on every business table) |
| Roles | Fully custom roles: module × action matrix **with data scope** (own / member projects / all); Admin, Account Manager, Employee seeded as editable defaults |
| Personas | Persona = role within an agency (or Platform Admin). A user may hold several roles in one agency; **chooses one after login**, header switcher; only the active role's permissions apply |
| Platform admin | Email seeded in DB; platform admin panel manages all configuration |
| Employees | Employee = invited user (adding an employee is the invitation) |
| CRM vs PM | **One unified task, project optional**: a task always has assignee/deadline/status and can be tagged with brand and campaign. It may stand alone as a quick assignment, or be placed in a project to appear in backlog, sprint, board and table. The CRM task list and each employee's "My work" are views across all tasks. A project optionally belongs to a client brand |
| Campaigns | **A campaign is an epic.** A project belongs to a client brand (or is internal, with no client). Campaigns are the epics inside a brand's project, carrying promo type (digital / offline / both), start and end dates, budget and status, and grouping tasks within that project's shared backlog and sprints. The Campaigns screen is a cross-project list of these epics. Projects may be client campaign work, ongoing brand work with no campaign, or internal agency work |
| PM features | Backlog, sprints, kanban, table view, epics, issue types, subtasks, project keys (FM-12), story points, burndown + velocity, custom columns per project, comments with @mentions, attachments, activity history |
| Approvals | Simple internal review: submit → approve / request changes |
| Notifications | In-app + email |
| Email | SMTP and SendGrid API, selectable in admin panel |
| Files | S3-compatible (AWS S3 or Cloudflare R2), configured in admin panel |
| AI | Config only: Anthropic API key + model + "test connection". No AI features yet |
| Config storage | Everything in DB (encrypted secrets), including Google OAuth keys via first-run setup screen with one-time setup token |
| Deploy | Single **Dockerfile, no compose**; PostgreSQL as a Coolify-managed DB; reminders via **Coolify Scheduled Task** |
| Seed | Demo data (prototype's brands/employees/campaigns/tasks + a sample project with sprint), removable from admin panel; ₹ / Asia/Kolkata defaults, changeable |
| Kanban | **Every task shows on a board.** Besides each project's board there is an agency-wide **All work** board that includes standalone tasks with no project, filterable by brand, campaign, project and employee. Its columns are the three status categories (To Do / In Progress / Done), since each project has its own custom columns; dragging a project task there moves it to the first column of that category in its project |
| UI | Fresh modern design. Solid **off-white** page background (no gradients). Cards have **no border and no shadow**, rounded corners, and a soft **pastel colour fill**; pastel tints distinguish card kinds (metrics, task types, statuses). Agency name/logo/accent configurable. Dark theme uses muted equivalents of the same pastels |
| Local run | `docker run` Postgres + `docker build`/`docker run` app |

## Architecture

- **Next.js (App Router) + TypeScript**, `output: "standalone"`; server actions / route handlers for mutations; Zod validation.
- **Prisma + PostgreSQL**; `prisma migrate deploy` + idempotent seed run in the container entrypoint.
- **Auth.js (NextAuth v5)** Google provider with *lazy config* — Google client ID/secret are read from the DB per request. JWT session carries `userId` + `activePersonaId`; permissions resolved server-side on every request.
- **UI**: Tailwind + shadcn/ui primitives, dnd-kit (kanban/backlog drag), TanStack Table (table views), Recharts (burndown, velocity, reports).
- **Integrations** (all read from DB settings): `@aws-sdk/client-s3` with presigned upload/download URLs (S3 + R2), `nodemailer` (SMTP), `@sendgrid/mail`, `@anthropic-ai/sdk` (test connection only).

### Environment variables (bootstrap only)
`DATABASE_URL`, `AUTH_SECRET`, `PLATFORM_ADMIN_EMAIL`, `APP_URL`. Nothing else. Secrets stored in DB are AES-256-GCM encrypted with a key derived (HKDF) from `AUTH_SECRET`.

### First-run setup
On first boot the entrypoint seeds the platform admin + default organisation and prints a **one-time setup token** to the container logs (hash stored in DB). `/setup` accepts the token and lets the operator enter Google client ID/secret and shows the exact redirect URI to register. Token is invalidated after use; Google keys are later editable in the platform panel.

### Login flow
Google sign-in → email must match an active invited user (or the platform admin) else rejected → if more than one persona, `/select-persona` (Platform Admin / each agency role) → app. Header switcher changes persona without logging out.

## Data model (Prisma)

- **Platform**: `User`, `Organization`, `Role`, `RolePermission(module, action, scope)`, `Membership(user, org, role)` (multiple per user/org), `PlatformAdmin`, `Setting(key, encryptedValue, orgId?)`, `SetupToken`, `AuditLog`.
- **CRM**: `Client`, `ClientContact`, `CampaignDetail(epicTaskId, promoType, start, end, budget, status)` (extra fields on an epic that is a campaign; there is no separate campaign table), `ApprovalEvent`, configurable lists `Channel`, `Priority`.
- **Task (unified)**: `Task(title, description, clientId?, assignee, reporter, channel?, due, priority, statusCategory, approvalStatus, projectId?, number?, type, epicId?, parentId?, workflowStatusId?, sprintId?, storyPoints?, rank)`, `TaskComment`, `TaskHistory`. Without a project a task uses the default To Do / In Progress / Done statuses; inside a project it uses that project's workflow columns and gets a key such as FM-12. A standalone task can be moved into a project later. A task's campaign is its epic (`epicId`), so assigning a campaign to a task places it in that campaign's project; a standalone task can carry a brand but not a campaign.
- **PM**: `Project(key, clientId?)`, `ProjectMember`, `WorkflowStatus(project, name, category, order)`, `Sprint(state, start, end, goal)`, `SprintSnapshot` (daily remaining points for burndown).
- **Shared**: `Attachment(storageKey, ownerType, ownerId)`, `Notification`, `EmailOutbox`.

Permission modules: clients, campaigns, tasks, approvals, employees, projects, sprints, reports, notifications, orgSettings, roles. Actions: view / create / edit / delete / approve / manage. Scope: own / member / all. One `can(persona, module, action, record?)` helper in `src/lib/permissions.ts` used by every server action, route and nav item.

## Screens

- **Platform admin panel** (`/platform`): organisations, Google OAuth, storage (S3/R2 + test), email (SMTP/SendGrid + send test), AI (Anthropic key/model + test), branding, locale (currency/timezone), reminder timing, demo-data removal, audit log.
- **Agency admin** (`/admin`): employees (invite, assign roles, deactivate), roles & permission matrix, channels/priorities lists.
- **CRM**: dashboard (metrics, attention list, workload, campaign snapshot), clients, campaigns, tasks (all tasks across projects and standalone, "My work", search/filters, CSV export, move to project), approvals, reports, notifications.
- **Projects**: project list, backlog (ranked, drag into sprints, start/complete sprint), kanban board (custom columns, drag), table view (sort/filter/inline edit), issue detail panel (subtasks, comments, attachments, history), epics, reports (burndown, velocity), project settings (members, workflow columns).

## In-app help (requirement)

Users must be able to understand every screen without training.

- **(i) info icon + tooltip**: a reusable `InfoTip` component placed next to page titles, section headings, table column headers, form field labels, metric cards and chart titles. Hovering (or focusing / tapping on touch devices) shows a short plain-language explanation.
- **Legends in the tooltip**: wherever colours, badges or icons carry meaning, the (i) tooltip shows a legend listing each one with its label and meaning — task statuses, priorities, approval states, task types (epic / campaign / story / task / bug / subtask), sprint states, board column categories, overdue markers, permission scopes (own / member / all) and chart series.
- **Field help**: every form field has a clear label and, where not obvious, helper text under it (e.g. what "story points", "project key", "scope" or "from-address" mean, and expected format).
- **Empty states**: each empty list explains what the item is and how to create the first one.
- **Single source**: all help text and legend definitions live in `src/lib/help.ts`, so wording is consistent and editable in one place.
- Accessibility: tooltips are keyboard reachable, have `aria-describedby`, and never hold information that is unavailable elsewhere on touch devices.

## Jobs

`node scripts/jobs.mjs <reminders|snapshots|outbox>` inside the image; triggered by Coolify Scheduled Tasks (deadline reminders + sprint snapshot daily, email outbox every few minutes). No in-app scheduler.

## Layout

```
Dockerfile, docker-entrypoint.sh, .dockerignore, README.md
prisma/schema.prisma, prisma/migrations/, prisma/seed.ts
scripts/jobs.mjs
src/app/(auth)/{login,setup,select-persona}
src/app/(app)/{dashboard,clients,campaigns,tasks,approvals,reports,notifications}
src/app/(app)/projects/[key]/{backlog,board,table,reports,settings}
src/app/(app)/admin/{employees,roles,lists}
src/app/platform/{organizations,auth,storage,email,ai,branding,audit}
src/app/api/{auth,uploads,export,health}
src/lib/{auth,permissions,settings,crypto,storage,mailer,notify,ai,db}.ts
src/components/{ui,board,backlog,table,issue,charts}
tests/
```

## Build order

1. Scaffold, Prisma schema + migration, seed, crypto/settings library, Dockerfile + entrypoint.
2. Setup flow, Google auth, invite check, persona selection/switching, permission engine + tests.
3. Platform admin panel and agency admin (employees, roles matrix).
4. CRM modules, approvals, reports, CSV export.
5. Projects: workflow, issues, backlog/sprints, board, table, epics/subtasks, comments, attachments, burndown/velocity.
6. Notifications, email outbox, jobs.
7. Design polish (light/dark, responsive), README with Google OAuth + Coolify steps.

## Verification

- `vitest`: permission engine (scope rules, persona isolation), crypto round-trip, sprint/burndown calculations, issue ranking.
- Local, as Coolify would run it: `docker run` postgres → `docker build` → `docker run` app; confirm migrations + seed run, `/api/health` is OK, setup token appears in logs, `/setup` accepts it once only.
- Playwright smoke tests for authenticated flows using a session cookie minted in the test harness (test code only — no login bypass in the app).
- Manual checklist in README (needs a Google OAuth client): platform admin login → persona picker → invite employee → non-invited email rejected → create role and verify restricted menus/data → CRM task → submit/approve → create project, backlog, start sprint, drag on board, table edit, complete sprint, burndown → upload attachment to R2/S3 → test email via SMTP and SendGrid → Anthropic test connection → run `jobs.mjs reminders`.

## Needed during testing

Google OAuth client (README will have steps), an S3/R2 bucket + keys, SMTP or SendGrid credentials, and optionally an Anthropic API key — all entered in the platform panel, none in code.
