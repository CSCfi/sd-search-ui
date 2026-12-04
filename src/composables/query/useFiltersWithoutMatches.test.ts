import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { useSearchStore } from '@/stores/searchStore'
import type { BeaconQueryFilter } from '@/types/beacon'

const getFilteringTerms = vi.fn<() => Promise<unknown>>()
const getFilteringScopes = vi.fn<() => Promise<unknown>>()
const getFieldValues = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/services/api', () => ({
  getFilteringTerms: () => getFilteringTerms(),
  getFilteringScopes: () => getFilteringScopes(),
  getFieldValues: (...args: unknown[]) => getFieldValues(...args),
}))

const { useFiltersWithoutMatches } = await import('./useFiltersWithoutMatches')

let result: { value: BeaconQueryFilter[] }
const Host = defineComponent({
  setup() {
    result = useFiltersWithoutMatches()
    return () => null
  },
})

const terms = [
  { id: 'diagnosis', type: 'ontology', label: 'Diagnosis', description: '', scopes: ['clinical'] },
  {
    id: 'anatomical_site',
    type: 'ontology',
    label: 'Anatomical site',
    description: '',
    scopes: ['clinical', 'non_clinical'],
  },
  {
    id: 'sex',
    type: 'controlledValue',
    label: 'Sex',
    description: '',
    scopes: ['clinical', 'non_clinical'],
  },
]

describe('useFiltersWithoutMatches', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    getFilteringTerms.mockReset()
    getFilteringTerms.mockResolvedValue({ response: { filteringTerms: terms } })
    getFilteringScopes.mockReset()
    getFilteringScopes.mockResolvedValue([
      { id: 'clinical', label: 'Clinical', description: '' },
      { id: 'non_clinical', label: 'Non-clinical', description: '' },
    ])
    getFieldValues.mockReset()
  })

  async function run() {
    mount(Host, { global: { plugins: [pinia, VueQueryPlugin] } })
    await flushPromises()
    await flushPromises()
  }

  function commitKidneyAndDiagnosis() {
    const store = useSearchStore()
    store.setFilter('anatomical_site', ['64033007'])
    store.setFilter('diagnosis', ['254837009'])
    store.commit()
  }

  it('lists a shared-field filter whose value is missing from the clinical list', async () => {
    getFieldValues.mockImplementation(async (fieldId) =>
      fieldId === 'anatomical_site'
        ? [{ value: 'Breast structure', count: 3, concept_id: '80248007' }]
        : [{ value: 'Carcinoma', count: 3, concept_id: '254837009' }],
    )
    commitKidneyAndDiagnosis()
    await run()

    expect(result.value.map((f) => f.id)).toEqual(['anatomical_site'])
    expect(getFieldValues).toHaveBeenCalledWith('anatomical_site', 'clinical')
  })

  it('lists nothing when the value list request fails', async () => {
    getFieldValues.mockRejectedValue(new Error('boom'))
    commitKidneyAndDiagnosis()
    await run()

    expect(result.value).toEqual([])
  })

  it('lists nothing and requests no value lists when the scope is all', async () => {
    const store = useSearchStore()
    store.setFilter('anatomical_site', ['64033007'])
    store.commit()
    await run()

    expect(result.value).toEqual([])
    expect(getFieldValues).not.toHaveBeenCalled()
  })

  it('does not request value lists for controlled-value fields', async () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setFilter('diagnosis', ['254837009'])
    store.commit()
    getFieldValues.mockResolvedValue([{ value: 'Carcinoma', count: 1, concept_id: '254837009' }])
    await run()

    expect(getFieldValues).not.toHaveBeenCalledWith('sex', expect.anything())
    expect(result.value).toEqual([])
  })
})
