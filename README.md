# AFAQ Innovation Portal

Members-only portal for the AFAQ Innovation club at the Military Technological College: projects (start → approval → development → completion), lab booking and equipment borrowing, technician requests, events with registration and attendance, forums, news, research, courses, and an admin/staff area. English and Arabic (right-to-left) are both supported.

## Stack

- **Next.js 16** (App Router, Server Components, Server Actions) with **React 19** and TypeScript
- **SQLite** through `better-sqlite3`: a single database file, created from `data/seed.sql` on first start. Uploaded files are stored in the same database.
- **iron-session** (encrypted cookie) + **bcrypt** for authentication. Every server action re-checks the user against the database (`getVerifiedSession` in `src/lib/session.ts`), so deactivating a user, changing their role or changing their password takes effect immediately.
- CSS Modules; i18n dictionaries in `src/i18n`

## Run locally

Requires Node.js 20+.

```bash
npm install
npm run dev
```

`better-sqlite3` ships prebuilt binaries for Windows, macOS and Linux, but its install step still tries to compile from source. If `npm install` fails with a node-gyp / "find VS" error (no C++ build tools installed), install with `npm install --ignore-scripts` instead: the prebuilt binary is used and the app runs normally.

Open http://localhost:3000. On first start the database is created at `data/afaq.db` and filled with demo data from `data/seed.sql`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check without emitting |

## Configuration

| Variable | Required in production | Purpose |
| --- | --- | --- |
| `SESSION_SECRET` | Yes | At least 32 random characters, used to sign session cookies |
| `SQLITE_PATH` | Yes | Path of the SQLite file on a **persistent volume**, e.g. `/data/afaq.db` |

See [`.env.production.template`](./.env.production.template) and [DEPLOYMENT.md](./DEPLOYMENT.md).

## Project layout

```
data/              seed.sql (schema + demo data), content-ar.json (Arabic demo content)
src/actions/       server actions - all writes and authorization live here
src/app/           routes (App Router); admin area under /admin, staff under /staff
src/components/    shared UI
src/i18n/          translations and language helpers
src/lib/           database (db.ts), sessions, uploads, validation helpers
src/proxy.ts       route guard: redirects signed-out users to /login
```

## Schema changes

`src/lib/db.ts` (`ensureSchema`) brings older databases up to the current schema at startup. Add new columns there with `addColumn(...)` so existing deployments are upgraded in place; never drop or rename columns there.

## License

Internal use - Military Technological College, Sultanate of Oman
