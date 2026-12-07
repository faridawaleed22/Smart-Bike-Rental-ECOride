# Smart Bike Rental App - ECOride

Software Engineering - GIU Cairo - Milestones 2 & 3

## Team

| Name | ID | Role in team |
|---|---|---|
| Farida | 19009505 | Team Leader |
| Jana | 19005951 | Member |
| Mariam | 19005668 | Member |
| Khalid | 19001099 | Member |
| Malak | 19002778 | Member |
| Hager | 19009681 | Member |
| Marly | 19009051 | Member |
| John | 19006199 | Member |
| Yahia | 19005664 | Member |
| Adam | 19010810 | Member |

## ERD

Editable diagram: [erd.drawio](docs/erd.drawio)

![ERD](docs/erd.png)

## Traceability: entities to user stories


| Entity | Justified by user stories |
|---|---|
| riders | US-001, US-002, US-003 |
| companies | US-028, US-029 |
| admins | US-021, US-022, US-023, US-024, US-025, US-026, US-027 |
| bikes | US-004, US-005, US-006, US-007, US-008, US-018, US-022, US-028 |
| stations | US-005, US-012, US-023 |
| docks | US-005, US-012, US-023 |
| pricing_plans | US-010, US-027 |
| rentals | US-008, US-009, US-010, US-011, US-012, US-013, US-014, US-024, US-029 |
| payments | US-015, US-016 |
| issues | US-018, US-025 |
| penalties | US-026 |
| notifications | US-019 |

## Database

- DBMS: PostgreSQL.
- Database name: `smart_bike_rental`.
- Scripts are in the `schema/` folder; run them in the documented order.

## Milestone 3 — Backend APIs

### Stack and architecture

- Node.js + Express API with PostgreSQL via `pg`.
- Layered structure: `src/routes`, `src/controllers`, `src/services`, `src/middleware`, and `src/config`.
- JWT authentication and role authorization for rider/admin endpoints; bike-device endpoints use the `x-device-key` header.
- The Express application is composed in `src/app.js`; `src/server.js` verifies the database connection before listening.

### Run locally

1. Install Node.js LTS and PostgreSQL.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env` and set your local PostgreSQL credentials, a long random `JWT_SECRET`, and a private `DEVICE_KEY`.
4. Set `DATABASE_URL` to the same PostgreSQL server/database you use in pgAdmin. Use `smart_bike_rental` as the database name unless your team agreed otherwise.
5. In pgAdmin, run `schema/01_create_tables.sql`, `schema/02_seed_data.sql`, and `schema/04_rider_account_status.sql` in that order for a fresh development database. See `schema/README.md` before applying scripts to an existing database.
6. Start the API: `npm run dev`. Health check: `GET http://localhost:3000/api/health`.

Never commit `.env`, real database credentials, JWTs, or device keys. `.env.example` contains placeholders only. Payment creation is available only in development mock mode (`PAYMENT_MODE=mock`, `NODE_ENV=development`) and does not transfer real money.

### Automated tests

- Unit/service tests: `npm test`.
- PostgreSQL + HTTP integration tests: `npm run test:integration`. This creates a uniquely named temporary schema and removes it afterward. The configured database user needs permission to create schemas. It does not run destructive operations against `public`.
- Postman collection: import `postman/Smart-Bike-Rental-Milestone-3.postman_collection.json` (Postman Collection v2.1). Set the collection variables for your local database, rider/admin login, bike QR, and device key before running. Run the whole collection in Collection Runner and verify every request. Postman Collection share link :https://faridawaleedamer22-4383754.postman.co/workspace/Farida-Waleed's-Workspace~1aa75de4-e122-4a18-8856-c765680c1ed1/request/60729331-70e464a1-8ebb-4d52-8419-5dcae3e6131b?action=share&creator=60729331

### API endpoint → user-story traceability

The story references below follow the entity-to-story traceability retained from Milestone 2 in this README; use the team-approved Milestone 1 story IDs if your group's final story numbering differs.

| Module | Implemented endpoints | Related user stories |
|---|---|---|
| Authentication | `POST /api/auth/register`, `POST /api/auth/login` | US-001, US-002, US-003 |
| Users | `GET /api/users/me`, `PATCH /api/users/me`, `GET /api/users/me/stats` | US-001, US-002, US-003 |
| Stations | `GET /api/stations`, `POST /api/stations` (admin) | US-005, US-012, US-023 |
| Bikes | `GET /api/bikes`, `POST /api/bikes` (admin), `PATCH /api/bikes/:id/status` (admin) | US-004, US-005, US-006, US-007, US-008, US-018, US-022, US-028 |
| Smart lock / device / location | `POST /api/bikes/:id/unlock`, `GET /api/bikes/:id/lock-status` (device), `POST /api/bikes/:id/location` (device), `GET /api/bikes/:id/location` (JWT) | US-006, US-007, US-008, US-014, US-028 |
| Rentals | `GET /api/rentals/history`, `POST /api/rentals/:id/end` | US-008, US-009, US-010, US-011, US-012, US-013, US-014, US-024, US-029 |
| Pricing | `GET /api/pricing-plans`, `PUT /api/pricing-plans/:planType` (admin) | US-010, US-027 |
| Payments | `POST /api/payments` (simulated), `GET /api/payments/:rentalId` | US-015, US-016 |
| Issues and reports | `POST /api/issues`, `GET /api/issues`, `GET /api/issues/:id`, `PATCH /api/issues/:id/status` (admin); equivalent report endpoints at `/api/reports` | US-018, US-025 |
| Penalties | `POST /api/penalties` (admin), `GET /api/penalties`, `GET /api/penalties/:id` | US-026 |
| Notifications | `GET /api/notifications`, `GET /api/notifications/:id` | US-019 |
| Admin | `GET /api/admin/stats` (admin) | US-021, US-022, US-023, US-024, US-025, US-026, US-027 |

### GitHub Copilot review evidence

The Copilot-assisted middleware explanation screenshot and the team screenshots currently committed in `docs/copilot/` are supporting evidence. Each team member must commit their own Copilot session screenshot as requested in the milestone brief; confirm the file attributable to each contributor before submission.

### Pull-request and contributor history

Use the repository's Pull Requests tab to verify that each of the ten team members has contributed backend code through commits and reviewed/merged pull requests. Do not treat a file being present on `main` as proof that every member has a reviewed contribution.

### Milestone 2 database deliverables

Editable diagram: [erd.drawio](docs/erd.drawio) · [ERD preview](docs/erd.png). SQL scripts and their execution order are documented in [schema/README.md](schema/README.md).
