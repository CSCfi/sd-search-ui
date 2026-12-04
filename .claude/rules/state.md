---
description: Pinia vs TanStack Query rules, caching strategy. Read when working on state management or data fetching.
alwaysApply: false
---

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
| `['values', fieldId, datasetType]` | 4h | always | Scope is `store.datasetType`. `useScopeChange` and `useAIFilterInput` fetch the same key, so a lookup for a scope change or an AI answer fills the cache the picker then reads |
| `['suggestions', fieldId, term, datasetType]` | 5min | `term.length > 1` | Same scope as `values` |
| `['deploymentStatus']` | 5min | always | `refetchInterval: 5min` too — polls while mounted. Uses `getStatus` |
| `['search', 'clinical', committedFilters]` | — | `hasCommittedFilters && committedDatasetType === 'clinical'` | Uses `postQuery` |
| `['search', 'non_clinical', committedFilters]` | — | `hasCommittedFilters && committedDatasetType === 'non_clinical'` | Uses `postNonClinicalQuery` — always count granularity |

Only the committed scope's query runs. There is no search across both scopes. The `'all'` value exists in `DatasetType` for the AI scope decision and as the value before the default is set, and no query is enabled for it.

### Scope of the search

The user searches one scope at a time. `store.datasetType` (draft) and `store.committedDatasetType` (last search) hold it.

- `ScopeSelector` (`components/filters/ScopeSelector.vue`) owns the default. A watcher runs on load and when the scope list changes. When the stored scope is not a visible scope (the initial `'all'`, an invalid `?tab=`, a scope hidden by `hidden_scopes`, or an old link without `tab`), it calls `resetScope`. Filters restored from the URL decide first: a scope-only filter opens its own scope. Otherwise the default is `clinical`, or the first visible scope.
- A tab click runs `useScopeChange` (`composables/ui/useScopeChange.ts`), a mutation with key `['scopeChange']`. It looks up `['values', fieldId, newScope]` for each selected shared filter that has a value list, then calls `store.selectScope`. A failed lookup writes nothing and leaves the scope as it was.
- `ScopeStatus` reads the latest `['scopeChange']` attempt through `useScopeChangeStatus` (`useMutationState`), because the selector owns the mutation and the status slot is another component. Pending, failure and the removal notice are mutation state, never Pinia state.
- The AI input does not use `useScopeChange`. It decides the scope first, then validates values against that scope's lists, and reports removals in its own note. `useAIFilterInput` exposes `isBlocked`, true while a `['scopeChange']` mutation runs.
- The rule for values lives in `utils/scopeValues.ts` (`allowedValueKeys`, `splitByAvailability`) and is shared by both paths: a selected value stays only if `/values?scope=<new>` still lists it (key `concept_id ?? value`; the static `controlledValues` when the list is empty).

### `useFieldScopes` — hidden fields are intentionally included

`useFieldScopes` (`composables/ui/useFieldScopes.ts`) shares the `['filteringTerms']` query key but uses a different `select` that does **not** filter out hidden fields. This is intentional: some fields (e.g. `animal_species`) can be hidden from the UI but are still scope-specific. If hidden fields were excluded, those filters would not be removed correctly when the scope changes. `ScopeSelector` uses it to derive the starting scope from filters restored from the URL.

### `useResolveUrlLabels` — URL concept ID resolution

`useResolveUrlLabels` (`composables/query/useResolveUrlLabels.ts`) runs on page load after `initFromUrl`. It fetches `['filteringTerms']` and then `['values', fieldId]` for each ontology filter restored from the URL, resolving raw concept IDs (e.g. `337915000`) to human-readable labels (e.g. `Human`). Failures are silent — raw IDs fall back to the `ResultsBanner` display. Not a reactive query; called imperatively from the route's setup.

## Pinia — Search Store (`stores/searchStore.ts`)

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
| `switchScope(type, fieldScopes?)` | Set the draft scope and drop draft filters of fields outside it. Committed state is untouched. Used by the AI input |
| `selectScope(type, fieldScopes?, allowedValues?)` | Scope change from the selector. Runs `switchScope`, removes values of shared fields that the new scope does not offer, clears `committedFilters` and the committed complementary flag, sets `committedDatasetType`, and rewrites the URL to only `tab`. Returns a `ScopeChange` (`removedFilters`, `removedValues`) for the notice. `allowedValues` (field id to allowed keys) comes from the caller because the store holds no server data |
| `resetScope(scope = 'all')` | Set draft and committed scope without touching filters — used for the default scope and for an invalid `?tab=` |
| `commit()` | Promote all draft state to committed and sync to URL |
| `clearFilters()` | Clear filters, results and the complementary toggle. Keeps the selected scope and keeps `?tab=` in the URL |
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