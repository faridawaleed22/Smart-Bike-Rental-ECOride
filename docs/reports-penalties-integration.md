# Reports and penalties integration

This update is based on the merged ECOride-integration.zip supplied for PR #51. It retains Khalid's updateBikeStatus(bikeId, status, client) contract and incorporates the agreed rental start/return integration.

## Changes

- Mount reports, penalties, and the existing issues router once in src/routes/index.js.
- Invoke assertCanStartRental inside the rental-start transaction. The rider lock serializes account restrictions and concurrent starts.
- Reject rental start if any unresolved damage/maintenance issue exists, even when stored bike status is stale.
- Return bikes via Khalid's updateBikeStatus using the same transaction. Unresolved safety reports preserve maintenance; out_of_service and existing maintenance restrictions survive return. A restricted rider can still return an existing rental.
- Lock the bike before rechecking/locking the rental to match the ordering of start/report operations.
- Share Khalid's safety issue query between availability changes, rental starts and returns.
- Forward issue creation and issue status updates through reports logic so /issues cannot bypass safety handling. Existing issue list/get remain available. New issue creation now follows the agreed four types and requires rentalID/description, just like /reports.
- Allow admin status review of legacy issue types; damage/maintenance substring classification matches Khalid's legacy guard. No automatic bulk reclassification of existing rows.
- Resolve reports without automatically restoring availability; an admin uses PATCH /api/bikes/:id/status explicitly once all safety issues are resolved.

## API

- POST /api/reports (rider): bikeID, rentalID, issueType, description.
- GET /api/reports and /api/reports/:id (rider sees own, admin sees all canonical report types).
- PATCH /api/reports/:id/status (admin): status. Records authenticated admin ID.
- POST /api/penalties (admin): riderID, accountAction, reason.
- GET /api/penalties and /api/penalties/:id (rider sees own, admin sees all).
- accountAction: warning, suspend, block, reinstate.
- issueType: Damage, Maintenance, Payment, Technical.
- status: open, in_progress, resolved.
- Existing /issues read routes include historical free-text issues; status review now uses the same transaction and safety adapter.

## Validation

27 existing mock service tests passed. Syntax checks passed for production JavaScript. Twelve real PostgreSQL/HTTP checks passed against a disposable PostgreSQL 19.0 instance with Node 24.22.3 in the assistant environment. The same integration script must be run on the team's installed PostgreSQL/Node version before final approval. It uses temporary JWTs and exercises the actual Express app and PostgreSQL queries; it does not test login/password hashing or physical smart-lock hardware.

Run from the project directory:

    node --test tests/services.test.cjs
    node tests/integration-http.cjs

The HTTP test creates a unique ecoride_test_* schema using the configured PostgreSQL connection, applies the existing table schema and account migration there, starts the app on an ephemeral localhost port, and removes that test schema afterward. The login role needs CREATE SCHEMA permission. It never runs the migration against public.riders and does not modify existing application records. On interruption, inspect the printed/generated schema name before cleaning up; never drop public. Expected HTTP error logs are captured by the test; failures print diagnostics.

Coverage: migration execution and constraint; route authentication and authorization; rental ownership; active-ride damage reporting; no automatic reporter penalty; suspended/blocked rental-start denial using an existing JWT; restricted rider return; unsafe-bike return and lock state; multiple safety reports; explicit admin restoration; damage after return; stale availability defense; report rollback after integration failure; invalid-admin penalty rollback; concurrent rental-start exclusion.

## Migration rollout is a separate operation

schema/04_rider_account_status.sql is already committed. This installer does not execute it. Apply it before deploying the new rental-start check, which requires the column. The migration is now repeatable: it adds the column only when absent and adds the check constraint only when absent. Fresh installations use 01_create_tables.sql (which includes the column and constraint), then 02_seed_data.sql; 04_rider_account_status.sql is retained as a compatibility migration and safely becomes a no-op for that part.

Existing public data includes a historical 'Temporary Suspension (7 Days)' row. Its current validity cannot be inferred from free-text alone. The team must identify existing restricted riders and apply reviewed account statuses in the same controlled rollout; defaulting all existing riders to active without that review is not sufficient. Do not invent expiry dates or auto-convert fines into suspensions. Do not infer expiry dates or automatically convert fines into suspensions.

## Review and merge

The six changed production files are shared router, bikes service, rentals service, issues service, reports service, and reports adapter. Review these changes with Khalid/Hager as requested. Keep the PR open until the local test output and migration rollout plan have been reviewed. Do not replace the rest of the project, reset main, or commit credentials.


## Postman test collection

[Postman Collection JSON](../postman/Smart-Bike-Rental-Milestone-3.postman_collection.json)
