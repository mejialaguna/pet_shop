# Database and migrations

Drizzle ORM 0.45 on Postgres. With `DATABASE_URL`: Neon over HTTP. Without it,
outside production: PGlite in `.data/`, which applies every migration in
`drizzle/` at start. Tests use PGlite in memory. Schema:
`src/lib/db/schema.ts`. Migrations: `drizzle/NNNN_name.sql`,
`drizzle/meta/_journal.json`, `drizzle/meta/NNNN_snapshot.json`.

## Migration checks

- **Schema and migration agree.** A change to `schema.ts` comes with a new
  SQL file, a new journal entry and a new snapshot, all made by
  `npm run db:generate`. A schema change with no migration, or a migration
  with no schema change, is a finding. Do not run `db:migrate` in a review.
- **Old migrations are frozen.** An edit to an existing `NNNN_*.sql` or
  snapshot is a finding: databases that already ran it will not run it again.
- **Journal.** One new entry, next index, tag equal to the file name. Two
  branches that each add `0010_*` collide after merge.
- **Safe on a table with rows.**
  - `ADD COLUMN … NOT NULL` needs a `DEFAULT` or a backfill.
  - A dropped or renamed column or table breaks the code that is live while
    the migration runs. Drizzle writes a rename as drop plus add unless told
    otherwise: read the SQL for lost data.
  - A new `UNIQUE` or `CHECK` fails when existing rows break it.
  - A narrower type or shorter length can fail or cut data.
  - A new foreign key: what does `ON DELETE` do? Compare with `deleteUser` in
    `src/lib/admin.ts` and the cleanup code in `src/lib/cleanup.ts`.
- **Indexes.** A new query that filters or sorts a growing table
  (`events`, `help_session_turns`, `usage_daily`) by a column with no index.
  A unique index is what makes an upsert safe.

## Query checks

- **Neon HTTP has no interactive transaction.** Each statement is its own
  request. Read-then-write code is a race: two requests read the same count
  and both pass. Counters and caps must change in one statement
  (`UPDATE … SET n = n + 1 … RETURNING`, or `INSERT … ON CONFLICT DO UPDATE`).
  `src/lib/usage.ts` does it this way with `onConflictDoUpdate`. Check every
  change to the caps and spend path against it.
- **Owner filter.** Every read and write of a person's rows carries the owner
  condition in the `WHERE`. A lookup by id alone is a finding
  (see `security.md`).
- **`.returning()` and row counts.** An update or delete that matched no row
  is "not found". Check the code tells this apart from success.
- **Empty and missing.** `[row] = await …` gives `undefined` for no rows.
  `noUncheckedIndexedAccess` forces a guard: check the guard returns the right
  status.
- **Limits.** A list query has a `limit` and a stable `orderBy`. A list a
  visitor can grow needs a cap on its size.
- **N+1.** A query inside a loop over rows. Report when the loop length grows
  with data.
- **PGlite and Neon differ.** A test that passes on PGlite proves the SQL
  runs there. Features that depend on the driver (transactions, `LISTEN`,
  extensions, batch calls) need a note that Neon was not exercised.
- **Time.** A "day" is a UTC calendar day. Columns with time zone store UTC.
  Check code that builds a day key near midnight.
- **Deleting people.** Removing a user must remove or detach their sessions,
  auth sessions, usage rows and requests, in line with what the product
  promises.
- **JSON columns.** The type on the column is a claim. Parse on read when the
  shape has changed between versions (old rows keep the old shape).
- **`getDb()`.** One client per process, held on `globalThis`. A new
  `drizzle(…)` call outside `src/lib/db/client.ts` is a finding.
