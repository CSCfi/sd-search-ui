import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { useSearchStore } from '@/stores/searchStore'

const getFilteringTerms = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const getFilteringScopes = vi.fn<() => Promise<unknown>>()
const getFieldValues = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const postQuery = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const postNonClinicalQuery = vi.fn<(...args: unknown[]) => Promise<unknown>>()

vi.mock('@/services/api', () => ({
  getFilteringTerms: (...args: unknown[]) => getFilteringTerms(...args),
  getFilteringScopes: () => getFilteringScopes(),
  getFieldValues: (...args: unknown[]) => getFieldValues(...args),
  postQuery: (...args: unknown[]) => postQuery(...args),
  postNonClinicalQuery: (...args: unknown[]) => postNonClinicalQuery(...args),
}))

const { default: ResultsBanner } = await import('./ResultsBanner.vue')

describe('ResultsBanner', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    getFilteringTerms.mockReset()
    getFilteringTerms.mockResolvedValue({
      meta: { apiVersion: 'v2.0', beaconId: 'test', returnedSchemas: [] },
      response: {
        filteringTerms: [
          {
            id: 'sex',
            type: 'controlledValue',
            label: 'Sex',
            description: '',
            scopes: ['clinical', 'non_clinical'],
          },
          {
            id: 'anatomical_site',
            type: 'ontology',
            label: 'Anatomical site',
            description: '',
            scopes: ['clinical', 'non_clinical'],
          },
          {
            id: 'diagnosis',
            type: 'ontology',
            label: 'Diagnosis',
            description: '',
            scopes: ['clinical'],
          },
        ],
      },
    })
    getFilteringScopes.mockReset()
    getFilteringScopes.mockResolvedValue([
      { id: 'clinical', label: 'Clinical', description: '' },
      { id: 'non_clinical', label: 'Non-clinical', description: '' },
    ])
    getFieldValues.mockReset()
    getFieldValues.mockImplementation(async (fieldId) =>
      fieldId === 'diagnosis'
        ? [{ value: 'Carcinoma', count: 2, concept_id: '254837009' }]
        : [{ value: 'Breast structure', count: 3, concept_id: '80248007' }],
    )
    postQuery.mockReset()
    postNonClinicalQuery.mockReset()
  })

  function clinicalResponse(total: number) {
    return {
      meta: { apiVersion: 'v2.0', beaconId: 'test', returnedGranularity: 'record' },
      responseSummary: { exists: total > 0, numTotalResults: total },
      response: { resultSet: [] },
    }
  }

  function commitKidneyAndDiagnosis() {
    const store = useSearchStore()
    store.setFilter('anatomical_site', ['64033007'], ['Kidney structure'])
    store.setFilter('diagnosis', ['254837009'], ['Carcinoma'])
    store.commit()
  }

  function mountComponent() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return mount(ResultsBanner, {
      global: { plugins: [pinia, [VueQueryPlugin, { queryClient }]] },
    })
  }

  it('shows active filter tags with resolved labels', async () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()

    expect(wrapper.text()).toContain('Sex')
    expect(wrapper.text()).toContain('Female')
  })

  it('shows nothing before a search is committed', () => {
    const wrapper = mountComponent()
    expect(wrapper.find('.results-banner').exists()).toBe(false)
  })

  it('names a filter with no value in the clinical list when the clinical search is empty', async () => {
    postQuery.mockResolvedValue(clinicalResponse(0))
    commitKidneyAndDiagnosis()

    const wrapper = mountComponent()
    await flushPromises()
    await flushPromises()

    expect(wrapper.text()).toContain('No matches in clinical images:')
    expect(wrapper.find('.filter-tag.no-match').text()).toContain('Kidney structure')
    expect(wrapper.findAll('.filter-tag.no-match')).toHaveLength(1)
    expect(wrapper.find('.no-match-note').attributes('role')).toBe('status')
  })

  it('shows no such group when the clinical search returns results', async () => {
    postQuery.mockResolvedValue(clinicalResponse(5))
    commitKidneyAndDiagnosis()

    const wrapper = mountComponent()
    await flushPromises()
    await flushPromises()

    expect(wrapper.text()).not.toContain('No matches in')
  })

  it('shows no such group when the missing value list failed to load', async () => {
    postQuery.mockResolvedValue(clinicalResponse(0))
    getFieldValues.mockRejectedValue(new Error('boom'))
    commitKidneyAndDiagnosis()

    const wrapper = mountComponent()
    await flushPromises()
    await flushPromises()

    expect(wrapper.text()).not.toContain('No matches in')
  })

  it('does not send a second search request', async () => {
    postQuery.mockResolvedValue(clinicalResponse(0))
    commitKidneyAndDiagnosis()

    mountComponent()
    await flushPromises()
    await flushPromises()

    expect(postQuery).toHaveBeenCalledTimes(1)
  })
})
