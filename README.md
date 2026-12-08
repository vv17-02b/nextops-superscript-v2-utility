# NextOps scaffold generators

This repository provides a backend and frontend generator for a NestJS/Prisma
API and a Next.js admin UI. Both generators use the shared model and DTO
definition in `scaffold-schema.js`, so generated routes, form fields, hook
types, and backend validation rules come from one source.

The generators create project files only. They do not install packages or
start either application.

Run the repeatable scaffold checks from the repository root with:

```powershell
node .\verify-scaffold.js
```

This generates both apps in a temporary directory and checks generator syntax,
generated manifests, relative and aliased imports, auth/session invariants, and
read-only routes. It does not install dependencies or replace backend/frontend builds,
Prisma validation, or integration tests.

## Requirements

- Node.js 20 or later
- MongoDB database for the generated backend

## Generate both applications

Run both commands from this repository's root directory. They create
`nextops-backend` and `nextops-frontend` in the current directory:

```powershell
node .\super-script-backend\deploy.js
node .\super-script-frontend\super-script-frontend.js
```

The shared schema currently defines 16 models, including `Payment`. Run both
generators after changing `scaffold-schema.js`; do not edit the generated
backend/frontend schemas independently. Running a generator again overwrites
its generated files in the matching output folder.

## Configure and run the backend

```powershell
Set-Location .\nextops-backend
npm install
Copy-Item .env.example .env
```

Edit `.env`:

- Set `DATABASE_URL` to your MongoDB connection string.
- Set `JWT_SECRET` to a private random secret of at least 32 characters.
- Set `FRONTEND_URL` to the frontend's exact origin. For local development,
  use `http://localhost:3000`.
- Set `AUTH_COOKIE_SAME_SITE=lax` when the frontend and API are same-site. If
  they are on different sites, set it to `none` and serve both over HTTPS.
- Set `NODE_ENV=production` on the production backend only. This enables the
  Secure authentication cookie; production must use HTTPS.

For example, production `.env` settings:

```dotenv
FRONTEND_URL="https://admin.example.com"
AUTH_COOKIE_SAME_SITE="lax"
NODE_ENV="production"
```

If the frontend and API are hosted on different sites, use
`AUTH_COOKIE_SAME_SITE="none"` instead of `"lax"` and require HTTPS for both.
Keep the API origin in the frontend's `NEXT_PUBLIC_API_URL`.

Validate the Prisma schema, generate Prisma Client, sync the models to
MongoDB, and compile. The generated Prisma scripts explicitly load `.env`
through `dotenv-cli`, which avoids environment-file discovery issues in
Windows Git Bash:

```powershell
npm run prisma:validate
npm run prisma:generate
npm run prisma:push
npm run build
```

## Create the first administrator

Registration is disabled unless `ALLOW_PUBLIC_REGISTRATION="true"` is set.
Create the first administrator with the one-time bootstrap command after
installing dependencies and syncing the database:

```powershell
npm run prisma:generate
npm run prisma:push
$env:BOOTSTRAP_ADMIN_EMAIL = Read-Host "Administrator email"
$securePassword = Read-Host "Administrator password (12-128 characters)" -AsSecureString
$env:BOOTSTRAP_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
try {
  npm run admin:create
} finally {
  Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL -ErrorAction SilentlyContinue
  Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD -ErrorAction SilentlyContinue
  Remove-Variable securePassword -ErrorAction SilentlyContinue
}
```

The command refuses to create an administrator if any `ADMIN` already exists
or the email belongs to an existing account; it does not update existing
users. Do not put bootstrap credentials in `.env`, source control, or a
reusable deployment configuration. The script needs a working database
connection and exits with an error if creation fails.

Start the API:

```powershell
npm run start:dev
```

By default, it listens on port `3001` and uses the `/api` prefix. It provides
`POST /api/auth/register` and `POST /api/auth/login`. Registration accepts
`email`, `password` (12-128 characters), and an optional `name`. Passwords
are stored as Argon2 hashes. Login and registration return a safe user object
and set a 15-minute JWT in an HttpOnly cookie; the JWT is not returned in JSON.
The JWT is backed by a persisted session record. `POST /api/auth/logout`
revokes that session and clears the cookie; `GET /api/auth/session` checks the
current session without returning its internal session token.

## Configure and run the frontend

In a second terminal, from the repository root:

```powershell
Set-Location .\nextops-frontend
npm install
Copy-Item .env.example .env.local
```

