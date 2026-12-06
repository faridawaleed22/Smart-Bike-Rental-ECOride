# Database setup

Database: `smart_bike_rental` (PostgreSQL).

## Fresh database

Run these scripts in pgAdmin Query Tool, in this order:

1. `01_create_tables.sql` — creates all tables, indexes, smart-lock/GPS columns, and the rider account-status column.
2. `02_seed_data.sql` — inserts sample development data.
3. `04_rider_account_status.sql` — safe compatibility migration; on a fresh database it is a no-op for the account-status column/constraint.

The migration can also be run against an older database that was created before account status existed. It is repeatable.

## Existing database

Back up the database first. Apply `04_rider_account_status.sql` once (or safely re-run it) before deploying code that checks `riders.account_status`.

Existing historical penalties contain free-text reasons/actions. Review them with the team before changing existing riders to `suspended` or `blocked`. Do not infer expiry dates or automatically treat every fine/warning as a suspension.

## Notes

- Keep local credentials in `.env`; never commit it.
- `.env.example` contains placeholders only.
- The seed file is development/demo data, not production data.
