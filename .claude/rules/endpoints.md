---
description: API endpoints, query format, response types. Read when working on API calls, services, or data fetching.
alwaysApply: false
---

# CSC Discovery — API Endpoints

## Base URL

Always `/api` on this app's own origin — fixed, not configurable. nginx (`docker/nginx.conf`)
proxies it to the real backend (`BACKEND_URL`) server-side. See `auth.md` for why this must stay
same-origin rather than pointing at the backend's own hostname directly.

The proxy is an **allowlist**: only `filtering_terms`, `filtering_scopes`, `datasets`, `images`,
`status` and the exact path `/api/ai/filters` are forwarded; every other `/api/*` path returns
404 from nginx. The AI endpoint has its own nginx location with an 80-second read timeout. A new
endpoint called by the frontend must also be added to `docker/nginx.conf`, or it 404s in the
container build (the Vite dev proxy is not restricted). `BACKEND_URL` must be scheme + host
(+ port) only, with no path or trailing slash, or nginx refuses to start.

`/login`, `/callback`, `/logout` and `/refresh` are also proxied by nginx, at the origin root (not under
`/api`). `POST /refresh` renews the session cookies and is called only through `refreshSession()`
(`services/sessionRefresh.ts`). `DELETE /refresh` revokes the refresh token and clears the cookies,
called only through `revokeSession()` / `logoutSession()` in the same file. nginx allows only `POST`
and `DELETE` on `/refresh` — see `auth.md`.

`/dod` is also served by nginx on this origin, outside `/api`: it proxies to the
Dataset-on-Demand service (`DOD_URL`), not to the backend, and nginx adds the bearer token from the
cookie. Called only through `dodClient` (`services/dodClient.ts`) — see `auth.md`.

| Method | Path | Upstream | Body -> response |
|---|---|---|---|
| POST | `/dod` | `{DOD_URL}/RequestDatasetCreation` | `{ image_accessions: string[] }` -> 200 on accepted request (body ignored) |

Fire-and-forget: the UI does not poll for completion; the user is told an email follows. Errors are Connect
`{ code, message }`.

Swagger UI on the backend itself: `http://localhost:8000/docs` (dev), not proxied through this app.

## Endpoints

| Method | Path | Description | Cache |
|---|---|---|---|
| GET | `/filtering_terms` | All filter field definitions — static list | `staleTime: Infinity` |
| GET | `/filtering_terms/{field_id}/values` | Field values with counts | `staleTime: 4h` |
| GET | `/filtering_terms/{field_id}/suggestions?term=xxx` | Autocomplete | `staleTime: 5min` |
| GET | `/filtering_scopes` | Available scope definitions (`clinical` / `non_clinical`) | `staleTime: Infinity` |
| POST | `/datasets` | Beacon V2 search — dataset-level (clinical, record granularity) | per query key |
| POST | `/images` | Beacon V2 search — image-level (non-clinical, count granularity) | per query key |
| GET | `/status` | Deployment/indexing status — document counts per scope | `staleTime: 5min`, `refetchInterval: 5min` |
| POST | `/ai/filters` | AI-assisted filter interpretation; request contains `{ query, filters }`, response contains `{ interpretation, answerable, filters }` | none (mutation); 75 s client timeout |
| GET | `/health` | Health check — backend only, not reachable through the nginx proxy | — |

### POST /ai/filters — AI-assisted filter input

Enabled in the UI by `ai_search: true` in `config/<service>/fields.yaml`; the backend must also
have `FEATURE_AI` enabled, otherwise the endpoint returns 404. nginx exposes this exact path with
an 80 s read timeout; the client request timeout is 75 s.

The request contains the user's text and the current draft filters. UI-only `label` values and
`requestedScope` are not sent. The backend response contains the complete interpreted filter set;
it is not a patch. When answerable, the UI validates and maps returned fields, replaces the
visible draft filters, commits them, and starts the corresponding search immediately. Hidden
fields are not applied. Scope-specific results switch to the required clinical/non-clinical tab;
a response combining fields exclusive to both scopes is rejected without applying it. An
unanswerable response leaves the draft unchanged.

## Filter Field Types → UI Components

| `type` | Component | Fields |
|---|---|---|
| `text` | `<TextField>` | `dataset_title`, `dataset_description` |
| `keyword` | `<OntologyPicker>` `:allow-free-text="true"` | `staining_target` |
| `controlledValue` | `<MultiSelect>` | `sex`, `control_terminology`. `observation_type` is also `controlledValue` but renders as the Summary / Distinct only switch (`<ObservationTypeSelector>`) |
| `ontology` | `<OntologyPicker>` `:allow-free-text="false"` | `anatomical_site`, `animal_species`, `animal_strain`, `specimen_type`, `block_preparation`, `diagnosis`, `finding`, `finding_severity`, `finding_chronicity`, `finding_distribution`, `finding_result_category` |
| `ontologyOrValue` | `<OntologyPicker>` `:allow-free-text="true"` | `fixation_type`, `staining_procedure`, `staining_substance` |
| `iso8601Range` | `<RangePicker>` | `age_at_extraction` |

## GET /filtering_terms — Response

```ts
{
  meta: {
    apiVersion: string
    beaconId: string
    returnedSchemas: { entityType: string }[]
  }
  response: {
    filteringTerms: [
      {
        id: string                          // e.g. "anatomical_site"
        type: "text" | "keyword" | "controlledValue" | "ontology" | "ontologyOrValue" | "iso8601Range"
        label: string                       // e.g. "Anatomical site"
        description: string
        scopes: string[]                    // e.g. ["specimen"]
        ontology?: {
          id: string                        // always "SCTID"
        }
        controlledValues?: string[]         // only for type="controlledValue"
      }
    ]
  }
}
```

