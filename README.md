# sd-search-ui

A multi-service search UI framework for Beacon V2-compatible backends. Currently deployed as
[BigPicture Discovery](https://bp.nbis.se) — a federated digital pathology image search portal
where researchers find whole-slide image datasets and request access via [REMS](https://github.com/CSCfi/rems/).

One codebase, one deploy per service. Service identity is fixed at build time via `VITE_SERVICE`.

## Tech Stack

- Vue 3 + TypeScript + Vite
- Pinia — state management
- TanStack Vue Query — server state and caching
- Vue Router
- CSC UI (`@cscfi/csc-ui`) — web component library
- Vitest — unit and component tests

## Prerequisites

- Node.js 26 (the version used by the Docker build and CI; `package.json` also accepts `^24.18.0`)
- pnpm 11.9.0 (pinned in `package.json` as `packageManager`). Node 26 does not ship Corepack, so install it with `npm install -g pnpm@11.9.0`, as the Dockerfile does.

## Getting Started

```bash
pnpm install
cp .env.example .env
# Edit VITE_SERVICE to select which service to run (default: bigpicture)
pnpm dev
```

The dev server proxies `/api`, `/login`, `/logout`, `/callback`, and `/refresh` to `http://localhost:8000`. A running backend is required for the search and auth flows to work. See the [Search API](https://github.com/CSCfi/sd-search-api) repo for backend setup.

Looking for the docker-compose guide? It is for testing nginx and the Dataset on Demand flow, not for everyday development: see [Testing the container locally](docs/deployment.md#testing-the-container-locally-docker-compose).

## Environment Variables

| Variable           |          Required | Description                                                                                                                                                                                    |
| ------------------ | ----------------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_SERVICE`     |               yes | Service identity — selects router, views, config, and theme at build time. Default: `bigpicture`                                                                                               |
| `VITE_AUTH_BYPASS` |                no | `"true"` bypasses the route auth guard for local development                                                                                                                                   |
| `VITE_REMS_URL`    |               yes | REMS base URL — set per environment (test/prod). Used to build access request links                                                                                                            |
| `BACKEND_URL`      |           runtime | nginx proxy target for `/api/`, `/login`, `/callback`, `/logout`, `/refresh` — see [Runtime container environment](docs/deployment.md#runtime-container-environment)                           |
| `DOD_URL`          | runtime, optional | Dataset-on-Demand (DoD) service base that nginx proxies `/dod` to. Only for services with the DoD flow — see [Runtime container environment](docs/deployment.md#runtime-container-environment) |

## Start Here

New to the codebase? Read in this order:

1. This README: setup, environment variables, project map, deployment.
2. [`docs/multi-service.md`](docs/multi-service.md): how one codebase serves several services, and how `@service` and `@service-router` resolve at build time.
3. [`docs/api-and-scopes.md`](docs/api-and-scopes.md): what the backend owns vs the UI, how the UI calls the API, how clinical and non-clinical are separated.
4. [`docs/endpoints.md`](docs/endpoints.md): backend API, query format, response types.
5. [`docs/state.md`](docs/state.md): when to use Pinia and when to use TanStack Query.
6. [`docs/auth.md`](docs/auth.md): cookie-based login, route guard, session refresh.

Other docs, read when relevant: [`docs/deployment.md`](docs/deployment.md) (Docker, nginx, CI/CD, secrets), [`docs/design-system.md`](docs/design-system.md) (CSC UI, tokens), [`docs/accessibility.md`](docs/accessibility.md), [`docs/testing.md`](docs/testing.md), [`docs/prd.md`](docs/prd.md) (product requirements).

## Top-Level Layout

```
config/       Per-service configuration (fields, groups, theme, content, meta)
docker/       Dockerfile, nginx config, container entrypoint
docs/         Design and architecture documents (see Start Here)
scripts/      Developer helper scripts (convert-cem.py for IDE autocomplete)
src/          Application source (see Project Structure below)
.github/      CI workflow and Dependabot config
.claude/      Claude Code rules and skills (not needed to build or run the app)
```

## Project Structure

```
config/
    groups.yaml         # Filter group structure — shared default across services
    <service>/
        content.ts      # Shared-component text (footer links, help content, etc.)
        fields.yaml     # Field and scope visibility configuration (per-service)
        groups.yaml     # Optional override — copy from root only when structure diverges
        meta.json       # Build-time metadata (app title)
        theme.scss      # CSS custom properties for colors and fonts
src/
    assets/
        <service>/      # Service-specific assets (logo, favicon)
        images/         # Shared assets (login button icon, etc.)
        fonts/          # Font files
        styles/         # Global SCSS (variables, base styles, fonts)
    components/
        AiSearchInput.vue   # Natural-language input that fills the filters (see useAIFilterInput)
        AppFooter.vue       # Shared footer (content via useContentConfig)
        AppNavbar.vue       # Shared navbar with service logo
        DescriptionModal.vue # Modal for expanded dataset descriptions
        HelpSidebar.vue     # Help sidebar (content via useContentConfig)
        ResultsBanner.vue   # Banner shown above search results
        SearchForm.vue      # Shared search form — scope frame + filter groups
        <service>/          # Service-specific components (e.g. bigpicture/ResultsTable.vue)
        dynamic/            # Schema-driven field components (DynamicField + one per FilteringTerm.type)
        filters/            # Scope selector (tabs), scope status slot, observation type selector
        ui/                 # Generic shared components (Badge, ErrorBanner, LoadingSpinner, etc.)
    composables/
        query/          # TanStack Query composables (search, field values, suggestions, status, groups)
        ui/             # UI composables (content config, field scopes, keyboard nav, etc.)
    directives/         # vControl — v-model bridge for c-* web components
    plugins/            # Cookie consent
    router/
        <service>.ts    # Service-specific router — landing page and route definitions
    services/
        api.ts          # All API functions (getFilteringTerms, postQuery, submitDatasetOnDemand, etc.)
        apiClient.ts    # Axios instance with auth interceptor
        dodClient.ts    # Axios instance for Dataset on Demand (/dod, token added by nginx)
        sessionRefresh.ts # Refreshes the login session when a request returns 401
        config.ts       # Typed exports of fields.yaml and groups.yaml via @service/ alias
    stores/             # Pinia: searchStore, authStore
    types/
        beacon.ts       # Beacon V2 protocol types (filtering terms, query, responses)
        config.ts       # FilteringGroup, ResolvedGroup — types for groups.yaml at config and runtime
        content.ts      # ContentConfig interface — contract for config/<service>/content.ts
        <service>.ts    # Service-specific result types (e.g. bigpicture.ts)
    utils/              # Small shared helpers
    views/
        <service>/      # Service-specific page views (HomePage, SearchPage, etc.)
        shared/         # Views shared across services (NotFoundPage, etc.)
```

## Adding a New Service

1. **Create config files** — copy `config/bigpicture/` to `config/<service>/` and edit each file:
   - `meta.json` — set `appTitle`
   - `content.ts` — update footer links, contact email, help text, logo import
   - `fields.yaml` — adjust field/scope visibility for your backend's fields
   - `theme.scss` — define CSS custom properties for your brand
   - `groups.yaml` — only if your service needs a different group structure; otherwise the shared `config/groups.yaml` is used automatically

2. **Add assets** — create `src/assets/<service>/` with `favicon.ico` and a logo image.

3. **Add a router** — create `src/router/<service>.ts`. Copy `src/router/bigpicture.ts` as a starting point and adjust routes and views.

4. **Add views** — create `src/views/<service>/`. Copy from `src/views/bigpicture/` as a starting point, then edit or replace views as needed.

5. **Add service-specific components** (if needed) — create `src/components/<service>/`. Copy components from `src/components/bigpicture/` as a starting point. Service-specific components must not be imported from shared components.

6. **Add service-specific types** (if needed) — create `src/types/<service>.ts` for result shapes that differ from standard Beacon V2.

7. **Set `VITE_SERVICE=<service>`** in `.env` and run `pnpm dev`.

8. **Add to CI matrix** — add the service name to both matrix arrays in `.github/workflows/ci.yml`. See the [Continuous deployment](docs/deployment.md#continuous-deployment) notes before doing this.

### What not to touch

Shared components (`components/dynamic/`, `components/filters/`, `components/ui/`, `SearchForm.vue`, `HelpSidebar.vue`, etc.) must not contain service-specific branching. If a shared component needs to vary per service, use slots or props — or give the service its own copy under `components/<service>/`.

## Configuration Reference

### `config/<service>/fields.yaml`

Controls which fields and groups are visible in the search form. Bundled at build time — restart `pnpm dev` or rebuild after changes.

| Field                | Type       | Notes                                                                                                                                                                                             |
| -------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hidden`             | `string[]` | Field ids to hide entirely. Groups with all fields hidden are hidden automatically                                                                                                                |
| `hidden_description` | `string[]` | Field ids whose info tooltip is suppressed. Field still shows — only the (i) icon is hidden                                                                                                       |
| `hidden_scopes`      | `string[]` | Scope ids to hide entirely. The scope's tab and its scope-only fields are removed from the UI. When only one scope remains visible, no tabs are shown and searches are automatically scoped to it |
| `show_concept_id`    | `string[]` | Field ids for which the ontology concept ID is shown in parentheses next to the term label in the dropdown. Only applies when a non-null `concept_id` is returned by the backend                  |
| `bordered`           | `string[]` | Group ids (from `groups.yaml`) to render with a bordered box                                                                                                                                      |
| `ai_search`          | `boolean`  | Enables the natural-language search input when `true`. The backend must also have `FEATURE_AI` enabled; otherwise `/api/ai/filters` returns 404                                                   |

### `config/groups.yaml` (and optional `config/<service>/groups.yaml`)

Defines which filter fields belong to which UI groups and in what order they render. One set of groups serves both scopes: the form renders only the fields of the selected scope, so a group can list fields of both scopes.

`config/groups.yaml` is the shared default used by all services. A service that needs a different structure creates `config/<service>/groups.yaml` — the build resolver picks it up automatically with no code change required.

A field absent from `groups.yaml` is silently dropped from the UI. Keep it in sync with the backend's `/filtering_terms` field list.

```yaml
- id: <group-id>
  label: 'Group label' # empty string renders the group without a heading
  fields:
    - field_id_1 # field ids in render order
    - field_id_2
```

- A group with no field in the selected scope is not rendered.
- Group order in the file is the render order; field order within each group is also yaml-defined.

Group resolution at runtime is handled by the `useResolvedGroups` composable (`composables/query/useResolvedGroups.ts`), which merges `groups.yaml` with the backend's `/filtering_terms` response.

### `config/<service>/content.ts`

Text and links for shared components: footer links, contact email, help sidebar content, and the navbar logo. Read via `useContentConfig()` composable — shared components never hardcode service content.

Known gap: the cookie consent banner text and its privacy policy link are hardcoded for BigPicture in `src/plugins/cookieConsent.ts`. They do not come from `content.ts`. A second service must change or parameterize that plugin.

### `config/<service>/theme.scss`

CSS custom properties for colors and fonts. Replaces `src/assets/styles/_variables.scss` per service. Edit directly and rebuild.

### `config/<service>/meta.json`

Plain JSON read by `vite.config.ts` at Node.js time. Currently only `appTitle` (browser tab title).

## Deployment

The app ships as one nginx container per service, built from `docker/Dockerfile` and pushed to CSC Rahti by GitHub Actions on every merge to `main`. nginx serves the built files and proxies `/api/`, `/login`, `/callback`, `/logout`, `/refresh` (and `/dod` when enabled) to the backend, so the browser only talks to one origin.

Full details are in [`docs/deployment.md`](docs/deployment.md): building images, runtime variables (`BACKEND_URL`, `DOD_URL`), docker-compose, the CI/CD pipeline, required GitHub secrets, and security headers. Normal development uses `pnpm dev`. Use docker-compose only to test nginx behavior or the Dataset on Demand flow, see [Testing the container locally](docs/deployment.md#testing-the-container-locally-docker-compose).

## Commands

```bash
pnpm dev            # Start dev server
pnpm build          # Production build
pnpm type-check     # TypeScript check
pnpm test:unit            # Run tests in watch mode (Vitest default)
pnpm test:unit -- --run   # Run tests once, as CI does
pnpm lint           # Run all linters
pnpm lint:oxlint    # Run OXLint
pnpm lint:eslint    # Run ESLint
pnpm lint:ci        # Run linters in CI mode
pnpm lint:oxlint:ci # Run OXLint in CI mode
pnpm lint:eslint:ci # Run ESLint in CI mode
pnpm format         # Format code with Prettier
pnpm format:ci      # Check code format with Prettier in CI mode
```

## IDE Setup

### JetBrains (Rider / WebStorm)

Install the [Web Components Language Server](https://plugins.jetbrains.com/plugin/18322-web-components-language-server) plugin for CSC UI component autocomplete.

Generate the Custom Elements Manifest:

```bash
python3 scripts/convert-cem.py
```

Creates `custom-elements.json` in the project root (gitignored). Re-run after updating `@cscfi/csc-ui`.

### VS Code

```json
{
  "html.customData": ["node_modules/@cscfi/csc-ui/vscode-data.json"]
}
```

## Related

- [Search API](https://github.com/CSCfi/sd-search-api) — FastAPI backend
- [BigPicture / NBIS](https://bp.nbis.se) — data source for the BigPicture service
- [REMS](https://bp-rems.sd.csc.fi) — access request management system
- [Dataset landing pages](https://datasets.bigpicture.eu/index.html) — public landing pages linked from search results
