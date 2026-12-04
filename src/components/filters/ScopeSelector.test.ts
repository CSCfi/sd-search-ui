import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { useSearchStore, type DatasetType } from '@/stores/searchStore'
import type { BeaconFilteringScope } from '@/types/beacon'
import type { FieldsConfig } from '@/services/config'

const SCOPES: BeaconFilteringScope[] = [
  { id: 'clinical', label: 'Clinical', description: '' },
  { id: 'non_clinical', label: 'Non-clinical', description: '' },
]

const FIELD_SCOPES = new Map([
  ['sex', ['clinical', 'non_clinical']],
  ['diagnosis', ['clinical']],
  ['finding', ['non_clinical']],
])

vi.mock('@/composables/query/useFilteringScopes', () => ({
  useFilteringScopes: () => ({ data: ref(SCOPES) }),
}))

vi.mock('@/composables/ui/useFieldScopes', () => ({
  useFieldScopes: () => ({ data: ref(FIELD_SCOPES) }),
}))

const changeScope = vi.hoisted(() => vi.fn<(scope: string) => Promise<unknown>>())
const isPending = ref(false)

vi.mock('@/composables/ui/useScopeChange', () => ({
  useScopeChange: () => ({ changeScope, isPending }),
}))

const mockFieldsConfig = vi.hoisted((): FieldsConfig => ({
  hidden: [],
  hidden_description: [],
  bordered: [],
  hidden_scopes: [],
}))

vi.mock('@/services/config', () => ({ fieldsConfig: mockFieldsConfig }))

const ScopeSelector = (await import('@/components/filters/ScopeSelector.vue')).default

function mountSelector() {
  return mount(ScopeSelector, { global: { plugins: [pinia] }, attachTo: document.body })
}

let pinia: ReturnType<typeof createPinia>

const tabs = (wrapper: ReturnType<typeof mountSelector>) => wrapper.findAll('[role="tab"]')

describe('ScopeSelector — tablist', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    pinia = createPinia()
    setActivePinia(pinia)
    useSearchStore().resetScope('clinical')
    mockFieldsConfig.hidden_scopes = []
    changeScope.mockReset()
    changeScope.mockResolvedValue({ removedFilters: [], removedValues: [] })
    isPending.value = false
  })

  it('renders one tab per visible scope inside a labelled tablist', () => {
    const wrapper = mountSelector()
    expect(wrapper.find('[role="tablist"]').attributes('aria-label')).toBe('Dataset type')
    expect(tabs(wrapper).map((tab) => tab.text())).toEqual(['Clinical', 'Non-clinical'])
  })

  it('does not mark any tab disabled or busy while no change runs', () => {
    const wrapper = mountSelector()
    for (const tab of tabs(wrapper)) {
      expect(tab.attributes('aria-disabled')).toBeUndefined()
      expect(tab.attributes('aria-busy')).toBeUndefined()
    }
  })

  it('marks the selected tab and gives only that tab a tab stop', () => {
    const wrapper = mountSelector()
    const [clinical, nonClinical] = tabs(wrapper)
    expect(clinical!.attributes('aria-selected')).toBe('true')
    expect(clinical!.attributes('tabindex')).toBe('0')
    expect(nonClinical!.attributes('aria-selected')).toBe('false')
    expect(nonClinical!.attributes('tabindex')).toBe('-1')
  })

  it('points every tab at the frame it controls', () => {
    const wrapper = mountSelector()
    for (const tab of tabs(wrapper)) {
      expect(tab.attributes('aria-controls')).toBe('scope-panel')
    }
    expect(tabs(wrapper)[0]!.attributes('id')).toBe('scope-tab-clinical')
  })

  it('moves focus with the arrow keys without switching the scope', async () => {
    const wrapper = mountSelector()
    await tabs(wrapper)[0]!.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tabs(wrapper)[1]!.element)
    expect(changeScope).not.toHaveBeenCalled()
    expect(useSearchStore().datasetType).toBe('clinical')

    await tabs(wrapper)[1]!.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tabs(wrapper)[0]!.element)

    await tabs(wrapper)[0]!.trigger('keydown', { key: 'End' })
    expect(document.activeElement).toBe(tabs(wrapper)[1]!.element)
    await tabs(wrapper)[1]!.trigger('keydown', { key: 'Home' })
    expect(document.activeElement).toBe(tabs(wrapper)[0]!.element)
  })

  it('switches the scope when a tab is activated', async () => {
    const wrapper = mountSelector()
    await tabs(wrapper)[1]!.trigger('click')
    expect(changeScope).toHaveBeenCalledWith('non_clinical')
  })

  it('does nothing when the selected tab is activated again', async () => {
    const wrapper = mountSelector()
    await tabs(wrapper)[0]!.trigger('click')
    expect(changeScope).not.toHaveBeenCalled()
  })

  it('marks the clicked tab busy while the change runs, and ignores clicks meanwhile', async () => {
    let finish!: () => void
    changeScope.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    const wrapper = mountSelector()
    await tabs(wrapper)[1]!.trigger('click')
    isPending.value = true
    await wrapper.vm.$nextTick()

    expect(tabs(wrapper)[1]!.attributes('aria-busy')).toBe('true')
    expect(tabs(wrapper)[0]!.attributes('aria-busy')).toBeUndefined()
    expect(tabs(wrapper)[0]!.attributes('aria-selected')).toBe('true')
    expect(tabs(wrapper)[1]!.attributes('aria-disabled')).toBe('true')

    await tabs(wrapper)[0]!.trigger('click')
    expect(changeScope).toHaveBeenCalledTimes(1)

    isPending.value = false
    finish()
    await flushPromises()
    expect(tabs(wrapper)[1]!.attributes('aria-busy')).toBeUndefined()
  })

  it('stays on the previous scope without an unhandled rejection when the change fails', async () => {
    changeScope.mockRejectedValue(new Error('lookup failed'))
    const wrapper = mountSelector()
    await tabs(wrapper)[1]!.trigger('click')
    await flushPromises()
    expect(useSearchStore().datasetType).toBe('clinical')
    expect(tabs(wrapper)[1]!.attributes('aria-busy')).toBeUndefined()
  })

  it('renders no tabs when only one scope is visible', () => {
    mockFieldsConfig.hidden_scopes = ['non_clinical']
    const wrapper = mountSelector()
    expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
  })
})

