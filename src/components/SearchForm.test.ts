import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, ref } from 'vue'
import { useSearchStore } from '@/stores/searchStore'
import type { BeaconFilteringScope, BeaconFilteringTerm } from '@/types/beacon'
import type { ResolvedGroup } from '@/types/config'
import type { FieldsConfig } from '@/services/config'

const TERMS: BeaconFilteringTerm[] = [
  {
    id: 'dataset_description',
    type: 'text',
    label: 'Dataset description',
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
    id: 'staining_target',
    type: 'keyword',
    label: 'Staining target',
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
  {
    id: 'animal_species',
    type: 'ontology',
    label: 'Biological species',
    description: '',
    scopes: ['non_clinical'],
  },
  {
    id: 'finding',
    type: 'ontology',
    label: 'Finding',
    description: '',
    scopes: ['non_clinical'],
  },
]

const termById = (id: string) => TERMS.find((t) => t.id === id)!

// Resolved groups matching the real groups.yaml structure: scope-only fields sit inside the
// groups that the design shows, and the description group has no heading.
const RESOLVED_GROUPS: ResolvedGroup[] = [
  { id: 'description', label: '', fields: [termById('dataset_description')] },
  {
    id: 'subject',
    label: 'Biological being',
    fields: [termById('anatomical_site'), termById('animal_species')],
  },
  { id: 'staining', label: 'Staining', fields: [termById('staining_target')] },
  { id: 'observation', label: 'Observation', fields: [termById('diagnosis')] },
  { id: 'finding_details', label: 'Finding details', fields: [termById('finding')] },
]

const SCOPES: BeaconFilteringScope[] = [
  { id: 'clinical', label: 'Clinical', description: '' },
  { id: 'non_clinical', label: 'Non-clinical', description: '' },
]

vi.mock('@/composables/query/useFilteringTerms', () => ({
  useFilteringTerms: () => ({
    data: ref(TERMS),
    isLoading: ref(false),
    isError: ref(false),
  }),
}))

vi.mock('@/composables/query/useResolvedGroups', () => ({
  useResolvedGroups: () => ({
    groups: computed(() => RESOLVED_GROUPS),
  }),
}))

vi.mock('@/composables/query/useFilteringScopes', () => ({
  useFilteringScopes: () => ({
    data: ref(SCOPES),
    isLoading: ref(false),
    isError: ref(false),
  }),
}))

const mockFieldsConfig = vi.hoisted((): FieldsConfig => ({
  hidden: [],
  hidden_description: [],
  bordered: ['staining'],
  hidden_scopes: [],
  complementary: true,
}))

vi.mock('@/services/config', () => ({
  fieldsConfig: mockFieldsConfig,
}))

const DynamicFieldStub = defineComponent({
  props: { field: { type: Object, required: true } },
  template: '<div class="field-stub" :data-field="field.id" />',
})

const SearchForm = (await import('@/components/SearchForm.vue')).default

// Use one Pinia instance so the test and mounted component share the same store.
let pinia: ReturnType<typeof createPinia>

function mountForm() {
  return mount(SearchForm, {
    global: {
      plugins: [pinia],
      directives: { control: {} },
      stubs: { DynamicField: DynamicFieldStub },
    },
  })
}

type Wrapper = ReturnType<typeof mountForm>

const sharedFieldIds = (wrapper: Wrapper) =>
  wrapper.findAll('.field-stub').map((el) => el.attributes('data-field'))

const groupLabels = (wrapper: Wrapper) =>
  wrapper.findAll('.group-label').map((el) => el.text().trim())

// Throws rather than returning undefined: a negative class assertion against a missing group
// would pass vacuously and hide a group that stopped rendering.
const groupByLabel = (wrapper: Wrapper, label: string) => {
  const group = wrapper
    .findAll('.group')
    .find(
      (el) => el.find('.group-label').exists() && el.find('.group-label').text().trim() === label,
    )
  if (!group) throw new Error(`no group rendered with label "${label}"`)
  return group
}

describe('SearchForm — fields of the selected scope', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    useSearchStore().resetScope('clinical')
  })

  it('shows shared and clinical-only fields for Clinical, and no non-clinical-only field', () => {
    const wrapper = mountForm()
    expect(sharedFieldIds(wrapper)).toEqual([
      'dataset_description',
      'anatomical_site',
      'staining_target',
      'diagnosis',
    ])
  })

  it('shows shared and non-clinical-only fields for Non-clinical, and no clinical-only field', async () => {
    const wrapper = mountForm()
    useSearchStore().resetScope('non_clinical')
    await wrapper.vm.$nextTick()
    expect(sharedFieldIds(wrapper)).toEqual([
      'dataset_description',
      'anatomical_site',
      'animal_species',
      'staining_target',
      'finding',
    ])
  })

  it('renders each field once', async () => {
    const wrapper = mountForm()
    for (const scope of ['clinical', 'non_clinical'] as const) {
      useSearchStore().resetScope(scope)
      await wrapper.vm.$nextTick()
      const ids = sharedFieldIds(wrapper)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('puts a scope-only field inside the group of its topic', () => {
    const wrapper = mountForm()
    const observation = groupByLabel(wrapper, 'Observation')
    expect(observation.find('[data-field="diagnosis"]').exists()).toBe(true)
  })

  it('renders a group with an empty label without a heading', () => {
    const wrapper = mountForm()
    expect(groupLabels(wrapper)).toEqual(['Biological being', 'Staining', 'Observation'])
    expect(wrapper.findAll('.group')).toHaveLength(4)
    expect(wrapper.findAll('.group')[0]!.find('h3').exists()).toBe(false)
  })

  it('does not render a group that has no field in the selected scope', async () => {
    const wrapper = mountForm()
    expect(groupLabels(wrapper)).not.toContain('Finding details')

    useSearchStore().resetScope('non_clinical')
    await wrapper.vm.$nextTick()
    expect(groupLabels(wrapper)).toContain('Finding details')
    expect(groupLabels(wrapper)).not.toContain('Observation')
  })

  it('borders a group listed in fieldsConfig.bordered', () => {
    const wrapper = mountForm()
    expect(groupByLabel(wrapper, 'Staining').classes()).toContain('group--border')
  })

  it('does not border a group not listed in fieldsConfig.bordered', () => {
    const wrapper = mountForm()
    expect(groupByLabel(wrapper, 'Observation').classes()).not.toContain('group--border')
  })
})

describe('SearchForm — Search button', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it.each(['clinical', 'non_clinical'] as const)('is labelled Search for %s', async (scope) => {
    useSearchStore().resetScope(scope)
    const wrapper = mountForm()
    expect(wrapper.find('.btn-search').text()).toBe('Search')
  })

  it('commits the search when clicked', async () => {
    const store = useSearchStore()
    store.resetScope('clinical')
    store.setFilter('sex', 'Female')
    const wrapper = mountForm()
    await wrapper.find('.btn-search').trigger('click')
    expect(store.committedFilters).toHaveLength(1)
  })
})

