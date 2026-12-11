import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { router } from '@service-router'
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
    vi.spyOn(router, 'replace').mockResolvedValue(undefined)
  })

  it('renders one tab per visible scope inside a labelled tablist', () => {
    const wrapper = mountSelector()
    expect(wrapper.find('[role="tablist"]').attributes('aria-label')).toBe('Dataset type')
    expect(tabs(wrapper).map((tab) => tab.text())).toEqual(['Clinical', 'Non-clinical'])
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
    expect(useSearchStore().datasetType).toBe('clinical')

    await tabs(wrapper)[1]!.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(tabs(wrapper)[0]!.element)

    await tabs(wrapper)[0]!.trigger('keydown', { key: 'End' })
    expect(document.activeElement).toBe(tabs(wrapper)[1]!.element)
    await tabs(wrapper)[1]!.trigger('keydown', { key: 'Home' })
    expect(document.activeElement).toBe(tabs(wrapper)[0]!.element)
  })

  it('switches the scope and restores the earlier filters when the user returns', async () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setFilter('diagnosis', ['1'])
    store.commit()
    const wrapper = mountSelector()
    await tabs(wrapper)[1]!.trigger('click')
    expect(store.datasetType).toBe('non_clinical')
    expect(store.draftFilters).toEqual([])
    expect(store.committedFilters).toEqual([])
    await tabs(wrapper)[0]!.trigger('click')
    expect(store.draftFilters.map((f) => f.id)).toEqual(['sex', 'diagnosis'])
    expect(store.committedFilters.map((f) => f.id)).toEqual(['sex', 'diagnosis'])
  })

  it('keeps the filters when the selected tab is activated again', async () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    const wrapper = mountSelector()
    await tabs(wrapper)[0]!.trigger('click')
    expect(store.draftFilters).toHaveLength(1)
  })

  it('announces the scope description after a tab click', async () => {
    const wrapper = mountSelector()
    expect(wrapper.find('[role="status"]').text()).toBe('')
    await tabs(wrapper)[1]!.trigger('click')
    expect(wrapper.find('[role="status"]').text()).toBe('Search non-clinical images only.')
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
