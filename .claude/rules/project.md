# CSC Discovery — Project

## Overview

CSC Discovery is a federated digital pathology image search portal built on top of
BigPicture (bp.nbis.se). Researchers search for pathology image datasets using
structured filters and request access via REMS.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vue 3 + TypeScript + Pinia + Vue Router + TanStack Vue Query + Vite |
| UI components | `@cscfi/csc-ui` (web components) + custom Vue components |
| Backend | Python 3 / FastAPI — separate repo, managed by others |
| Search | OpenSearch (Elasticsearch fork — nearly identical API) |
| Auth | LifeScience AAI — cookie-based, backend handles OIDC flow |
| Hosting | CSC Rahti (OpenShift) |
| Testing | Vitest |
| Linting | ESLint + OXLint + Prettier |
| Package manager | pnpm |

## Commands

```bash
pnpm dev            # dev server
pnpm build          # production build
pnpm type-check     # TypeScript
pnpm test:unit            # vitest (watch mode)
pnpm test:unit -- --run   # vitest, single run (as CI)
pnpm lint           # Run all linters
pnpm lint:oxlint    # Run OXLint
pnpm lint:eslint    # Run ESLint
pnpm lint:ci        # Run linters in CI mode
pnpm lint:oxlint:ci # Run OXLint in CI mode
pnpm lint:eslint:ci # Run ESLint in CI mode
pnpm format         # Format code with Prettier
pnpm format:ci      # Check code format with Prettier in CI mode
```

## Project Structure

Full annotated map: `README.md` ("Top-Level Layout" and "Project Structure").

```
config/             # Per-service config: fields.yaml, groups.yaml, content.ts, theme.scss, meta.json
docker/             # Dockerfile, nginx config, entrypoint
docs/               # Architecture and design docs
src/
  components/       # Shared components; bigpicture/ = service-specific; dynamic/, filters/, ui/
  composables/      # query/ (TanStack Query wrappers), ui/ (UI helpers)
  directives/       # vControl.ts
  plugins/          # cookieConsent.ts (text hardcoded for BigPicture)
  router/           # shared.ts (auth guard) + <service>.ts
  services/         # api.ts, apiClient.ts, dodClient.ts, sessionRefresh.ts, config.ts
  stores/           # Pinia: searchStore, authStore
  types/            # beacon.ts, config.ts, content.ts, <service>.ts
  utils/            # Small shared helpers
  views/            # <service>/ pages, shared/ (NotFoundPage)
```
