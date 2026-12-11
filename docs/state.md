# CSC Discovery — State Management

## Ownership Rules

| Data | Owner | Reason |
|---|---|---|
| Selected filters | Pinia | UI state — survives component unmount |
| Selected scope (`datasetType`) | Pinia | UI state — survives component unmount. Always a real scope (`clinical` or `non_clinical`) once `ScopeSelector` has set the default |
| Loading / error states | TanStack Query | Never duplicate in Pinia |
| Server data (results, options) | TanStack Query | Caching, deduplication, refetch |
| Auth status | Pinia | Synchronous, no server fetch |
| UI state (modal open, active tab) | Pinia or local `ref` | No server involvement |

**Rule: Pinia stores must never contain `isLoading`, `error`, or raw server response data.**

## TanStack Query — Query Keys and staleTime

| Query key | staleTime | enabled | Notes |
|---|---|---|---|
| `['filteringTerms']` | Infinity | always | Fields listed in `fields.yaml` `hidden` are filtered out via `select` in `useFilteringTerms`. `useFieldScopes` shares this key but uses its own `select` that intentionally includes hidden fields — see note below |
| `['filteringScopes']` | Infinity | always | |
| `['values', fieldId, datasetType]` | 4h | always | Scope is `store.datasetType`. `useAIFilterInput` fetches the same key, so an AI answer fills the cache the picker then reads |
| `['suggestions', fieldId, term, datasetType]` | 5min | `term.length > 1` | Same scope as `values` |
| `['deploymentStatus']` | 5min | always | `refetchInterval: 5min` too — polls while mounted. Uses `getStatus` |
| `['search', 'clinical', committedFilters]` | — | `hasCommittedFilters && committedDatasetType === 'clinical'` | Uses `postQuery` |
| `['search', 'non_clinical', committedFilters]` | — | `hasCommittedFilters && committedDatasetType === 'non_clinical'` | Uses `postNonClinicalQuery` — always count granularity |

Only the committed scope's query runs. There is no search across both scopes. The `'all'` value exists in `DatasetType` for the AI scope decision and as the value before the default is set, and no query is enabled for it.

### Scope of the search

The user searches one scope at a time. `store.datasetType` (draft) and `store.committedDatasetType` (last search) hold it.

- `ScopeSelector` (`components/filters/ScopeSelector.vue`) owns the default. A watcher runs on load and when the scope list changes. When the stored scope is not a visible scope (the initial `'all'`, an invalid `?tab=`, a scope hidden by `hidden_scopes`, or an old link without `tab`), it calls `resetScope`. Filters restored from the URL decide first: a scope-only filter opens its own scope. Otherwise the default is `clinical`, or the first visible scope.
- Each scope keeps its own search state in memory (`scopeSnapshots`: draft filters, committed filters, both complementary flags). A tab click calls `store.selectScope(type)` synchronously: it saves the state of the scope being left, restores the state of the target scope (empty on first visit) and rewrites the URL to that restored search. No filter is copied between scopes, so a value is never applied in a scope whose `/values` list does not offer it. Results come back from the TanStack cache. A reload loses the snapshots, and the URL holds only the active scope's search. `ScopeSelector` sets a screen reader announcement with the scope description.
- The AI input decides the scope first. When it switches scope it calls `store.selectScope`, which restores the target scope's earlier filters. The returned filters are then written over them, and restored filters the response does not mention stay, so a short prompt can add to an earlier search. Without a scope switch the response is still the complete set and clears shown fields it omits. Returned values that the target scope's `/values` list does not offer are dropped without a message (`utils/scopeValues.ts`: `allowedValueKeys`, `splitByAvailability`; key `concept_id ?? value`; the static `controlledValues` when the list is empty).

### `useFieldScopes` — hidden fields are intentionally included

`useFieldScopes` (`composables/ui/useFieldScopes.ts`) shares the `['filteringTerms']` query key but uses a different `select` that does **not** filter out hidden fields. This is intentional: some fields (e.g. `animal_species`) can be hidden from the UI but are still scope-specific. If hidden fields were excluded, a hidden scope-only filter in a URL would not decide the starting scope. `ScopeSelector` uses it to derive the starting scope from filters restored from the URL.

