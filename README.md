# OpenRecipe — Software Evolution Management

OpenRecipe is a web-based recipe sharing and discovery platform, originally developed as an independent software project.

This repository is a dedicated public academic copy prepared for the **KK45103 Software Evolution Management** group assignment at Universiti Malaysia Sabah (UMS), Semester I, Academic Session 2026/2027.

The original OpenRecipe repository remains private to protect sensitive development configurations and project-related information. This repository contains a sanitized version of the application source code for academic evaluation, software maintenance, reverse engineering, and collaborative development.

**Academic purpose:** KK45103 Software Evolution Management — Group Project (3 Students)

## Application overview

- Browse, search and filter published recipes and categories.
- Sign in with Google, manage profiles and upload avatar images.
- Create and edit recipes with ingredients, steps and photographs, save drafts and publish recipes.
- Bookmark recipes in a personal cookbook, share recipes and browse contributor profiles.
- Report recipes and administer users, recipes, categories and moderation reports.

## Technology stack

The application uses TypeScript, React, Vinext (Next.js-compatible App Router) and Vite, with Tailwind CSS and Radix UI. It runs on Cloudflare Workers through the Cloudflare Vite plugin. Server-side persistence uses Cloudflare D1 (SQLite) with Drizzle ORM and SQLite FTS5 for search, and R2 for recipe images and avatars. Better Auth handles Google OAuth, and Zod validates inputs. Vitest, Playwright and axe-core support testing, and ESLint, TypeScript and Prettier support code verification.

## Getting started

Prerequisites are Node.js 24 LTS (as used in CI), npm and a terminal. Install the locked dependencies and prepare local emulated Cloudflare storage.

```sh
npm ci
npm run db:migrate:local
npm run db:seed:local
```

The seed script contains synthetic local development fixtures. The checked-in `wrangler.jsonc` binds `DB` to a local D1 database, `RECIPE_IMAGES` and `AVATARS` to local R2 buckets, and `ASSETS` to built client assets. The resource names and UUIDs are coursework placeholders. The default local commands use emulated storage and require no production access.

### Local environment

Create a `.dev.vars` file in the project root using the variables below. This local file is ignored by Git. Generate an individual local authentication secret with the following command and assign it to `BETTER_AUTH_SECRET`.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

| Variable                 | Local configuration                                                |
| ------------------------ | ------------------------------------------------------------------ |
| `BETTER_AUTH_SECRET`     | Generated local authentication secret                              |
| `BETTER_AUTH_URL`        | `http://127.0.0.1:8795`                                            |
| `GOOGLE_CLIENT_ID`       | Optional development OAuth client ID                               |
| `GOOGLE_CLIENT_SECRET`   | Optional development OAuth client secret                           |
| `ADMIN_BOOTSTRAP_EMAILS` | Optional comma-separated development administrator email addresses |
| `TURNSTILE_SECRET_KEY`   | Optional development Turnstile secret                              |

Google sign-in requires a separate development OAuth client with the matching callback URL, for example `http://127.0.0.1:8795/api/auth/callback/google`. Leave the Google values empty for guest browsing. For Vite development, set `BETTER_AUTH_URL` to the URL served by Vite and register the corresponding callback.

### Run the application

```sh
npm run dev
```

Open the URL printed by Vite. To run the built Worker locally with the seeded database, use the following commands and open `http://127.0.0.1:8795`.

```sh
npm run build
npm run start -- --port 8795 --ip 127.0.0.1
```

### Verification commands

```sh
npm run lint
npm run typecheck
npm run format:check
npm test
npm run build
```

The browser tests need Chromium and the built, seeded local application.

```sh
npx playwright install chromium
npm run db:migrate:local
npm run db:seed:local
npm run build
npm run test:e2e
```

The GitHub Actions workflow runs installation, lint, type checking, formatting, unit and integration tests, and the production build. The Wrangler environment named `production` also contains placeholder resources for a future isolated coursework deployment. If deployment becomes part of an authorized coursework activity, provision a separate Worker, D1 database and two R2 buckets, configure the new binding identifiers and set secrets through Cloudflare. Keep credentials in local ignored files or the Worker secret store.

## Source layout

```text
.github/workflows/       CI verification workflow
docs/sem/               Coursework documentation and evidence placeholders
drizzle/migrations/      Database migrations and migration metadata
src/app/                App Router pages and API handlers
src/components/         Shared interface components and layout
src/db/                 Database schema and local seed data
src/features/           Application feature modules
src/lib/                Shared runtime utilities
tests/                  Unit, integration and browser tests
```

## Academic assignment scope

1. Program Understanding and Tool Evaluation
2. Reverse Engineering and Architectural Recovery
3. Software Configuration Management and Change Control
4. GitHub Repository Management and Software Evolution

The existing application is intended to serve as the initial software baseline (`v1.0.0`) after verification. The group will document evolution through collaborative feature branches, formal change requests and peer-reviewed pull requests. The evolved release (`v2.0.0`) is planned after the assignment changes are completed and verified. Future assignment work and evidence will be recorded in [docs/sem](docs/sem/README.md).

## Original Project Documentation

The original OpenRecipe development and planning documents are maintained separately in the private repository. They are intentionally excluded from this academic repository to preserve project confidentiality and simulate an inherited software maintenance environment.

Technical documentation, architectural models, dependency analyses, and recovered functional specifications will be independently produced by the group through program understanding and reverse engineering activities as part of the KK45103 Software Evolution Management assignment.

## Contributors

| Group member | Name        | Matric number |
| ------------ | ----------- | ------------- |
| 1            | To be added | To be added   |
| 2            | To be added | To be added   |
| 3            | To be added | To be added   |
