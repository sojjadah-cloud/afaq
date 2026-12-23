# Deploying AFAQ (Railway)

The app is a single Node.js service with an embedded SQLite database. All user data — accounts, projects, bookings, registrations and **uploaded files** — lives in one database file, so that file must be on persistent storage.

## 1. Persistent volume (required)

Without a volume, every redeploy or restart wipes the database and the app silently reseeds itself with demo data.

1. In the Railway service, open **Settings → Volumes** and add a volume mounted at `/data`.
2. Keep the service at **one replica**. SQLite on a volume cannot be shared between instances.

## 2. Environment variables

| Variable | Value |
| --- | --- |
| `SQLITE_PATH` | `/data/afaq.db` |
| `SESSION_SECRET` | 64 hex characters: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

Do **not** link a MySQL or Postgres plugin to this service. Railway would inject `DATABASE_URL` as a network URL; the app refuses to start with one (it only accepts `DATABASE_URL` as a file path, for older setups).

If `SESSION_SECRET` was never set, the app has been using a generated secret stored next to the database. Setting it signs everyone out once, which is expected.

## 3. Build and start

Railway detects Next.js automatically:

- Build: `npm run build`
- Start: `npm start`

`better-sqlite3` is a native module; Railway's Linux build image compiles or downloads it during `npm install`.

## 4. First start and accounts

On an empty volume the database is created from `data/seed.sql`, which contains **demo accounts, including an ADMIN and two STAFF accounts**, whose password hashes are public in this repository. Before real use:

1. Sign in as the seeded admin and change its password (**Student settings → Change password**), or create your own admin account under **Admin → Users** and deactivate the seeded ones.
2. Deactivate or reset every demo account you do not need.

## 5. Backups

There is no automatic backup. At minimum, take a consistent copy regularly, for example from a Railway shell:

```bash
node -e "require('better-sqlite3')('/data/afaq.db').backup('/data/afaq-backup.db').then(()=>console.log('done'))"
```

Then copy the backup off the volume. For continuous backups, consider Litestream replicating to S3-compatible storage.

## 6. After deploying

- Log in, open a project, book a lab slot, register for an event and upload a file.
- Redeploy once and confirm the data is still there. This proves the volume is attached.
- `https://<your-domain>/robots.txt` should return `Disallow: /` (the portal is not meant to be indexed).
