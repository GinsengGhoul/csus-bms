# Environment configuration

Actual `.env` files are ignored by Git.

- `database.env`: application database password; supplied only to the database
  one-shot, which writes a restricted password file into `backend-secrets`.
- `database-users.json`: initial users, loaded only when the users table is
  empty. The file is **not ignored by Git** and contains plaintext passwords;
  don't commit real credentials. Passwords are stored in PostgreSQL as bcrypt
  hashes. Email is unique and intended as the login identifier, but application
  login is not yet implemented. Nickname is optional; at least one phone field
  is required. The primary phone accepts 10–15 characters, and `phone2` accepts
  3–26 characters and can contain an extension.
- `notifications.env`: reserved email and push notification settings (not
  currently injected into the app).
- `bins.json`: demo bin array with `name`, optional `description`, `longitude`,
  and `latitude`; imported only when demo mode is enabled and the bins table is
  empty. Missing or null descriptions are stored as empty strings. Coordinates
  in the file are decimal degrees; PostgreSQL stores signed integers scaled by
  100,000, rounded to five decimal places (divide by 100,000 to recover degrees).
- Root `.env`: optional Compose interpolation settings such as `PGDATA`.
  Keep credentials out of this file.

The `app` container receives `PGDATA`, `MIRROR_OVERRIDE`, and `ENABLE_CACHE` as
environment variables. It runs PostgreSQL, lighttpd, and the Java backend JAR.
Spring reads the database password from the read-only `/run/backend-secrets`
config tree, without exporting it as a process environment variable. The user
configuration file is mounted only in the provisioning container.
The `users` and `bins` tables are owned by the backend role. Each inserted bin
gets a `readings_<32-character-uuid>` table. `DEMO` defaults to false in the
provisioning script, but is currently set to true in `compose.yaml`. Demo mode
seeds an empty bins table from `bins.json` in the `unmanaged` zone and
generates a year of sample readings. It can require substantial disk space.
Existing demo data is not deleted when demo mode is disabled.
The backend still uses in-memory bin storage; database integration is separate.

Provisioning requires exclusive access to the database volume and assumes a
fresh schema. Rerunning it against an existing schema fails when it attempts
to create the existing bin trigger. Do not rerun it to change credentials:
the database role password is updated before schema provisioning, while the
backend password file is written only after provisioning succeeds, so a failed
rerun can leave them out of sync. Credential rotation and schema migrations
need a separate procedure.
