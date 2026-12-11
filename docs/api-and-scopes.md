# CSC Discovery — API, UI Communication and Clinical / Non-clinical Scopes

Overview for developers. This page says who owns which data, how the UI talks to the backend, and
how the clinical and non-clinical scopes are kept apart. It links to the detail docs and does not
repeat them: response shapes are in `endpoints.md`, cache rules in `state.md`, cookies and token
refresh in `auth.md`, nginx in `deployment.md`, per-service config in `multi-service.md`.

## 1. What the backend owns and what the UI owns

The backend is a separate repo (FastAPI + OpenSearch). The UI never computes search results, counts,
ontology values or scope membership. It only displays what the backend returns.

| Data                                                                                         | Owner                        | Where the UI gets it                                             |
| -------------------------------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------- |
| Filter field definitions: `id`, `type`, `label`, `description`, `scopes`, `controlledValues` | Backend                      | `GET /filtering_terms`                                           |
| Scope definitions: `id`, `label`, `description`                                              | Backend                      | `GET /filtering_scopes`                                          |
| Values and counts for a field, per scope                                                     | Backend                      | `GET /filtering_terms/{id}/values`                               |
| Autocomplete (SNOMED and free text)                                                          | Backend                      | `GET /filtering_terms/{id}/suggestions`                          |
| Clinical results: datasets, image counts, `relatedDatasets`                                  | Backend                      | `POST /datasets`                                                 |
| Non-clinical results: aggregate image count, and image ids for a DoD request                 | Backend                      | `POST /images`                                                   |
| Natural-language to filter interpretation                                                    | Backend                      | `POST /ai/filters`                                               |
| Indexing status, document counts per scope                                                   | Backend                      | `GET /status`                                                    |
| Login, session cookies, token refresh                                                        | Backend                      | `/login`, `/callback`, `/logout`, `/refresh` (origin root)       |
| Dataset-on-Demand creation                                                                   | DoD service, not the backend | `POST /dod`                                                      |
| Which fields, groups and scopes are visible; page copy; theme                                | UI, per service              | `config/<service>/` (`fields.yaml`, `groups.yaml`, `content.ts`) |
| Selected scope, draft filters, committed filters, complementary toggle                       | UI                           | Pinia `searchStore`                                              |
| Scope state kept per tab while the page is open                                              | UI                           | `searchStore.scopeSnapshots` (memory only)                       |
| Search state across reload and links                                                         | UI                           | URL query: filters and `tab`                                     |
| Row selection and REMS link                                                                  | UI                           | `ResultsTable.vue`, `utils/rems.ts`                              |

Rule: a field is shown only when the backend lists it and `fields.yaml` does not hide it. The backend
decides which scopes a field belongs to. `fields.yaml` can hide fields or whole scopes, never add a
scope to a field. See `multi-service.md`.

## 2. How the UI talks to the backend

Every backend call follows one path. A component never calls axios.

```
Component (.vue)
  -> composable in src/composables/query/   TanStack Query: cache key, staleTime, enabled
    -> function in src/services/api.ts      builds params and body, returns typed data
      -> apiClient (axios, baseURL /api, withCredentials)
        -> nginx on the app's own origin    allowlist, cookie forwarding
          -> backend (BACKEND_URL)
```

`/dod` has the same shape with its own client: `useDatasetOnDemand` -> `submitDatasetOnDemand` ->
`dodClient` -> nginx -> `DOD_URL`. nginx adds the bearer token from the cookie.

| Layer         | File                         | Responsibility                                                                                                                                  |
| ------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Composable    | `composables/query/*.ts`     | Query key, `enabled`, `staleTime`. Reads scope and filters from `searchStore`                                                                   |
| API functions | `services/api.ts`            | One function per endpoint. Only place that knows paths and bodies                                                                               |
| HTTP client   | `services/apiClient.ts`      | Same-origin `/api`, cookies, response interceptor, error mapping to `ApiError`                                                                  |
| Session       | `services/sessionRefresh.ts` | On `401`, one `POST /refresh` and one retry. See `auth.md`                                                                                      |
| Proxy         | `docker/nginx.conf`          | Forwards only `filtering_terms`, `filtering_scopes`, `datasets`, `images`, `status` and the exact path `/api/ai/filters`. Other `/api/*` is 404 |

Errors reach the UI as `ApiError { status, title, detail? }`. The backend sets `detail`; the client
fills `status` and `title`. On a `401` the interceptor tries one session refresh and retries the request once. If the session is
expired, it redirects to `/logout`. See `auth.md` ("Interceptor") for all outcomes.

### One search, end to end

```mermaid
sequenceDiagram
    participant U as User
    participant F as SearchForm / filter components
    participant S as searchStore (Pinia)
    participant Q as useClinicalSearch / useNonClinicalSearch
    participant A as services/api.ts + apiClient
    participant B as Backend (via nginx /api)

    U->>F: pick filters in the selected scope tab
    F->>S: setFilter -> draftFilters
    U->>F: Search
    F->>S: commit(): committedFilters, committedDatasetType, URL ?tab=
    S-->>Q: committed state changes, enabled becomes true for that scope only
    Q->>A: postQuery or postNonClinicalQuery
    A->>B: POST /datasets or /images with requestedScope
    B-->>A: Beacon V2 response
    A-->>Q: typed data
    Q-->>F: data, isLoading, isError (cached per query key)
```

Draft filters (`draftFilters`) are what the form shows. Committed filters (`committedFilters`) are
what the last search sent. Only `commit()` copies draft to committed, so editing a field never fires
a search. See `state.md`.

## 3. Clinical and non-clinical: how they are separated

