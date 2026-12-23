# Aurora Bank API

Production runs on Vercel. Set AURORA_MONGODB_URI as a sensitive production
variable and redeploy after changing it. This variable takes precedence over
the legacy MONGODB_URI. Use a MongoDB replica set for transactions, with
readWrite restricted to aurora_bank and aurora_bank_guests. The optional
MONGODB_ATLAS_SEEDS holds the Atlas standard connection string without
credentials and must match the cluster domain of the SRV URI.

Guest login creates isolated sample records in aurora_bank_guests. The API
rejects expired tokens after two hours. MongoDB TTL indexes remove expired
records asynchronously. The main database starts empty on a fresh installation.
Never run the development seed or reset scripts against production.

## Verification

- GET /health checks MongoDB connectivity. Expect HTTP 200 and ready=true.
  Vercel schedules this check daily at 05:15 UTC. Check runtime logs for
  failures. This schedule provides no uptime guarantee or automatic alerts.
- GET /accounts without credentials should return HTTP 401.
- From the frontend, try each guest role and check that the dashboard lists
  two accounts with a combined opening balance of Rs 170,000.
- Run npm ci and npm test locally. Set TEST_MONGODB_URI to a disposable local
  replica set on 127.0.0.1 to include integration tests.