Set `NEXT_PUBLIC_API_URL=http://localhost:3001` in `.env.local` (or the
deployed backend origin), then start the UI:

```powershell
npm run typecheck
npm run build
npm run dev
```

Open `http://localhost:3000`. Sign in with an administrator account. The
frontend API client uses `credentials: include`; the browser keeps the
HttpOnly cookie out of JavaScript. Expired or invalid sessions are redirected
to `/login`. CRUD pages provide list, create, edit, and delete operations and
use the shared DTO fields, including JSON, arrays, dates, numbers, and booleans.

## Generated workspace tools

The admin sidebar includes a Database overview backed by the authenticated,
admin-only `GET /api/workspace/database` endpoint. It reports aggregate record
counts for each generated model and does not return collection documents. A
database error is reported as unavailable rather than showing a fabricated
online status. Generated pages use responsive spacing and layouts, and CRUD
tables scroll horizontally on narrow screens. The navigation becomes an
accessible mobile menu on small screens and a fixed sidebar on desktop.

The API Workbench is disabled by default. To enable it for local development,
set `NEXT_PUBLIC_ENABLE_API_WORKBENCH="true"` in `nextops-frontend/.env.local`
and restart the frontend. It tests generated model endpoints through the
shared API client and the existing HttpOnly-cookie session; write requests
require confirmation, and read-only models expose only GET. Keep it disabled
in production unless its use has been explicitly reviewed.

## Access and production notes

All generated CRUD routes require a valid JWT and the `ADMIN` role. Unsafe
requests require an `Origin` or `Referer` matching `FRONTEND_URL`; configure
that value exactly, as the generated CSRF guard rejects requests without a
matching browser origin. CORS allows credentials only for that configured
frontend origin. Helmet security headers are enabled. Authentication routes
are limited to 20 requests per 15 minutes per client IP, with login further
limited to 5 requests per 15 minutes per client IP. These default limits use
in-memory counters per backend process; multiple instances need a shared rate
limit store for consistent enforcement. Configure the reverse proxy's trusted
client IP handling deliberately so the limits use the real client address.

Registration is disabled by default. If deliberately enabled, newly registered
accounts receive `USER` and cannot access admin CRUD routes. The bootstrap
script creates the initial trusted administrator. `ApiHistory`, `Session`, and
`VerificationToken` have read-only admin endpoints; token/password fields and
webhook/payment secrets are excluded from API responses. In production, set
`NODE_ENV=production` and serve the API over HTTPS so the authentication cookie
is Secure. If using
`AUTH_COOKIE_SAME_SITE=none` for cross-site frontend/API hosting, HTTPS is
required and the cookie is always marked Secure. The backend checks the
session record on authenticated requests so logout takes effect server-side;
expired session records are cleaned up daily.

Back up MongoDB regularly using the database provider's supported backup
mechanism, protect backups and credentials separately from the application,
and rehearse restoring into a non-production database. Apply least-privilege
database credentials, keep dependencies and lockfiles current, and monitor
startup and cleanup errors. This scaffold does not implement tenant
isolation: do not expose it as a multi-tenant SaaS until every query and
mutation enforces server-side ownership boundaries and those boundaries have
been tested.

The `Payment` model records a payment attempt linked to an `Order`: provider,
provider payment ID, status, amount, currency, and method. Its admin CRUD
endpoint is `/api/payment`; its generated page, form, types, and hook use the
same field definitions and validation rules as the backend DTO. After
generating or updating the backend schema, run `npm run prisma:generate` and
`npm run prisma:push` from `nextops-backend` so the Payment model exists in the
database.

These routes manage payment records only: they do not charge cards, contact a
payment gateway, or verify payment webhooks. Integrate a payment provider and
verify its server-side callbacks before treating an order as paid. Never store
card numbers or security codes in this model. Webhook configuration secrets
are accepted as write-only values and are omitted from CRUD responses; this
scaffold does not deliver webhooks or verify provider signatures.

## Project-local search and analysis

The generated admin app provides `/search` and `/ai`. Search calls the
authenticated `GET /api/search` endpoint and searches `AgentKnowledgeBase`
titles/content and `ApiHistory` endpoint/method fields using native MongoDB
text indexes. The backend creates these indexes at startup; the MongoDB user
must have permission to create indexes. Search supports a source filter, an
optional project ID filter for knowledge records, and pagination with a
maximum page size of 50. MongoDB text search tokenizes words and may match
documents containing any search term; quoted phrases can be used for phrase
matching. Search is lexical, not semantic/vector search. Knowledge content is
limited to a 1,000 character excerpt in search results. If a text index
already exists on either collection with incompatible options, startup will
fail; inspect and reconcile that index before restarting.

