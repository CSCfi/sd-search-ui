import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { router } from '@service-router'
import type { BeaconQueryFilter } from '@/types/beacon.ts'
import { fieldsConfig } from '@/services/config'

export type DatasetType = 'all' | 'clinical' | 'non_clinical'

interface ScopeSnapshot {
  draftFilters: BeaconQueryFilter[]
  committedFilters: BeaconQueryFilter[]
  includeComplementary: boolean
  committedIncludeComplementary: boolean
}

// Copies the arrays too, because setFilter and setUrlLabel change filters in place.
const cloneFilters = (filters: BeaconQueryFilter[]): BeaconQueryFilter[] =>
  filters.map((f) => ({
    ...f,
    value: Array.isArray(f.value) ? [...f.value] : f.value,
    ...(f.label ? { label: [...f.label] } : {}),
  }))

const isComplementaryEnabled = () => fieldsConfig.complementary === true

export const useSearchStore = defineStore('search', () => {
  const draftFilters = ref<BeaconQueryFilter[]>([])
  const committedFilters = ref<BeaconQueryFilter[]>([])
  const datasetType = ref<DatasetType>('all')
  const committedDatasetType = ref<DatasetType>('all')
  const includeComplementary = ref(false)
  const committedIncludeComplementary = ref(false)

  // Search state of each scope the user has left, kept in memory only. A reload loses it.
  const scopeSnapshots = ref<Partial<Record<DatasetType, ScopeSnapshot>>>({})

  const setFilter = (
    id: string,
    value: string | string[],
    label?: string[],
    includeDescendantTerms?: boolean,
  ) => {
    const existing = draftFilters.value.findIndex((f) => f.id === id)
    const isEmpty = Array.isArray(value) ? value.length === 0 : value === ''

    if (isEmpty) {
      draftFilters.value = draftFilters.value.filter((f) => f.id !== id)
    } else {
      const entry: BeaconQueryFilter = { id, value, operator: '=' }
      if (label !== undefined) entry.label = label
      if (includeDescendantTerms !== undefined)
        entry.includeDescendantTerms = includeDescendantTerms

      if (existing >= 0) {
        draftFilters.value[existing] = entry
      } else {
        draftFilters.value.push(entry)
      }
    }
  }

  // Remove filters from draft state only.
  // `committedFilters` stays unchanged so the visible results still reflect the last executed search.
  // Callers pass filter ids and decide which scoped fields should be removed.
  const removeFilters = (ids: string[]) => {
    draftFilters.value = draftFilters.value.filter((f) => !ids.includes(f.id))
  }

  const hasCommittedFilters = computed(() => committedFilters.value.length > 0)

  const setDatasetType = (type: DatasetType) => {
    datasetType.value = type
  }

  const setIncludeComplementary = (value: boolean) => {
    if (value && !isComplementaryEnabled()) return
    includeComplementary.value = value
  }

  // Set both the current and the committed scope without touching filters. Used for the
  // default scope and to recover from an invalid `?tab=` value, so later searches never
  // reuse an unsupported scope.
  const resetScope = (scope: DatasetType = 'all') => {
    datasetType.value = scope
    committedDatasetType.value = scope
  }

  // Each scope keeps its own filters, complementary toggle and committed search. Leaving a scope
  // saves them and entering a scope restores them, so the user can return to an earlier search.
  // No filter is copied between scopes, because the other scope's value list may not offer it.
  const selectScope = (type: DatasetType) => {
    if (type === datasetType.value) return
    if (datasetType.value !== 'all') {
      scopeSnapshots.value[datasetType.value] = {
        draftFilters: cloneFilters(draftFilters.value),
        committedFilters: cloneFilters(committedFilters.value),
        includeComplementary: includeComplementary.value,
        committedIncludeComplementary: committedIncludeComplementary.value,
      }
    }
    const saved = scopeSnapshots.value[type]
    datasetType.value = type
    committedDatasetType.value = type
    draftFilters.value = saved ? cloneFilters(saved.draftFilters) : []
    committedFilters.value = saved ? cloneFilters(saved.committedFilters) : []
    includeComplementary.value = saved?.includeComplementary ?? false
    committedIncludeComplementary.value = saved?.committedIncludeComplementary ?? false
    syncUrl(committedFilters.value, committedIncludeComplementary.value)
  }

  // The selected scope stays: the user remains on the scope they chose. Snapshots of the other
  // scopes are not touched.
  const clearFilters = () => {
    draftFilters.value = []
    committedFilters.value = []
    committedDatasetType.value = datasetType.value
    includeComplementary.value = false
    committedIncludeComplementary.value = false
    void router.replace({ query: datasetType.value !== 'all' ? { tab: datasetType.value } : {} })
  }

  const syncUrl = (filters: BeaconQueryFilter[], complementary: boolean) => {
    const filterEntries = Object.fromEntries(
      filters.map((f) => [f.id, Array.isArray(f.value) ? f.value.join(',') : f.value]),
    )
    void router.replace({
      query: {
        ...filterEntries,
        ...(datasetType.value !== 'all' ? { tab: datasetType.value } : {}),
        ...(complementary ? { complementary: 'true' } : {}),
      },
    })
  }

  // Apply the current draft as the active search state and sync it to the URL.
  // Array-valued filters are serialized as comma-separated query params, and the default
  // dataset type (`all`) is omitted from the URL.
  const commit = () => {
    committedFilters.value = [...draftFilters.value]
    committedDatasetType.value = datasetType.value
    committedIncludeComplementary.value = includeComplementary.value
    syncUrl(committedFilters.value, includeComplementary.value)
  }

  // URL values are untrusted. Filters and scope commit immediately and self-correct if
  // invalid via resetScope().
  const initFromUrl = (
    filters: BeaconQueryFilter[],
    scope?: DatasetType,
    complementary?: boolean,
  ) => {
    draftFilters.value = filters
    committedFilters.value = [...filters]
    if (scope) {
      datasetType.value = scope
      committedDatasetType.value = scope
    }
    if (complementary && isComplementaryEnabled()) {
      includeComplementary.value = true
      committedIncludeComplementary.value = true
    }
  }

  const setUrlLabel = (id: string, label: string[]) => {
    const f = draftFilters.value.find((f) => f.id === id)
    if (f) f.label = label
    const cf = committedFilters.value.find((f) => f.id === id)
    if (cf) cf.label = label
  }

  return {
    draftFilters,
    committedFilters,
    hasCommittedFilters,
    datasetType,
    committedDatasetType,
    includeComplementary,
    committedIncludeComplementary,
    setFilter,
    removeFilters,
    setDatasetType,
    selectScope,
    setIncludeComplementary,
    resetScope,
    clearFilters,
    commit,
    initFromUrl,
    setUrlLabel,
  }
})