describe('SearchForm — scope frame', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    useSearchStore().resetScope('clinical')
  })

  it('is the tabpanel of the selected tab and shows its heading and description', () => {
    const wrapper = mountForm()
    const frame = wrapper.find('#scope-panel')
    expect(frame.attributes('role')).toBe('tabpanel')
    expect(frame.attributes('aria-labelledby')).toBe('scope-tab-clinical')
    expect(frame.attributes('data-scope')).toBe('clinical')
    expect(frame.find('.frame-heading').text()).toBe('Clinical search')
    expect(frame.find('.frame-description').text()).toBe('Search clinical images only.')
  })

  it('follows the selected scope', async () => {
    const wrapper = mountForm()
    useSearchStore().resetScope('non_clinical')
    await wrapper.vm.$nextTick()
    const frame = wrapper.find('#scope-panel')
    expect(frame.attributes('aria-labelledby')).toBe('scope-tab-non_clinical')
    expect(frame.find('.frame-heading').text()).toBe('Non-clinical search')
  })

  it('is a neutral frame without tabpanel role or heading when one scope is visible', () => {
    mockFieldsConfig.hidden_scopes = ['non_clinical']
    const wrapper = mountForm()
    const frame = wrapper.find('#scope-panel')
    expect(frame.attributes('role')).toBeUndefined()
    expect(frame.attributes('aria-labelledby')).toBeUndefined()
    expect(frame.attributes('data-scope')).toBeUndefined()
    expect(frame.find('.frame-heading').exists()).toBe(false)
    mockFieldsConfig.hidden_scopes = []
  })

  it('renders the scope-selector slot between the hint and the frame', () => {
    const wrapper = mount(SearchForm, {
      global: {
        plugins: [pinia],
        directives: { control: {} },
        stubs: { DynamicField: DynamicFieldStub },
      },
      slots: { 'scope-selector': '<div class="selector-slot" />' },
    })
    const html = wrapper.html()
    expect(html.indexOf('filter-hint')).toBeLessThan(html.indexOf('selector-slot'))
    expect(html.indexOf('selector-slot')).toBeLessThan(html.indexOf('scope-panel'))
  })
})

