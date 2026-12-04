import { computed, onUnmounted, ref } from 'vue'
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/vue-query'
import {
  getFieldValues,
  getFilteringScopes,
  getFilteringTerms,
  interpretFilters,
} from '@/services/api'
import { fieldsConfig } from '@/services/config'
import { useSearchStore, type DatasetType } from '@/stores/searchStore'
import type {
  AIInterpretation,
  BeaconFilteringTerm,
  BeaconQueryFilter,
  FieldValue,
} from '@/types/beacon'
import { deriveScope, toStoreFilter, type StoreFilter } from '@/utils/aiFilters'
import { allowedValueKeys, hasValueList, splitByAvailability } from '@/utils/scopeValues'

// Store actions that mean the user changed the filter form by hand (or reset it). While a
// request runs they abort it, because the response replaces the whole draft.
const MANUAL_ACTIONS = new Set([
  'setFilter',
  'removeFilters',
  'switchScope',
  'selectScope',
  'setDatasetType',
  'setIncludeComplementary',
  'clearFilters',
])

/**
 * Removes the values of one filter that the target scope does not offer. A filter left with
 * no value is dropped (`filter: null`). `removed` lists each removed value as "Field: value".
 */
function keepAvailableValues(
  filter: StoreFilter,
  term: BeaconFilteringTerm,
  offeredValues: FieldValue[],
): { filter: StoreFilter | null; removed: string[] } {
  const values = Array.isArray(filter.value) ? filter.value : [filter.value]
  if (values.length === 0) return { filter, removed: [] }

  const { keptValues, keptLabels, removedLabels } = splitByAvailability(
    values,
    filter.labels,
    allowedValueKeys(term, offeredValues),
  )
  const removed = removedLabels.map((label) => `${term.label}: ${label}`)

  if (keptValues.length === 0) return { filter: null, removed }
  if (removed.length === 0) return { filter, removed }

  return {
    filter: {
      ...filter,
      value: Array.isArray(filter.value) ? keptValues : keptValues[0]!,
      ...(keptLabels ? { labels: keptLabels } : {}),
    },
    removed,
  }
}

export type AIInputState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'success'; interpretation: string; switchedTo?: string; removed: string[] }
  | { kind: 'not-understood'; interpretation: string }
  | { kind: 'mixed-scope' }
  | { kind: 'error' }

/**
 * Natural-language filter input. `submit` sends the instruction with the current draft filters
 * and gets back the complete filter set after the instruction. The draft is replaced by that
 * set, completely or not at all: labels for new concept ids are fetched first, nothing is
 * written to the store when any step fails, and the search is committed once at the end.
 *
 * Returns `true` from `submit` only when the filters were applied.
 */
