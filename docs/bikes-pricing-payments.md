
# ECOride - Bike Listing, Pricing and Payments

## 1. Implemented Features

### Bike Listing
- Retrieve bikes with station and dock information.
- Filter bikes by status and station ID.
- Validate query parameters.
- Protect endpoints using JWT authentication.

### Pricing
- Retrieve available pricing plans.
- Allow administrators to update pricing plans.
- Calculate rental costs based on duration in minutes.
- Reject invalid prices and excessive durations.

### Payments
- Support simulated payment processing.
- Retrieve payment history by rental ID.
- Enforce rider ownership.
- Prevent duplicate completed or pending payments
  through application logic and a database unique index.

## 2. Pricing Rules

| Plan | Price (EGP) | Duration Unit |
|------|-------------|---------------|
| Hourly | 20 | 60 minutes |
| Daily | 100 | 1440 minutes |
| Monthly | 800 | 43200 minutes |

Cost = Price * Duration in Minutes / Duration Unit

Partial periods are charged proportionally.
The monthly period is defined as 30 days.
Final costs are rounded to two decimal places.

Weekly pricing is supported in the code, but no
weekly price is currently configured.

## 3. API Endpoints

| Method | Endpoint | Access |
|--------|----------|--------|
| GET | /api/bikes | Authenticated |
| GET | /api/pricing-plans | Authenticated |
| PUT | /api/pricing-plans/:planType | Admin |
| POST | /api/payments | Rider |
| GET | /api/payments/:rentalId | Rental owner |

## 4. Testing Results

| Test | Result |
|------|--------|
| Backend health check | 200 - Passed |
| Missing JWT | 401 - Passed |
| Bike listing | 200 - Passed |
| Bike status filtering | 200 - Passed |
| Station filtering | 200 - Passed |
| Invalid bike status | 400 - Passed |
| Retrieve pricing plans | 200 - Passed |
| Unauthorized pricing update | 403 - Passed |
| Admin pricing update | 200 - Passed |
| Negative price | 400 - Passed |
| Hourly cost calculation | 30.00 - Passed |
| Daily cost calculation | 150.00 - Passed |
| Monthly cost calculation | 400.00 - Passed |
| Excessive rental duration | 400 - Passed |
| Payment history | 200 - Passed |
| Duplicate payment | 409 - Passed |
| Unauthorized payment retrieval | 404 - Passed |
| Simulated payment creation | 201 - Passed |
| Database duplicate protection | Passed |

## 5. Security Improvements

- Parameterized PostgreSQL queries.
- JWT authentication.
- Role-based authorization.
- Rental ownership verification.
- Input validation.
- Database-level duplicate payment prevention.

## 6. GitHub Copilot Review

GitHub Copilot was used to review the implementation
for security, validation and pricing concerns.

Implemented improvements:
- Partial unique index for duplicate payment prevention.
- Upper-bound validation for rental duration.

Review screenshots are available in docs/copilot.

## 7. Integration Notes and Limitations

- Payments are simulated; no real money is transferred.
- The Rentals module must calculate and store the
  finalized rental cost using the agreed pricing rules.
- Shared JWT and error-handling improvements require
  team coordination.
- Automated service tests run with `npm test`.
- PostgreSQL/HTTP integration tests run with `npm run test:integration`; they create and remove a unique temporary schema.
- Manual Postman/pgAdmin verification is still required on the team's own configured database and Collection Runner.
- Physical lock hardware and real payment processing are outside the mock backend tests.
