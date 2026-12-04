import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { router } from '@service-router'
import type { BeaconQueryFilter } from '@/types/beacon.ts'
import { fieldsConfig } from '@/services/config'
import { splitByAvailability } from '@/utils/scopeValues'

export type DatasetType = 'all' | 'clinical' | 'non_clinical'

/** What a scope change removed from the draft, for the notice shown to the user. */
export interface ScopeChange {
  removedFilters: string[]
  removedValues: { fieldId: string; labels: string[] }[]
}

const isComplementaryEnabled = () => fieldsConfig.complementary === true

export const useSearchStore = defineStore('search', () => {
  const draftFilters = ref<BeaconQueryFilter[]>([])
  const committedFilters = ref<BeaconQueryFilter[]>([])
  const datasetType = ref<DatasetType>('all')
  const committedDatasetType = ref<DatasetType>('all')
  const includeComplementary = ref(false)
  const committedIncludeComplementary = ref(false)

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

  // Switch the draft tab and drop draft filters whose field is outside the new scope.
  // Ids absent from `fieldScopes` are kept. Committed filters are left alone, so the visible
  // results keep matching the search that produced them. Returns the dropped field ids.
  const switchScope = (type: DatasetType, fieldScopes?: Map<string, string[]>): string[] => {
    const dropped =
      type === 'all'
        ? []
        : draftFilters.value
            .filter((f) => {
              const fieldScope = fieldScopes?.get(f.id)
              return fieldScope !== undefined && !fieldScope.includes(type)
            })
            .map((f) => f.id)

    datasetType.value = type
    if (dropped.length > 0) removeFilters(dropped)
    return dropped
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

  // Clear committed filters when changing scope so previous results disappear.
  // The caller supplies allowed value keys (`concept_id ?? value`).
  // Fields without an allowed-values entry keep all their values.
  const selectScope = (
    type: DatasetType,
    fieldScopes?: Map<string, string[]>,
    allowedValues: Map<string, Set<string>> = new Map(),
  ): ScopeChange => {
    const removedFilters = switchScope(type, fieldScopes)

    const removedValues: ScopeChange['removedValues'] = []
    for (const filter of draftFilters.value) {
      const allowedKeys = allowedValues.get(filter.id)
      if (!allowedKeys) continue

      // The AI input and the URL store a single value as a plain string.
      const values = Array.isArray(filter.value) ? filter.value : [filter.value]
      const { keptValues, keptLabels, removedLabels } = splitByAvailability(
        values,
        filter.label,
        allowedKeys,
      )
      if (removedLabels.length === 0) continue

      removedValues.push({ fieldId: filter.id, labels: removedLabels })
      const remainingValue = Array.isArray(filter.value) ? keptValues : (keptValues[0] ?? '')
      setFilter(filter.id, remainingValue, keptLabels, filter.includeDescendantTerms)
    }

    committedFilters.value = []
    committedIncludeComplementary.value = false
    committedDatasetType.value = type
    void router.replace({ query: { tab: type } })
    return { removedFilters, removedValues }
  }

  // The selected scope stays: the user remains on the scope they chose.
  const clearFilters = () => {
    draftFilters.value = []
    committedFilters.value = []
    committedDatasetType.value = datasetType.value
    includeComplementary.value = false
    committedIncludeComplementary.value = false
    void router.replace({ query: datasetType.value !== 'all' ? { tab: datasetType.value } : {} })
  }

  // Apply the current draft as the active search state and sync it to the URL.
  // Array-valued filters are serialized as comma-separated query params, and the default
  // dataset type (`all`) is omitted from the URL.
  const commit = () => {
    committedFilters.value = [...draftFilters.value]
    committedDatasetType.value = datasetType.value
    committedIncludeComplementary.value = includeComplementary.value
    const filterEntries = Object.fromEntries(
      committedFilters.value.map((f) => [
        f.id,
        Array.isArray(f.value) ? f.value.join(',') : f.value,
      ]),
    )
    router.replace({
      query: {
        ...filterEntries,
        ...(datasetType.value !== 'all' ? { tab: datasetType.value } : {}),
        ...(includeComplementary.value ? { complementary: 'true' } : {}),
      },
    })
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
    switchScope,
    selectScope,
    setIncludeComplementary,
    resetScope,
    clearFilters,
    commit,
    initFromUrl,
    setUrlLabel,
  }
})