### `useResolveUrlLabels` — URL concept ID resolution

`useResolveUrlLabels` (`composables/query/useResolveUrlLabels.ts`) runs on page load after `initFromUrl`. It fetches `['filteringTerms']` and then `['values', fieldId]` for each ontology filter restored from the URL, resolving raw concept IDs (e.g. `337915000`) to human-readable labels (e.g. `Human`). Failures are silent — raw IDs fall back to the `ResultsBanner` display. Not a reactive query; called imperatively from the route's setup.

## Pinia — Search Store (`stores/searchStore.ts`)

How filters, scope, the URL and the search query move between each other:

```mermaid
flowchart TD
    subgraph P["Pinia searchStore"]
        D["draftFilters<br/>datasetType"]
        C["committedFilters<br/>committedDatasetType"]
        S[("scopeSnapshots<br/>one per scope, in memory")]
    end
    U["URL query params"]
    Q["TanStack Query<br/>search, scope, committedFilters"]

    E["User edits a field"] -->|"setFilter()"| D
    D -->|"commit()"| C
    C -->|"syncUrl()"| U
    C --> Q
    T["User clicks a scope tab"] -->|"selectScope()"| S
    S -->|"restore target scope"| D
    S -->|"restore target scope"| C
    U -->|"read on load"| L["Page load"]
    L -->|"initFromUrl()"| D
    L -->|"initFromUrl()"| C
```

### State

| Field | Type | Description |
|---|---|---|
| `draftFilters` | `BeaconQueryFilter[]` | Filters updated on every field change |
| `committedFilters` | `BeaconQueryFilter[]` | Filters from the last submitted search |
| `datasetType` | `DatasetType` | Selected scope. The UI only selects `'clinical'` or `'non_clinical'`; `'all'` is the value before the default is set |
| `committedDatasetType` | `DatasetType` | Scope of the last submitted search |

### Computed

| Name | Description |
|---|---|
| `hasCommittedFilters` | `true` when `committedFilters` is non-empty |

### Actions

| Action | Description |
|---|---|
| `setFilter(id, value, label?)` | Add/update/remove a draft filter. Empty value removes. `label[]` stores display names for concept IDs. |
| `removeFilters(ids[])` | Remove specific fields from draft only — `committedFilters` unchanged |
| `setDatasetType(type)` | Update the draft scope only |
| `selectScope(type)` | Scope change from the selector or the AI input. Saves the state of the scope being left, restores the target scope's state (empty on first visit), sets `committedDatasetType` and rewrites the URL to the restored search. No-op when the scope is already selected |
| `resetScope(scope = 'all')` | Set draft and committed scope without touching filters — used for the default scope and for an invalid `?tab=` |
| `commit()` | Promote all draft state to committed and sync to URL |
| `clearFilters()` | Clear filters, results and the complementary toggle of the active scope only. Keeps the selected scope, keeps `?tab=` in the URL and leaves the saved state of other scopes alone |
| `initFromUrl(filters, scope?)` | Populate store from URL on page load |
| `setUrlLabel(id, label[])` | Patch display labels onto a filter after concept ID resolution |

### URL Sync

`commit()` serializes state to `?`-query params:
- Each filter → `?{id}={value}` (array values joined with `,`)
- `tab` is written whenever the scope is not `'all'`, by `commit()`, `selectScope` and `clearFilters`. A link without `tab`, or with an invalid one, is handled by the `ScopeSelector` default watcher

`initFromUrl()` restores state on page load. `observation_type` is an ordinary filter in `draftFilters` — URL-restored via the normal filter path, no special handling.

## What Goes Where — Decision Guide

```
Is this server data?
  Yes → TanStack Query
  No  →
    Does it need to persist across component unmounts?
      Yes → Pinia
      No  → local ref / reactive
```