export function useAIFilterInput() {
  const queryClient = useQueryClient()
  const store = useSearchStore()
  const state = ref<AIInputState>({ kind: 'idle' })
  // A scope change in progress also writes the draft, so the two must not run together.
  const runningScopeChanges = useIsMutating({ mutationKey: ['scopeChange'] })
  const isBlocked = computed(() => runningScopeChanges.value > 0)
  const mutation = useMutation({
    mutationFn: ({
      query,
      filters,
      signal,
    }: {
      query: string
      filters: BeaconQueryFilter[]
      signal: AbortSignal
    }) => interpretFilters({ query, filters }, signal),
  })

  let controller: AbortController | null = null
  // True only while apply() writes to the store, so its own writes are not taken for edits.
  let applying = false
  // A manual change during a request cancels it silently; otherwise it dismisses the message.
  store.$onAction(({ name }) => {
    if (!MANUAL_ACTIONS.has(name) || applying) return
    if (state.value.kind === 'loading') cancel()
    else state.value = { kind: 'idle' }
  })

  onUnmounted(() => controller?.abort())

  function dismiss() {
    if (state.value.kind !== 'loading') state.value = { kind: 'idle' }
  }

  function cancel() {
    controller?.abort()
    controller = null
    state.value = { kind: 'idle' }
  }

  async function submit(text: string): Promise<boolean> {
    if (controller || isBlocked.value) return false
    const current = new AbortController()
    controller = current
    state.value = { kind: 'loading' }

    try {
      const response = await mutation.mutateAsync({
        query: text,
        filters: store.draftFilters,
        signal: current.signal,
      })
      if (current.signal.aborted) return false
      return await apply(response, current.signal)
    } catch {
      // An abort is a user decision, not a failure: cancel() already reset the state.
      if (current.signal.aborted) return false
      state.value = { kind: 'error' }
      return false
    } finally {
      if (controller === current) controller = null
    }
  }

  async function fetchValues(fieldId: string, scope: DatasetType): Promise<FieldValue[]> {
    // Same key as useFieldValues for this scope, so the picker reuses the cached list.
    return queryClient.query({
      queryKey: ['values', fieldId, scope],
      queryFn: () => getFieldValues(fieldId, scope),
      staleTime: 4 * 60 * 60 * 1000,
    })
  }

  async function apply(response: AIInterpretation, signal: AbortSignal): Promise<boolean> {
    const [termsResponse, scopes] = await Promise.all([
      queryClient.query({
        queryKey: ['filteringTerms'],
        queryFn: getFilteringTerms,
        staleTime: Infinity,
      }),
      queryClient.query({
        queryKey: ['filteringScopes'],
        queryFn: getFilteringScopes,
        staleTime: Infinity,
      }),
    ])
    const terms = new Map(termsResponse.response.filteringTerms.map((t) => [t.id, t] as const))

    // Nothing to apply: the filters stay exactly as they are.
    if (!response.answerable) {
      state.value = { kind: 'not-understood', interpretation: response.interpretation }
      return false
    }

    // The backend sees every field. Drop what the form cannot show (hidden or unknown fields);
    // such draft filters are left alone below.
    const isShown = (id: string) => terms.has(id) && !fieldsConfig.hidden.includes(id)
    const usable = response.filters.filter((f) => isShown(f.id))
    if (usable.length === 0 && response.filters.length > 0) {
      state.value = { kind: 'not-understood', interpretation: response.interpretation }
      return false
    }

    // The scope is decided first, because the value lists to check against belong to it.
    const fieldScopes = new Map(
      termsResponse.response.filteringTerms.map((t) => [t.id, t.scopes] as const),
    )
    const decision = deriveScope(
      usable.map((f) => f.id),
      fieldScopes,
      scopes.map((s) => s.id),
      store.datasetType,
    )
    if (decision.kind === 'mixed') {
      state.value = { kind: 'mixed-scope' }
      return false
    }
    const targetScope: DatasetType = decision.kind === 'switch' ? decision.scope : store.datasetType

    // Labels of concept ids that are already selected sit on the draft and win over the list.
    const draftLabels = (fieldId: string) => {
      const draft = store.draftFilters.find((d) => d.id === fieldId)
      const known = new Map<string, string>()
      if (draft && Array.isArray(draft.value) && draft.label?.length === draft.value.length) {
        draft.value.forEach((v, i) => known.set(v, draft.label![i]!))
      }
      return known
    }
    const valuesByField = new Map<string, FieldValue[]>()
    await Promise.all(
      usable
        .filter((f) => hasValueList(terms.get(f.id)!))
        .map(async (f) => valuesByField.set(f.id, await fetchValues(f.id, targetScope))),
    )

    const mapped: StoreFilter[] = []
    for (const f of usable) {
      const result = toStoreFilter(
        terms.get(f.id)!.type,
        f,
        valuesByField.get(f.id),
        draftLabels(f.id),
      )
      if (result === null) {
        state.value = { kind: 'error' }
        return false
      }
      mapped.push(result)
    }

    // A value that the target scope does not offer is dropped, like in a manual scope change.
    const available: StoreFilter[] = []
    const removedValues: string[] = []
    for (const filter of mapped) {
      const offeredValues = valuesByField.get(filter.id)
      if (!offeredValues) {
        available.push(filter)
        continue
      }
      const result = keepAvailableValues(filter, terms.get(filter.id)!, offeredValues)
      if (result.filter) available.push(result.filter)
      removedValues.push(...result.removed)
    }
    if (available.length === 0 && mapped.length > 0) {
      state.value = { kind: 'not-understood', interpretation: response.interpretation }
      return false
    }

    // Last point of no return: a cancel during the lookups above must change nothing.
    if (signal.aborted) return false

    let removedFields: string[] = []
    let switchedTo: string | undefined
    applying = true
    try {
      // Tab first, so the fields exist in the form before their values are written.
      if (decision.kind === 'switch') {
        removedFields = store
          .switchScope(decision.scope, fieldScopes)
          .map((id) => terms.get(id)?.label ?? id)
        switchedTo = scopes.find((s) => s.id === decision.scope)?.label ?? decision.scope
      }
      // The response is the complete set: a shown field that is absent from it is cleared.
      const kept = new Set(available.map((f) => f.id))
      store.removeFilters(
        store.draftFilters.filter((d) => isShown(d.id) && !kept.has(d.id)).map((d) => d.id),
      )
      for (const f of available) {
        store.setFilter(f.id, f.value, f.labels, f.includeDescendantTerms)
      }
      store.commit()
    } finally {
      applying = false
    }

    state.value = {
      kind: 'success',
      interpretation: response.interpretation,
      removed: [...removedFields, ...removedValues],
      ...(switchedTo !== undefined ? { switchedTo } : {}),
    }
    return true
  }

  return { state, isBlocked, submit, cancel, dismiss }
}