describe('SearchForm — copy filter URL', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('includes filters in the copied URL', async () => {
    const store = useSearchStore()
    store.setFilter('diagnosis', ['64033007'])

    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    const wrapper = mountForm()
    await wrapper.find('.btn-copy').trigger('click')
    await flushPromises()

    const url = new URL(writeText.mock.calls[0]?.[0] as string)
    expect(url.searchParams.get('diagnosis')).toBe('64033007')
  })

  it('includes observation_type filter when selected', async () => {
    const store = useSearchStore()
    store.setFilter('diagnosis', ['64033007'])
    store.setFilter('observation_type', 'distinct')

    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    const wrapper = mountForm()
    await wrapper.find('.btn-copy').trigger('click')
    await flushPromises()

    const url = new URL(writeText.mock.calls[0]?.[0] as string)
    expect(url.searchParams.get('diagnosis')).toBe('64033007')
    expect(url.searchParams.get('observation_type')).toBe('distinct')
  })

  it('includes complementary=true when the toggle is on', async () => {
    mockFieldsConfig.complementary = true
    const store = useSearchStore()
    store.setFilter('diagnosis', ['64033007'])
    store.setIncludeComplementary(true)

    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    const wrapper = mountForm()
    await wrapper.find('.btn-copy').trigger('click')
    await flushPromises()

    const url = new URL(writeText.mock.calls[0]?.[0] as string)
    expect(url.searchParams.get('complementary')).toBe('true')
  })

  it('omits complementary when the toggle is off', async () => {
    const store = useSearchStore()
    store.setFilter('diagnosis', ['64033007'])

    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    const wrapper = mountForm()
    await wrapper.find('.btn-copy').trigger('click')
    await flushPromises()

    const url = new URL(writeText.mock.calls[0]?.[0] as string)
    expect(url.searchParams.has('complementary')).toBe(false)
  })
})

describe('SearchForm — include complementary data toggle', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    mockFieldsConfig.complementary = true
  })

  it('defaults to unchecked (off)', () => {
    const wrapper = mountForm()
    const input = wrapper.find('#include-complementary-toggle')
    expect((input.element as HTMLInputElement).checked).toBe(false)
  })

  it('toggling updates the draft store value without affecting committed value', async () => {
    const store = useSearchStore()
    const wrapper = mountForm()

    await wrapper.find('#include-complementary-toggle').setValue(true)

    expect(store.includeComplementary).toBe(true)
    expect(store.committedIncludeComplementary).toBe(false)
  })

  it('is rendered regardless of the selected scope tab', () => {
    const store = useSearchStore()
    store.setDatasetType('non_clinical')
    const wrapper = mountForm()
    expect(wrapper.find('#include-complementary-toggle').exists()).toBe(true)
  })

  it('is not rendered when the service disables complementary', () => {
    mockFieldsConfig.complementary = false
    const wrapper = mountForm()
    expect(wrapper.find('.complementary-card').exists()).toBe(false)
    expect(wrapper.find('#include-complementary-toggle').exists()).toBe(false)
  })

  it('is not rendered when the service config omits complementary', () => {
    mockFieldsConfig.complementary = undefined
    const wrapper = mountForm()
    expect(wrapper.find('#include-complementary-toggle').exists()).toBe(false)
  })
})
