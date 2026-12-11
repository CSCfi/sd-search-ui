# Deployment

How sd-search-ui is built into a container, run behind nginx, and deployed to CSC Rahti. For local development and project layout, see the [README](../README.md).

## Dockerfile

Multi-stage build:

1. **build** (`node:26-alpine`) — installs dependencies and runs `pnpm build`. Pass `VITE_SERVICE` as a build arg to select the service.
2. **serve** (`nginx:1.31-alpine`) — copies `dist/` into nginx. Runs as an arbitrary UID in the root group (OpenShift compatible), listens on port **8081**.

`nginx.conf` adds SPA fallback (`try_files … /index.html`), aggressive caching for Vite's content-hashed assets, and no-cache on `index.html`.

API and auth routes (`/api/`, `/login`, `/callback`, `/logout`, `/refresh`) are always called on this app's own origin — nginx proxies them to the backend. The backend's OIDC `/callback` sets a host-only session cookie scoped to this origin; cross-origin calls would break auth.

## Building for deployment

```bash
docker build --platform=linux/amd64 \
  --build-arg VITE_SERVICE=bigpicture \
  --build-arg VITE_REMS_URL=https://... \
  -f docker/Dockerfile \
  -t <image-registry-url>/sd-search-ui-bigpicture:latest .

docker push <image-registry-url>/sd-search-ui-bigpicture:latest
```

## Continuous deployment

`.github/workflows/ci.yml` uses a **matrix strategy** — each service in the matrix is built and pushed independently on merge to `main`. Direct pushes to `main` are not allowed — use a PR. Rahti's ImageStream triggers the rollout automatically once the image is pushed.

```mermaid
flowchart LR
    T["Pull request or push to main"] --> CI["ci job (matrix per service)<br/>type-check, lint, format,<br/>tests, build"]
    T --> AU["audit job<br/>pnpm audit --prod"]
    CI -->|"needs: ci<br/>push to main only"| IMG["rahti-image-stream job<br/>docker build and push<br/>sd-search-ui-SERVICE:latest"]
    AU -.->|"does not block"| IMG
    IMG --> RO["Rahti ImageStream<br/>triggers the rollout"]
```

**To add a new service to CI**, add its name to the `service` matrix in **both** the `ci` and `rahti-image-stream` jobs:

```yaml
strategy:
  matrix:
    service: [bigpicture, <new-service>]
```

Each service gets its own image tag: `sd-search-ui-<service>:latest` (e.g. `sd-search-ui-bigpicture:latest`). Each Rahti ImageStream must watch its matching tag. When adding a new service, create a new ImageStream for it — do not reuse the existing one.

`VITE_REMS_URL` is passed as a build arg from a repository secret (`secrets.VITE_REMS_URL`). Set it in GitHub → Settings → Secrets before the first deploy. `DOD_URL` is a runtime variable of the container, not a build arg — set it on the Rahti deployment of services that use DoD. The manual build/push steps above are only needed for out-of-band builds.

## CI/CD notes

Things to know before you own the pipeline. All of it is defined in `.github/`.

**Workflows and jobs**

- `ci.yml` job `ci`: type-check, lint, format check, unit tests and a production build, once per service in the matrix. Runs on pull requests and on pushes to `main`.
- `ci.yml` job `audit`: runs `pnpm audit --prod --audit-level=high`. Advisories that are knowingly ignored are listed in `pnpm-workspace.yaml` under `auditConfig`.
- `ci.yml` job `rahti-image-stream`: builds the Docker image and pushes it to the Rahti registry. Runs only on pushes to `main`.
- `dependabot-automerge.yml`: turns on auto-merge for Dependabot pull requests, except major-version updates. `dependabot.yml` checks npm monthly and groups minor and patch updates. Whether a PR really merges without a human depends on the branch protection rules and required checks in GitHub, which are not visible in this repository.

**The audit job does not block deployment.** `rahti-image-stream` waits only for the `ci` job (`needs: ci`). If `audit` fails on a push to `main`, the image is still built and pushed.

**GitHub secrets the pipeline needs**

| Secret             | Used for                                                                      |
| ------------------ | ----------------------------------------------------------------------------- |
| `RAHTI_TOKEN`      | Password for the Rahti registry login                                         |
| `RAHTI_REGISTRY`   | Registry host                                                                 |
| `RAHTI_PROJECT`    | Rahti project (namespace) in the image path                                   |
| `VITE_REMS_URL`    | Build argument that sets the REMS base URL inside the bundle                  |

**Image tags.** The pipeline pushes only `<registry>/<project>/sd-search-ui-<service>:latest`. There are no versioned tags, so rolling back means rebuilding an older commit and pushing it as `:latest`.

**Security headers.** `docker/security-headers.conf` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`. There is deliberately no `Content-Security-Policy`: a policy strict enough to be useful breaks the inline styles used by CSC UI and the cookie banner. nginx drops inherited `add_header` lines in any block that sets its own, so every such location includes this file again.

## Runtime container environment

| Variable      | Required | Description                                                                                                                                                                                                    |
| ------------- | -------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BACKEND_URL` |      yes | Base URL the nginx proxy forwards `/api/`, `/login`, `/callback`, `/logout`, `/refresh` to. Must be `http(s)://host[:port]` — no path, no trailing slash                                                       |
| `DOD_URL`     |       no | Dataset-on-Demand service base, without the method name, e.g. `https://dod-testing.bp.nbis.se/dataset_on_demand.DatasetOnDemandService`. `http(s)://host[:port][/path]` — no trailing slash, query or fragment |

If `BACKEND_URL` is missing, or `BACKEND_URL` / a set `DOD_URL` is not in that format, the container fails fast at startup (`docker/docker-entrypoint-validate.sh`) rather than starting with a broken config.

Only the `/api/` routes the frontend uses are proxied (`filtering_terms`, `filtering_scopes`, `datasets`, `images`, `status`, and the exact path `/api/ai/filters`); every other `/api/*` path returns 404 from nginx. The AI endpoint has an 80-second nginx read timeout; the frontend request times out after 75 seconds. The backend must have `FEATURE_AI` enabled for the endpoint to be available. See `docker/nginx.conf`.

DoD calls go to `POST /dod` on this origin. nginx adds `Authorization: Bearer <access_token cookie>` and forwards it to `DOD_URL` (`/RequestDatasetCreation`), verifying the upstream TLS certificate; a missing cookie returns 401. When `DOD_URL` is unset (services without DoD) `/dod` returns 404 and nothing is proxied. **The DoD flow cannot be tested with `pnpm dev`**: the Vite dev server has no `/dod` proxy and cannot read the httponly cookie. Use the container (`docker compose up --build`).

Example:

```bash
docker run --rm -p 8081:8081 \
  -e BACKEND_URL=http://host.docker.internal:8000 \
  -e DOD_URL=<DOD_URL> \
  sd-search-ui
```

## Testing the container locally (docker-compose)

Day-to-day development uses `pnpm dev` (see the [README](../README.md#getting-started)). Use docker-compose only when you need to test what the dev server cannot reproduce: the nginx config (proxy rules, redirects, caching, security headers), the container startup validation, or the Dataset on Demand flow, which needs nginx to add the token from the httponly cookie.

```bash
cp .env.example .env
# Set BACKEND_URL if the default doesn't reach your backend; set DOD_URL only for services with Dataset on Demand

docker compose up --build
```

The app is served at `http://localhost:8081`. The variables are described in [Runtime container environment](#runtime-container-environment) above.
