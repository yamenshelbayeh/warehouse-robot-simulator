# Deployment handoff

Deployment is user-owned, as requested on 2026-12-05. No hosting resources were provisioned, production database changed, Vercel settings updated, or public deployment claimed by this integration work.

## Prepared configuration

- ASP.NET Core / EF Core 10, Npgsql 10 and .NET 10 SDK selection. .NET 9 reached end of support on 2026-11-10; see [Microsoft's support policy](https://dotnet.microsoft.com/en-us/platform/support/policy).
- Root `Dockerfile` publishes the API and runs the ASP.NET 10 image as its non-root application user on port 8080.
- `backend/.env.example` and `frontend/.env.example` list the settings without real credentials.
- Explicit migration mode (`dotnet Warehouse.Api.dll --migrate`) exits after applying migrations. Ordinary API startup does not alter the schema.
- `/health` is liveness; `/health/ready` returns 503 for inaccessible databases or pending migrations. Production does not expose the development OpenAPI route.
- CORS allows configured origins and GET/POST/PUT methods. No wildcard or credential sharing is enabled by default. `AllowedHosts` stays localhost-only until configured for your actual API hostname.

## 1. Provision PostgreSQL

Choose your provider and provision a database and dedicated role. Keep it private to the API where supported and enable backups. Store its host, port, database, username, password and required TLS settings in provider secrets.

Set `ConnectionStrings__Warehouse` to an **Npgsql key/value connection string**, not a `postgres://` URL:

```text
Host=<database-host>;Port=5432;Database=<database-name>;Username=<database-user>;Password=<database-password>;SSL Mode=VerifyFull
```

Follow the provider's certificate guidance; supply its CA if required. A private database service may have different TLS requirements. Never commit the real value or send it to the frontend. The migration role needs schema-change permissions; the application role can use a narrower grant after migrations.

## 2. Build and configure the API

Select the integration branch/commit for staging. After review and a user-managed merge, select `main` for production. The agent does not merge this PR.

Build the **root** `Dockerfile` with the repository root as the build context:

```sh
docker build -t warehouse-api:integration .
```

Set these variables on the API service:

| Setting | Value |
|---|---|
| `ASPNETCORE_ENVIRONMENT` | `Production` |
| `ASPNETCORE_HTTP_PORTS` | `8080` |
| `ConnectionStrings__Warehouse` | Database secret from step 1 |
| `AllowedHosts` | API hostname, without scheme or port; separate multiple names with `;` |
| `Cors__AllowedOrigins__0` | Exact Vercel production origin, e.g. `https://your-project.vercel.app`, without trailing slash |
| `Cors__AllowedOrigins__1` | Optional exact custom frontend origin |

Map HTTPS ingress to container port 8080. If the provider requires a different port, set `ASPNETCORE_HTTP_PORTS` to that numeric port and configure ingress accordingly. Configure readiness checks against `/health/ready` using an allowed Host header. TLS terminates at the provider ingress; this API does not depend on forwarded headers for redirects or authentication.

Add only specific preview origins you intend to use. CORS is **not authentication**: this is a shared demonstration API with no per-user access control. Use a provider access gate for a private demo; authentication and authorization are required before storing protected data.

## 3. Apply migrations once per release

Back up an existing database first. Use the same image and database settings as the intended API release. Set the provider's pre-deploy/release job command to:

```sh
dotnet Warehouse.Api.dll --migrate
```

The image working directory is `/app`. When running the image directly, its entrypoint already names the DLL:

```sh
docker run --rm --env-file /secure/path/warehouse.env warehouse-api:integration --migrate
```

Alternatively, from a checkout with the .NET 10 SDK and the secret environment configured:

```sh
dotnet tool restore --configfile NuGet.Config
dotnet ef migrations script --idempotent --project backend/Warehouse.Api --output warehouse-migrations.sql
dotnet ef database update --project backend/Warehouse.Api
```

Review generated SQL when using a managed database change process. Apply `InitialWarehouse`, `AddRobotWaitTicks`, and `SaveScenarioSeed` as applicable. The last migration adds a nullable starting-setup column and preserves existing runs. Use the existing Railway migration command before serving the new API, then let the frontend deploy against the updated backend. Do not use database deletion, volume removal, or test cleanup commands on production.

## 4. Start and check the API

Use the image's normal entrypoint (`dotnet Warehouse.Api.dll`), without `--migrate`. Wait for both HTTPS endpoints to return 200:

```sh
curl --fail https://your-api.example.com/health
curl --fail https://your-api.example.com/health/ready
```

Readiness 503 means connectivity or migrations need attention. Host-filtering 400 means `AllowedHosts` does not match the hostname. Do not connect a frontend to an unready API.

## 5. Connect the existing Vercel frontend

In the existing Vercel project, retain its repository connection and set:

- Root directory: `frontend`
- Install command: `npm ci`
- Build command: `npm run build`
- Output directory: `dist`
- `VITE_API_BASE_URL=https://your-api.example.com`

Choose the intended Production/Preview environments and redeploy. Vite embeds this value at build time. Never use a PostgreSQL string, secret key, `/api` suffix, or an HTTP API under an HTTPS frontend. The Vite proxy is development-only; production calls `VITE_API_BASE_URL` directly.

## 6. Verify online before marking deployment Done

1. Open Vercel → Main Warehouse → Live backend.
2. Check the connection, create a live warehouse, and inspect its three robots.
3. Start playback; verify all three deliveries complete with actual movement and task updates.
4. Reload, reconnect and select that warehouse. Confirm tick, positions, battery and completion persist.
5. Test local playback in all three views, manual and automatic assignment, refresh feedback, and restart in a separate test run.
6. Confirm requests use the intended HTTPS API, preflight allows only configured origins, readiness is healthy, and server logs contain no unexplained errors.

These online steps remain outstanding until performed by the deployment owner. Local tests/builds and GitHub CI do not prove that the Vercel site is connected to a deployed backend.

## Rollback

Keep the last known working image/commit and a database backup. This integration preserves the existing tables and migrations. If a release fails, stop new traffic and roll back to a compatible application version; do not automatically downgrade or delete the database. Change Vercel's API origin only if needed, then rebuild and retest.
