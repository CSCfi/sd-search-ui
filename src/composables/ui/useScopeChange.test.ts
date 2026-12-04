import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { getFieldValues, getFilteringTerms } from '@/services/api'
import { useScopeChange } from '@/composables/ui/useScopeChange'
import { useSearchStore } from '@/stores/searchStore'
import type { BeaconFilteringTermsResponse, FieldValue } from '@/types/beacon'

vi.mock('@/services/api', () => ({
  getFilteringTerms: vi.fn<() => Promise<BeaconFilteringTermsResponse>>(),
  getFieldValues: vi.fn<(fieldId: string, scope?: string) => Promise<FieldValue[]>>(),
}))

vi.mock('@service-router', () => ({ router: { replace: vi.fn<() => void>() } }))

const BOTH = ['clinical', 'non_clinical']

function term(id: string, type: string, scopes: string[], controlledValues?: string[]) {
  return { id, type, label: id, description: '', scopes, controlledValues }
}

const TERMS = {
  meta: { apiVersion: '2.0', beaconId: 'test', returnedSchemas: [] },
  response: {
    filteringTerms: [
      term('anatomical_site', 'ontology', BOTH),
      term('staining_target', 'keyword', BOTH),
      term('sex', 'controlledValue', BOTH, ['Female', 'Male']),
      term('age_at_extraction', 'iso8601Range', BOTH),
      term('dataset_description', 'text', BOTH),
      term('diagnosis', 'ontology', ['clinical']),
      term('finding', 'ontology', ['non_clinical']),
    ],
  },
} as BeaconFilteringTermsResponse

function setup() {
  let api!: ReturnType<typeof useScopeChange>
  const Host = defineComponent({
    setup() {
      api = useScopeChange()
      return () => null
    },
  })
  mount(Host, { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] } })
  return api
}

describe('useScopeChange', () => {
  let store: ReturnType<typeof useSearchStore>

  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    store = useSearchStore()
    store.resetScope('clinical')
    vi.mocked(getFilteringTerms).mockResolvedValue(TERMS)
    vi.mocked(getFieldValues).mockResolvedValue([])
  })

  it('looks up the new scope only for shared filters that have a value list', async () => {
    store.setFilter('anatomical_site', ['10'])
    store.setFilter('sex', ['Female'])
    store.setFilter('age_at_extraction', 'P40Y-P50Y')
    store.setFilter('dataset_description', 'lung')
    store.setFilter('diagnosis', ['1'])
    const api = setup()

    await api.changeScope('non_clinical')

    const lookups = vi.mocked(getFieldValues).mock.calls.map((call) => call.join(':'))
    expect(lookups.sort()).toEqual(['anatomical_site:non_clinical', 'sex:non_clinical'])
  })

  it('keeps ontology values by concept id and free-text values by value', async () => {
    store.setFilter('anatomical_site', ['10', '20'], ['Lung', 'Kidney'])
    store.setFilter('staining_target', ['CD3', 'CD20'])
    vi.mocked(getFieldValues).mockImplementation(async (fieldId) =>
      fieldId === 'anatomical_site'
        ? [{ value: 'Kidney', count: 1, concept_id: '20' }]
        : [{ value: 'CD20', count: 1, concept_id: null }],
    )
    const api = setup()

    const change = await api.changeScope('non_clinical')

    expect(store.draftFilters.map((filter) => [filter.id, filter.value])).toEqual([
      ['anatomical_site', ['20']],
      ['staining_target', ['CD20']],
    ])
    expect(change.removedValues).toEqual([
      { fieldId: 'anatomical_site', labels: ['Lung'] },
      { fieldId: 'staining_target', labels: ['CD3'] },
    ])
  })

  it('uses the static controlled values when the list is empty', async () => {
    store.setFilter('sex', ['Female', 'Unknown'])
    const api = setup()

    await api.changeScope('non_clinical')

    expect(store.draftFilters[0]?.value).toEqual(['Female'])
  })

  it('drops filters of the other scope and reports them', async () => {
    store.setFilter('diagnosis', ['1'])
    const api = setup()

    const change = await api.changeScope('non_clinical')

    expect(change.removedFilters).toEqual(['diagnosis'])
    expect(store.datasetType).toBe('non_clinical')
    expect(store.committedDatasetType).toBe('non_clinical')
  })

  it('writes nothing and keeps the scope when a lookup fails', async () => {
    store.setFilter('anatomical_site', ['10'])
    store.setFilter('diagnosis', ['1'])
    store.commit()
    vi.mocked(getFieldValues).mockRejectedValue(new Error('network'))
    const api = setup()

    await expect(api.changeScope('non_clinical')).rejects.toThrow('network')
    await flushPromises()

    expect(store.datasetType).toBe('clinical')
    expect(store.committedDatasetType).toBe('clinical')
    expect(store.draftFilters.map((filter) => filter.id)).toEqual(['anatomical_site', 'diagnosis'])
    expect(store.committedFilters).toHaveLength(2)
    expect(api.isError.value).toBe(true)
  })

  it('is pending while a lookup runs', async () => {
    store.setFilter('anatomical_site', ['10'])
    let finishLookup!: (values: FieldValue[]) => void
    vi.mocked(getFieldValues).mockReturnValue(new Promise((resolve) => (finishLookup = resolve)))
    const api = setup()

    const change = api.changeScope('non_clinical')
    await flushPromises()
    expect(api.isPending.value).toBe(true)
    expect(store.datasetType).toBe('clinical')

    finishLookup([])
    await change
    expect(api.isPending.value).toBe(false)
  })
})