## GET /filtering_scopes — Response

```ts
[
    {
        id: string          // e.g. "clinical", "non_clinical"
        label: string
        description: string
    }
]
```

## GET /filtering_terms/{field_id}/values — Query parameters

| Param | Type | Notes |
|---|---|---|
| `scope` | string | Omit when `"all"`. Values: `"clinical"`, `"non_clinical"` |

Response:

```ts
// list ordered by count desc
[
    {
        value: string           // display label or SNOMED preferred term
        count: number
        concept_id: string | null  // set for ontology fields, null for free-text
    }
]
```

## GET /filtering_terms/{field_id}/suggestions — Query parameters

| Param | Type | Notes |
|---|---|---|
| `term` | string | User's search string (min 2 chars before firing) |
| `word_match` | `"true"` | Always sent |
| `scope` | string | Omit when `"all"`. Values: `"clinical"`, `"non_clinical"` |

Response: same shape as `/values`. First call may be slow (Snowstorm cold cache) — always show loading state. `ontologyOrValue` fields return both SNOMED concepts and free-text values in the same list.

## POST /datasets, POST /images — Request

```ts
{
    query: {
        filters: [
            { id: "sex",               value: "Female",      operator: "=" },
            { id: "animal_species",    value: ["337915000"], operator: "=" },
            { id: "age_at_extraction", value: "P40Y-P50Y",   operator: "=" }
        ],
        requestedGranularity: "record" | "count",
        requestedScope?: string,            // "clinical" | "non_clinical" — omit for all data
        includeComplementary?: true,        // send only when complementary data is requested
    }
}
```

Filter logic: different fields → AND, multiple values on same field → OR. `includeDescendantTerms` is not sent — backend auto-expands SNOMED descendants. `iso8601Range` value format: `"P40Y-P50Y"`. `includeComplementary` is omitted unless the user enables the complementary-data filter.

There are two API functions for the two search paths — `postQuery` (calls `/datasets`, clinical, record granularity) and `postNonClinicalQuery` (calls `/images`, always count granularity, always `non_clinical` scope).

## POST /datasets — Response (record granularity)

```ts
{
    meta: {
        apiVersion: string
        beaconId: string
        returnedGranularity: "record"
    }
    responseSummary: {
        exists: boolean
        numTotalResults: number
    }
    response: {
        resultSet: [
            {
                id: string
                setType: "dataset"
                exists: boolean
                results: [
                    {
                        datasetId: string
                        datasetTitle: string | null
                        datasetDescription: string | null
                        datasetUrl: string | null
                        totalImageCount: number
                        matchingImageCount: number
                        imageIds: string[]
                        relatedDatasets?: [
                            {
                                datasetId: string
                                datasetTitle: string | null
                                datasetDescription: string | null
                                datasetUrl: string | null
                                relationType: string
                                resourceTypes: string[]
                            }
                        ]
                    }
                ]
            }
        ]
    }
}
```

`accessionId` is not yet in the backend response — `datasetId` is used as REMS resource fallback.

### Complementary datasets (clinical, `relatedDatasets`)

- The "Include complementary data" toggle (`committedIncludeComplementary`, `searchStore.ts`) is a
  committed search filter. When enabled, `useClinicalSearch.ts` includes `includeComplementary: true`
  in the `/datasets` request; otherwise the property is omitted.
- `ResultsTable.vue` renders, under each primary row, only the entries with
  `relationType === "complementary"`. Other relation types are ignored today.
- A complementary row's checkbox is disabled until its primary row is checked. Deselecting a primary
  removes its complements from the selection unless another still-selected primary also owns the same
  complementary `datasetId`.
- Per-row "Request access" opens REMS for the primary plus any of its complements the user has
  selected. Bulk "Apply for access" opens REMS for every selected id (primaries and complements),
  deduplicated via the existing `Set`-based selection.
- `responseSummary.numTotalResults` and the clinical count heading only ever count primaries.
- **Complementary content column:** `resourceTypes` is a generic `string[]` at the API boundary.
  The current UI recognizes `"image"`, `"observation"`, and `"annotation"`.
  `src/utils/complementaryContent.ts` maps them to display labels `Images`/`Observations`/`Annotations`
  in a fixed order, de-duplicated; unrecognized values are dropped (never shown raw) and an empty
  result renders `Not specified`. The table column heading reads "Complementary content".


## POST /images — Response (count granularity)

No `resultSet` — non-clinical results show only aggregate image count.

```ts
{
    meta: {
        apiVersion: string
        beaconId: string
        returnedGranularity: "count"
    }
    responseSummary: {
        exists: boolean
        numTotalResults: number
    }
}
```

## GET /status — Response

```ts
{
    deployment: string
    documents: { indexed: number; pending: number }
    scopes: Record<string, { documents: { indexed: number; pending: number } }>  // keyed by scope id, e.g. "clinical" / "non_clinical"
    last_indexed: string | null  // ISO 8601 datetime, or null
}
```

Consumed via `getStatus()` in `services/api.ts` and the `useDeploymentStatus` composable (`queryKey: ['deploymentStatus']`). Rendered by `<DeploymentStatusBar>` — one stat per scope from `/filtering_scopes`, using `scopes[scope.id].documents.indexed`.

## Request Access

"Apply for access" opens REMS in a new tab with `datasetId` as the resource parameter. Bulk selection appends multiple resource params to the same URL via `URLSearchParams`.