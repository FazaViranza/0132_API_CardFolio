# CardFolio API

## Docker Desktop for local development

Run `node setup.mjs` in the API repository root to generate a private .env once. Existing settings are preserved. Use a URL-safe database password and two distinct JWT secrets. Run `docker compose up --build -d`. PostgreSQL initializes the schema on first start. The API seeds missing cards and fills missing elemental types before listening on port 4000. The database is internal to Compose. Only the API is published to the host loopback interface.

Check [health](http://localhost:4000/health). Run `docker compose down` to stop while keeping the named database volume. Keep the original .env for that volume.

## Hosted API

Provision PostgreSQL, apply sql/schema.sql, and set DATABASE_URL, JWT_ACCESS_SECRET and JWT_REFRESH_SECRET on the API host. Set DATABASE_SSL=true for a TLS-enabled PostgreSQL connection and configure the provider CA when required. Run npm ci and npm run seed before npm start. Use HTTPS for the public endpoint. Set CARDFOLIO_API_BASE_URL in Gradle properties before building Android. Never commit credentials.

## Create the first administrator
Register a normal account, then run this SQL against the production database:
`UPDATE users SET role='admin' WHERE email='your-admin-email@example.com';`
Do not expose this operation as a public API endpoint.
