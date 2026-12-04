import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { QueryClient, useMutation, VueQueryPlugin } from '@tanstack/vue-query'
import { defineComponent, h, ref } from 'vue'
import { useSearchStore, type DatasetType, type ScopeChange } from '@/stores/searchStore'
import type { BeaconFilteringScope, BeaconFilteringTerm } from '@/types/beacon'

const SCOPES: BeaconFilteringScope[] = [
  { id: 'clinical', label: 'Clinical', description: '' },
  { id: 'non_clinical', label: 'Non-clinical', description: '' },
]

const TERMS = [
  { id: 'diagnosis', label: 'Diagnosis' },
  { id: 'anatomical_site', label: 'Anatomical site' },
] as BeaconFilteringTerm[]

vi.mock('@/composables/query/useFilteringScopes', () => ({
  useFilteringScopes: () => ({ data: ref(SCOPES) }),
}))
vi.mock('@/composables/query/useFilteringTerms', () => ({
  useFilteringTerms: () => ({ data: ref(TERMS) }),
}))

const ScopeStatus = (await import('@/components/filters/ScopeStatus.vue')).default

let pinia: ReturnType<typeof createPinia>
let runChange: (scope: DatasetType) => Promise<ScopeChange>
let finishChange: (change: ScopeChange | Error) => void

// Stands in for ScopeSelector: it owns the mutation, and ScopeStatus reads it from the cache.
const Host = defineComponent({
  setup() {
    const mutation = useMutation({
      mutationKey: ['scopeChange'],
      mutationFn: (_scope: DatasetType) =>
        new Promise<ScopeChange>((resolve, reject) => {
          finishChange = (result) => (result instanceof Error ? reject(result) : resolve(result))
        }),
    })
    runChange = mutation.mutateAsync
    return () =>
      h('div', [
        h('button', { id: 'scope-tab-clinical' }),
        h('button', { id: 'scope-tab-non_clinical' }),
        h(ScopeStatus),
      ])
  },
})

function mountHost() {
  return mount(Host, {
    global: { plugins: [pinia, [VueQueryPlugin, { queryClient: new QueryClient() }]] },
    attachTo: document.body,
  })
}

const SHORT_CHANGE: ScopeChange = {
  removedFilters: ['diagnosis'],
  removedValues: [{ fieldId: 'anatomical_site', labels: ['Lung structure', 'Kidney'] }],
}

const LONG_CHANGE: ScopeChange = {
  removedFilters: ['diagnosis'],
  removedValues: [
    {
      fieldId: 'anatomical_site',
      labels: [
        'Lung structure',
        'Kidney structure',
        'Liver structure',
        'Heart structure',
        'Spleen structure',
        'Pancreas structure',
      ],
    },
  ],
}

async function changeScopeTo(scope: DatasetType, change: ScopeChange | Error) {
  const store = useSearchStore()
  const done = runChange(scope).catch(() => undefined)
  await flushPromises()
  finishChange(change)
  await done
  if (!(change instanceof Error)) store.resetScope(scope)
  await flushPromises()
}

