# FerreMichac · Production deployment

## Architecture

The storefront is built as static React/Vite assets and served by Nginx.

Browser traffic stays same-origin:

- `/` and `/producto/<slug>` -> React SPA
- `/api/rest/v1/*` -> Supabase/PostgREST
- `/api/auth/v1/*` -> Supabase Auth
- `/api/storage/v1/*` -> Supabase Storage
- `/api/realtime/v1/*` -> Supabase Realtime when enabled

The public browser never receives `SERVICE_ROLE_KEY`.

## Required production values

Copy `deploy/production.env.example` to a private environment file outside Git.

- `VITE_FERREMICHAC_API_KEY`: public anon/publishable key.
- `VITE_PUBLIC_SITE_URL`: canonical storefront URL.
- `SUPABASE_UPSTREAM`: Supabase gateway reachable by the web container.
- `FERREMICHAC_WEB_PORT`: loopback port for the storefront container.

## Build

From the repository root:

```bash
docker compose \
  --env-file /path/to/ferremichac-production.env \
  -f docker-compose.production.example.yml \
  build
```

## Run

```bash
docker compose \
  --env-file /path/to/ferremichac-production.env \
  -f docker-compose.production.example.yml \
  up -d
```

The example binds the storefront to `127.0.0.1:8088`. Put the public TLS reverse proxy in front of that port.

## Health

```bash
curl -fsS http://127.0.0.1:8088/healthz
```

Expected response:

```text
ok
```

## Route fallback

Nginx uses `try_files ... /index.html`, so direct requests such as
`/producto/<slug>` load React instead of returning 404.

## Production boundary

Do not expose LAB01 as the final public production backend.

Before launch, the production environment must have:

- durable PostgreSQL backups;
- durable object storage for product media;
- TLS at the public edge;
- production Supabase keys and URLs;
- a tested restore procedure;
- monitoring for storefront, database and Storage;
- a generated `sitemap.xml` from the production catalog.

The current self-hosted filesystem Storage is suitable for development but should
be backed by durable replicated storage or an S3-compatible backend before the
Tiendanube source is retired.


## LAB01 local production test

LAB01 publishes its Supabase gateway on host loopback only. A separate Docker
container cannot reach that binding through `host.docker.internal`.

For the local production simulation, attach the storefront container to the
same Docker network as `takunlab-api` and use the gateway container directly:

```text
FerreMichac Nginx -> http://takunlab-api:8080
```

Use `docker-compose.lab01.yml` together with the production example and set
`SUPABASE_DOCKER_NETWORK` to the Docker network that contains
`takunlab-api`.

This keeps LAB01 port 54321 bound to `127.0.0.1` instead of exposing it on
all host interfaces.
