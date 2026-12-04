import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { useSearchStore } from '@/stores/searchStore'

const postNonClinicalQuery = vi.fn<(...args: unknown[]) => Promise<unknown>>()
const getFilteringScopes = vi.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([
  { id: 'clinical', label: 'Clinical', description: '' },
  { id: 'non_clinical', label: 'Non-clinical', description: '' },
])
const getNonClinicalImageIds = vi.fn<(...args: unknown[]) => Promise<string[]>>()
const submitDatasetOnDemand = vi.fn<(...args: unknown[]) => Promise<void>>()

vi.mock('@/services/api', () => ({
  getFilteringTerms: () => Promise.resolve({ response: { filteringTerms: [] } }),
  postNonClinicalQuery: (...args: unknown[]) => postNonClinicalQuery(...args),
  getFilteringScopes: (...args: unknown[]) => getFilteringScopes(...args),
  getNonClinicalImageIds: (...args: unknown[]) => getNonClinicalImageIds(...args),
  submitDatasetOnDemand: (...args: unknown[]) => submitDatasetOnDemand(...args),
}))

const { default: NonClinicalResults } = await import('./NonClinicalResults.vue')

describe('NonClinicalResults', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    postNonClinicalQuery.mockReset()
    getNonClinicalImageIds.mockReset()
    submitDatasetOnDemand.mockReset()
  })

  // retry: false — the isError tests below assert on the first rejection, not after
  // TanStack Query's default retry/backoff has run its course.
  function mountComponent() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return mount(NonClinicalResults, {
      global: { plugins: [pinia, [VueQueryPlugin, { queryClient }]] },
    })
  }

  it('renders nothing before a search is committed', () => {
    const wrapper = mountComponent()
    expect(wrapper.find('.non-clinical-results').exists()).toBe(false)
  })

  it('names the scope in the prompt before a search, and shows no heading', () => {
    useSearchStore().setDatasetType('non_clinical')
    useSearchStore().commit()
    const wrapper = mountComponent()
    expect(wrapper.find('.no-filters-heading').text()).toBe(
      'Start by selecting filters to search non-clinical images.',
    )
    expect(wrapper.find('.scope-heading').exists()).toBe(false)
  })

  it('renders nothing when the committed tab is clinical only', async () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('clinical')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()

    expect(wrapper.find('.non-clinical-results').exists()).toBe(false)
  })

  it('renders the matching image count once the query resolves', async () => {
    postNonClinicalQuery.mockResolvedValue({
      meta: { apiVersion: 'v2.0', beaconId: 'test', returnedGranularity: 'count' },
      responseSummary: { exists: true, numTotalResults: 42 },
    })

    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('non_clinical')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()

    expect(wrapper.text()).toContain('Matching non-clinical images')
    expect(wrapper.text()).toContain('42')
  })

  it('shows the empty state, not a zero count, when there are no matches', async () => {
    postNonClinicalQuery.mockResolvedValue({
      meta: { apiVersion: 'v2.0', beaconId: 'test', returnedGranularity: 'count' },
      responseSummary: { exists: false, numTotalResults: 0 },
    })

    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('non_clinical')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()

    expect(wrapper.text()).toContain('No matching non-clinical images')
    expect(wrapper.find('.btn-apply-non-clinical').exists()).toBe(false)
  })

  it('never renders dataset identity fields, even if the mocked response carried them', async () => {
    postNonClinicalQuery.mockResolvedValue({
      meta: { apiVersion: 'v2.0', beaconId: 'test', returnedGranularity: 'count' },
      responseSummary: { exists: true, numTotalResults: 7 },
      // A backend regression could still attach these — the component must not read or
      // render them regardless of what shows up in the response payload.
      response: {
        resultSet: [
          {
            id: 'leaked-dataset-id',
            setType: 'dataset',
            exists: true,
            results: [
              {
                datasetId: 'leaked-dataset-id',
                datasetTitle: 'Leaked Title',
                datasetDescription: 'Leaked description',
                datasetUrl: 'https://example.com/leaked',
                totalImageCount: 7,
                matchingImageCount: 7,
                imageIds: ['img-1'],
              },
            ],
          },
        ],
      },
    })

    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('non_clinical')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()

    expect(wrapper.text()).not.toContain('leaked-dataset-id')
    expect(wrapper.text()).not.toContain('Leaked Title')
    expect(wrapper.text()).not.toContain('Leaked description')
    expect(wrapper.html()).not.toContain('https://example.com/leaked')
  })

  it('shows a spinner instead of the count/button while loading', () => {
    postNonClinicalQuery.mockReturnValue(new Promise(() => {})) // never resolves

    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('non_clinical')
    store.commit()

    const wrapper = mountComponent()

    expect(wrapper.find('.loading').exists()).toBe(true)
    expect(wrapper.find('.btn-apply-non-clinical').exists()).toBe(false)
  })

  it('shows an error banner instead of the count/button on error', async () => {
    postNonClinicalQuery.mockRejectedValue(new Error('network error'))

    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('non_clinical')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(wrapper.find('.btn-apply-non-clinical').exists()).toBe(false)
  })

  it('shows the apply button once the count resolves with matches', async () => {
    postNonClinicalQuery.mockResolvedValue({
      meta: { apiVersion: 'v2.0', beaconId: 'test', returnedGranularity: 'count' },
      responseSummary: { exists: true, numTotalResults: 42 },
    })

    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('non_clinical')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()

    expect(wrapper.find('.btn-apply-non-clinical').exists()).toBe(true)
  })

  it('shows loading message and disables button while DoD fetch is pending', async () => {
    postNonClinicalQuery.mockResolvedValue({
      meta: { apiVersion: 'v2.0', beaconId: 'test', returnedGranularity: 'count' },
      responseSummary: { exists: true, numTotalResults: 5 },
    })
    // Never resolves — keeps the composable in loading state
    getNonClinicalImageIds.mockReturnValue(new Promise(() => {}))

    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('non_clinical')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()

    await wrapper.find('.btn-apply-non-clinical').trigger('click')

    expect(wrapper.find('.dod-progress').exists()).toBe(true)
    expect(wrapper.text()).toContain('Processing the request to create a dataset')
    expect(wrapper.find('.btn-apply-non-clinical').attributes('disabled')).toBeDefined()
  })

  it('shows the sent message and disables the button after the request succeeds', async () => {
    postNonClinicalQuery.mockResolvedValue({
      meta: { apiVersion: 'v2.0', beaconId: 'test', returnedGranularity: 'count' },
      responseSummary: { exists: true, numTotalResults: 5 },
    })
    getNonClinicalImageIds.mockResolvedValue(['img-1'])
    submitDatasetOnDemand.mockResolvedValue(undefined)

    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('non_clinical')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()
    expect(wrapper.find('.nc-disclaimer').exists()).toBe(true)

    await wrapper.find('.btn-apply-non-clinical').trigger('click')
    await flushPromises()

    expect(wrapper.find('.dod-sent').exists()).toBe(true)
    expect(wrapper.find('.dod-sent').text()).toBe(
      'The request for the non-clinical dataset has been sent. You will receive later an email with the link to apply for the access.',
    )
    expect(wrapper.find('.dod-progress').exists()).toBe(false)
    expect(wrapper.find('.nc-disclaimer').exists()).toBe(false)
    expect(wrapper.find('.btn-apply-non-clinical').attributes('disabled')).toBeDefined()
    expect(submitDatasetOnDemand).toHaveBeenCalledOnce()
  })

  it('shows error banner with button re-enabled on DoD error; dismissing hides banner', async () => {
    postNonClinicalQuery.mockResolvedValue({
      meta: { apiVersion: 'v2.0', beaconId: 'test', returnedGranularity: 'count' },
      responseSummary: { exists: true, numTotalResults: 5 },
    })
    getNonClinicalImageIds.mockResolvedValue(['img-1'])
    submitDatasetOnDemand.mockRejectedValue({
      status: 500,
      title: 'Server error',
      detail: 'Quota exceeded',
    })

    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('non_clinical')
    store.commit()

    const wrapper = mountComponent()
    await flushPromises()

    await wrapper.find('.btn-apply-non-clinical').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    // Custom element sets disabled as string 'false' when not disabled (not undefined)
    expect(wrapper.find('.btn-apply-non-clinical').attributes('disabled')).not.toBe('')

    // Dismiss the error banner via its internal button
    await wrapper.find('.dismiss-btn').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
})