describe('ScopeSelector — default scope', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    pinia = createPinia()
    setActivePinia(pinia)
    mockFieldsConfig.hidden_scopes = []
  })

  it('selects Clinical for the initial value', () => {
    mountSelector()
    const store = useSearchStore()
    expect(store.datasetType).toBe('clinical')
    expect(store.committedDatasetType).toBe('clinical')
  })

  it('replaces a ?tab= value that matches no scope', () => {
    useSearchStore().resetScope('bogus' as DatasetType)
    mountSelector()
    expect(useSearchStore().datasetType).toBe('clinical')
  })

  it('keeps a valid scope', () => {
    useSearchStore().resetScope('non_clinical')
    mountSelector()
    expect(useSearchStore().datasetType).toBe('non_clinical')
  })

  it('selects the first visible scope when Clinical is hidden', () => {
    mockFieldsConfig.hidden_scopes = ['clinical']
    mountSelector()
    expect(useSearchStore().datasetType).toBe('non_clinical')
  })

  it('opens in the scope of a scope-only filter restored from an old link without tab', () => {
    const store = useSearchStore()
    store.initFromUrl([{ id: 'finding', value: ['1'], operator: '=' }])
    mountSelector()
    expect(store.datasetType).toBe('non_clinical')
    expect(store.committedDatasetType).toBe('non_clinical')
  })

  it('opens in Clinical for an old link with only shared filters', () => {
    const store = useSearchStore()
    store.initFromUrl([{ id: 'sex', value: 'Female', operator: '=' }])
    mountSelector()
    expect(store.datasetType).toBe('clinical')
  })

  it('does not use a scope-only filter when its scope is hidden', () => {
    mockFieldsConfig.hidden_scopes = ['non_clinical']
    const store = useSearchStore()
    store.initFromUrl([{ id: 'finding', value: ['1'], operator: '=' }])
    mountSelector()
    expect(store.datasetType).toBe('clinical')
  })
})