The user searches one scope at a time. There is no request that covers both. Separation is applied in
four places: which fields show, which values load, which endpoint is called, and which result
component renders.

### 3.1 Side by side

|                          | Clinical                                                                          | Non-clinical                                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope id                 | `clinical`                                                                        | `non_clinical`                                                                                                                                                   |
| Search endpoint          | `POST /datasets`                                                                  | `POST /images`                                                                                                                                                   |
| API function             | `postQuery`                                                                       | `postNonClinicalQuery`                                                                                                                                           |
| `requestedScope` in body | `clinical`                                                                        | `non_clinical`                                                                                                                                                   |
| `requestedGranularity`   | `record`                                                                          | `count`                                                                                                                                                          |
| Composable and query key | `useClinicalSearch`, `['search', 'clinical', filters, includeComplementary]`      | `useNonClinicalSearch`, `['search', 'non_clinical', filters]`                                                                                                    |
| Enabled when             | filters committed and `committedDatasetType === 'clinical'`                       | filters committed and `committedDatasetType === 'non_clinical'`                                                                                                  |
| What the backend returns | Dataset list with id, title, description, URL, image counts, `relatedDatasets`    | Only `numTotalResults`. No dataset identity, no `resultSet`                                                                                                      |
| Result component         | `ResultsTable.vue`                                                                | `NonClinicalResults.vue`                                                                                                                                         |
| `includeComplementary`   | Sent when the toggle is on                                                        | Never sent                                                                                                                                                       |
| Access path              | REMS, in a new tab, one application for the selected dataset ids (`buildRemsUrl`) | Dataset on Demand: `POST /dod` with image ids. User is told an email follows                                                                                     |
| Scope-only fields        | `diagnosis`                                                                       | `animal_species`, `animal_strain`, `control_terminology`, `finding`, `finding_severity`, `finding_chronicity`, `finding_distribution`, `finding_result_category` |

The field list in the last row is the state of `docs/prd.md`. The backend `scopes` array in
`/filtering_terms` is the source of truth, not this table.

### 3.2 Non-clinical uses `/images` twice

| Purpose                 | Function                 | Granularity | Returns                            |
| ----------------------- | ------------------------ | ----------- | ---------------------------------- |
| Show the matching count | `postNonClinicalQuery`   | `count`     | `responseSummary.numTotalResults`  |
| Build the DoD request   | `getNonClinicalImageIds` | `record`    | One image id per `resultSet` entry |

The second call runs only when the user clicks to apply, from `useDatasetOnDemand`. Image ids are not
kept in the query cache and are never shown. If the id list is empty while the count was above zero,
the UI shows an error and sends nothing.

### 3.3 How scope reaches each request

| Call                                    | Scope handling                                                                                                                   |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `GET /filtering_terms`                  | No scope. Each term carries `scopes: string[]`. Same response for both tabs                                                      |
| `GET /filtering_scopes`                 | No scope. Defines the tabs                                                                                                       |
| `GET /filtering_terms/{id}/values`      | `scope` param set from `store.datasetType`, omitted for `all`. Key `['values', fieldId, datasetType]`                            |
| `GET /filtering_terms/{id}/suggestions` | Same `scope` param and key rule                                                                                                  |
| `POST /datasets`                        | `requestedScope: 'clinical'`                                                                                                     |
| `POST /images`                          | `requestedScope: 'non_clinical'`, hard-coded in `api.ts`                                                                         |
| `POST /ai/filters`                      | Scope deliberately not sent. The model sees every field and the UI derives the tab from the fields in the answer (`deriveScope`) |
| `GET /status`                           | No scope. Response has a per-scope breakdown, shown one stat per scope                                                           |

Because `/values` is scope-aware, a value offered in one scope may not exist in the other. This is why
no filter is copied between scopes.

### 3.4 Selecting and switching scope in the UI

- `ScopeSelector` renders one tab per scope from `/filtering_scopes`, minus `hidden_scopes`.
  With one visible scope there are no tabs and searches target that scope.
- `searchStore.datasetType` is the selected scope. `committedDatasetType` is the scope of the last
  search. Both start as `'all'`, which only means "default not set yet". No query is enabled for `all`.
- `SearchForm` shows a field only when `field.scopes` includes the selected scope. Fields in both
  scopes appear in both tabs.
- `selectScope(type)` saves the draft and committed state of the scope being left into
  `scopeSnapshots`, restores the target scope's state (empty on first visit) and rewrites the URL.
  A reload loses the snapshots.
- The URL carries `?tab=<scope>` and the filters of the active scope only. On load, a scope-only
  filter in the URL decides the starting tab; otherwise the default is `clinical`, or the first
  visible scope.
- The results section renders `NonClinicalResults` and `ResultsTable` together. Each renders itself
  only when `committedDatasetType` matches its scope (`isActiveTab`).

Details: `state.md` ("Scope of the search"), `multi-service.md` ("Scope selector and frame").

## 4. Rules when changing this area

1. Add every new backend path to `docker/nginx.conf`, or it 404s in the container. The Vite dev proxy
   does not restrict paths, so the miss only shows after a build.
2. Call the backend only through `services/api.ts`. A new endpoint gets one function there and one
   composable in `composables/query/`.
3. Put the scope in the query key of anything scope-dependent, or the cache returns the other scope's
   data.
4. Do not copy filters between scopes and do not add a cross-scope search. Access is applied for one
   scope at a time, and the two scopes use different access paths (REMS vs DoD).
5. Non-clinical results must stay aggregate. Do not render image ids or dataset identity for the
   non-clinical scope.
6. A field's scope membership comes from the backend `scopes` array. Do not hard-code field ids to
   scopes in components.