The `/ai` page uses the project's own deterministic rules in the backend:
basic title/description lengths, content word count, target keyword presence,
and simple API history summaries over the latest 500 records. For SEO context
it can match input against up to five `AgentKnowledgeBase` titles for the
selected project. It does not call an LLM, send data to another service, or
require an AI runtime/library. This is a rules-based assistant rather than a
generative AI model: its score is a heuristic and recommendations should be
reviewed. `ApiHistory` summaries include server/client error counts, average
duration, and endpoints with the most server errors; they do not inspect
request bodies or response contents.

The backend automatically records API path, HTTP method, status, and duration
for requests under `/api`. It does not record query strings, request bodies,
headers, cookies, or client IP addresses. Old history is deleted once per day
and at startup according to `API_HISTORY_RETENTION_DAYS` (default 30 days;
allowed range 1-3650). Set this variable in the generated backend `.env` to
choose a different retention period. Cleanup errors are written to backend
logs. Treat this as operational metadata and configure access, backups, and
retention to match your privacy requirements.

Both search and analysis endpoints require an authenticated `ADMIN` account.
Search is available independently; the optional analysis page is disabled by
default. To enable the local rules analyzer, set `AI_ENABLED="true"` in the
generated backend `.env` and restart the backend. No AI package installation
or external AI service configuration is needed.

The frontend generator creates the UI and its dependencies, but it does not
create user-facing ownership policies, account recovery, or refresh tokens.
Review generated data models and access rules, maintain dependency lockfiles,
and run builds and tests before production deployment. Never commit `.env`,
`.env.local`, or real credentials.

## Recommended roadmap

The workspace tools described above are implemented in the generators. The
following items are recommendations for further work, not claims about
features that already exist.

### Priority 1: reliability and verification

1. Add CI that runs both generators in a clean temporary directory, installs
   dependencies from committed lockfiles, validates and generates Prisma
   Client, and builds/typechecks both generated applications on every change.
   Include Windows and Linux jobs.
2. Expand scaffold contract tests to compare shared DTO fields, Prisma models,
   API response shapes, and frontend types. Check that secrets and other
   sensitive properties are excluded from every API response, not only selected
   CRUD services.
3. Add authentication integration tests for disabled-by-default registration,
   successful and failed login, login rate limits, session creation, logout
   revocation, and expired sessions.
4. Add CRUD authorization tests for anonymous users, regular `USER` accounts,
   and `ADMIN` accounts. Verify that read-only models reject POST, PATCH, and
   DELETE.
5. Run real backend and frontend builds, Prisma validation, and integration
   tests after generation. Scaffold assertions and import checks are useful
   fast checks, but do not replace these tests.
6. Keep generated forms under TypeScript checking. The form template should
   widen field kinds to the shared field-kind union so models that use only a
   subset of controls do not narrow unsupported branches to `never`. Re-enable
   backend `noImplicitAny` only after the backend compiles cleanly under that
   setting; do not treat absence of explicit `any` as proof of complete type
   safety.

### Priority 2: authorization and data protection

1. Before marketing the product as multi-tenant SaaS, design and implement
   tenant/organization records, memberships, per-tenant roles, and tenant IDs
   on owned data. Enforce tenant boundaries in every backend read, write,
   search, and background operation; never rely on frontend filters.
2. Add centralized authorization and ownership checks for related records.
   Prevent callers from assigning arbitrary `userId`, `projectId`, or
   `orderId` values to records they do not own or administer.
3. Review sensitive fields on both writes and reads. Hiding a field in API
   responses is not sufficient if generic CRUD can still overwrite it. Store
   webhook secrets securely, expose only whether a secret is configured, and
   provide controlled secret rotation.
4. For multiple backend instances, use a shared rate-limit store such as a
   Redis-backed adapter. Configure trusted proxies only for the actual hosting
   topology and test rate limiting against the correct client IP.
5. Define session management policies: list and revoke active sessions,
   revoke sessions after password changes, limit concurrent sessions if
   appropriate, and audit administrative actions.