describe('ScopeStatus', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    pinia = createPinia()
    setActivePinia(pinia)
    useSearchStore().resetScope('clinical')
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows nothing before any scope change', () => {
    const wrapper = mountHost()
    expect(wrapper.find('.status-box').exists()).toBe(false)
  })

  it('shows the pending message only after 200 ms', async () => {
    const wrapper = mountHost()
    void runChange('non_clinical')
    await vi.advanceTimersByTimeAsync(150)
    expect(wrapper.find('.status-box').exists()).toBe(false)

    await vi.advanceTimersByTimeAsync(100)
    expect(wrapper.find('.status-box').text()).toBe(
      'Checking your selections for non-clinical images...',
    )
    expect(wrapper.find('[role="status"] .status-box').exists()).toBe(true)

    finishChange({ removedFilters: [], removedValues: [] })
    await flushPromises()
  })

  it('never shows the pending message for a quick change', async () => {
    const wrapper = mountHost()
    const done = runChange('non_clinical')
    await vi.advanceTimersByTimeAsync(50)
    finishChange({ removedFilters: [], removedValues: [] })
    await done
    useSearchStore().resetScope('non_clinical')
    await vi.advanceTimersByTimeAsync(500)
    expect(wrapper.find('.status-box').exists()).toBe(false)
  })

  it('shows the removal notice with every removed filter and value', async () => {
    const wrapper = mountHost()
    await changeScopeTo('non_clinical', SHORT_CHANGE)
    expect(wrapper.find('.status-box').text()).toContain(
      'Removed because they are not available for non-clinical images: Diagnosis; Anatomical site: Lung structure, Kidney.',
    )
    expect(wrapper.find('.link-button').exists()).toBe(false)
  })

  it('shows no notice when nothing was removed', async () => {
    const wrapper = mountHost()
    await changeScopeTo('non_clinical', { removedFilters: [], removedValues: [] })
    expect(wrapper.find('.status-box').exists()).toBe(false)
  })

  it('announces the description of the new scope after a change with the tabs', async () => {
    const wrapper = mountHost()
    await changeScopeTo('non_clinical', { removedFilters: [], removedValues: [] })
    expect(wrapper.find('[role="status"] .sr-only').text()).toBe('Search non-clinical images only.')
  })

  it('collapses a long list and expands it with Show details', async () => {
    const wrapper = mountHost()
    await changeScopeTo('non_clinical', LONG_CHANGE)
    expect(wrapper.find('.status-text').text()).toContain(
      'Removed 7 selections that are not available for non-clinical images: Diagnosis; Anatomical site (6 values).',
    )

    await wrapper.find('.link-button').trigger('click')
    expect(wrapper.find('.status-text').text()).toContain(
      'Anatomical site: Lung structure, Kidney structure, Liver structure, Heart structure, Spleen structure, Pancreas structure',
    )
    expect(wrapper.find('.link-button').attributes('aria-expanded')).toBe('true')
  })

  it('dismisses the notice and moves focus to the selected tab', async () => {
    const wrapper = mountHost()
    await changeScopeTo('non_clinical', SHORT_CHANGE)
    const dismiss = wrapper.find('.dismiss-button')
    expect(dismiss.attributes('aria-label')).toBe('Dismiss notice')

    await dismiss.trigger('click')
    expect(wrapper.find('.status-box').exists()).toBe(false)
    expect(document.activeElement?.id).toBe('scope-tab-non_clinical')
  })

  it('shows a new notice after an earlier one was dismissed', async () => {
    const wrapper = mountHost()
    await changeScopeTo('non_clinical', SHORT_CHANGE)
    await wrapper.find('.dismiss-button').trigger('click')

    vi.setSystemTime(Date.now() + 1000)
    await changeScopeTo('clinical', SHORT_CHANGE)
    expect(wrapper.find('.status-box').exists()).toBe(true)
  })

  it('replaces the notice with the pending message when the next change starts', async () => {
    const wrapper = mountHost()
    await changeScopeTo('non_clinical', SHORT_CHANGE)
    void runChange('clinical')
    await vi.advanceTimersByTimeAsync(250)
    expect(wrapper.find('.status-box').text()).toContain('Checking your selections for clinical')
    expect(wrapper.text()).not.toContain('Removed because')
    finishChange({ removedFilters: [], removedValues: [] })
    await flushPromises()
  })

  it('shows a failure as an alert and keeps the previous scope', async () => {
    const wrapper = mountHost()
    await changeScopeTo('non_clinical', new Error('lookup failed'))
    const alert = wrapper.find('[role="alert"]')
    expect(alert.text()).toBe('Could not check your selections for non-clinical images. Try again.')
    expect(useSearchStore().datasetType).toBe('clinical')
  })

  it('hides a notice once something else has switched the scope', async () => {
    const wrapper = mountHost()
    await changeScopeTo('non_clinical', SHORT_CHANGE)
    expect(wrapper.find('.status-box').exists()).toBe(true)

    // The AI input switches the scope without a scope-change mutation.
    useSearchStore().resetScope('clinical')
    await flushPromises()
    expect(wrapper.find('.status-box').exists()).toBe(false)
    expect(wrapper.find('[role="status"] .sr-only').text()).toBe('')
  })
})