6. Review Content Security Policy and other security headers with the actual
   frontend deployment. Store `JWT_SECRET` and `DATABASE_URL` in the hosting
   platform's secret manager rather than in source control or reusable config.

### Priority 3: operations and product capabilities

1. Document a safe schema update process. Add automated MongoDB backups,
   backup-failure alerts, and scheduled restore drills into a non-production
   database.
2. Make generation safer to repeat: provide a dry-run/change report and an
   optional safeguard that detects locally edited generated files before
   overwriting them.
3. Generate an OpenAPI/Swagger contract and representative request/response
   examples so API documentation stays synchronized with generated routes and
   DTO validation.
4. Improve search incrementally with consistent pagination, filters, sorting,
   result highlighting, controlled index setup, and quality/latency metrics.
   Add semantic search only when there is a concrete need and an explicit
   decision about infrastructure, privacy, and cost.
5. Extend `AgentKnowledgeBase` with source, author, update time, review status,
   version history, and a retention/deprecation policy.
6. Add charts and export for aggregated operational metrics without collecting
   request bodies, secrets, cookies, or personal data unless there is a clear
   documented need.
7. Integrate payments only through a selected provider. Verify webhook
   signatures server-side, make event processing idempotent, reconcile payment
   and order states, record operational failures, and provide a provider test
   mode. Never trust a browser-supplied вЂњpaidвЂќ status as proof of payment.
8. Add operational endpoints and observability: health/readiness checks that
   do not reveal configuration, structured logs with secrets redacted,
   error/latency metrics, and alerts for service failures.
9. Continue improving the workspace tools: keep API Workbench disabled by
   default and restricted to generated endpoints, and expose only bounded
   aggregate database statistics rather than a general-purpose database
   command interface.

### Suggested implementation order

1. Establish clean CI builds, Prisma validation, and authentication/CRUD tests.
2. Verify related-record ownership, sensitive-field handling, and proxy
   configuration.
3. Add tested backup/restore procedures, health/readiness endpoints, and
   structured logging.
4. Specify and implement tenant isolation with tests that attempt cross-tenant
   access before offering the product as multi-tenant SaaS.
5. Choose the next product investment based on user need: payment-provider
   integration, search improvements, or expanded workspace tools.

### Production readiness checklist

- Both generators work from a clean environment and both generated apps pass
  TypeScript/build checks; Prisma schema validation succeeds.
- Authentication, roles, CSRF protection, rate limits, session revocation, and
  sensitive-field behavior are covered by automated tests.
- MongoDB backups have been restored successfully in a rehearsal.
- Production uses HTTPS, strong managed secrets, least-privilege database
  credentials, and a controlled dependency update process.
- Tenant data is isolated server-side and verified by tests before offering
  the application to multiple independent customers.
- Payment features are not represented as real payment processing until a
  provider integration and server-side webhook verification are implemented.


cd "C:\Users\Admin\Documents\nextops-superscript-v2-utility"

if (Test-Path "C:\Users\Admin\Desktop\.github") {
    Move-Item -Path "C:\Users\Admin\Desktop\.github" -Destination . -Force
} else {
    New-Item -ItemType Directory -Force -Path .github
}
cd "C:\Users\Admin\Documents\nextops-superscript-v2-utility"

if (Test-Path "C:\Users\Admin\Desktop\.github") {
    Move-Item -Path "C:\Users\Admin\Desktop\.github" -Destination . -Force
} else {
    New-Item -ItemType Directory -Force -Path .github
}

@"
custom: ["https://www.privat24.ua/send/kz1a4"]
"@ | Out-File -FilePath .github\FUNDING.yml -Encoding utf8

@"

## Support the project в•

If **NextOps Scaffold Generators** saved you development time, consider buying me a coffee to support further open-source development and developer content:

[![Buy Me A Coffee](https://shields.io/badge/Buy%20Me%20a%20Coffee-Privat24-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.privat24.ua/send/kz1a4)
"@ | Add-Content -Path README.md -Encoding utf8

@"
node_modules/
.env
.env.local
.env.*.local
nextops-backend/
nextops-frontend/
.DS_Store
Thumbs.db
"@ | Out-File -FilePath .gitignore -Encoding utf8

## Support the project в•

If **NextOps Scaffold Generators** saved you development time, consider buying me a coffee to support further open-source development and developer content:

[![Buy Me A Coffee](https://shields.io/badge/Buy%20Me%20a%20Coffee-Privat24-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.privat24.ua/send/kz1a4)

