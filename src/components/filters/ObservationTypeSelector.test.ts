import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ObservationTypeSelector from './ObservationTypeSelector.vue'
import type { BeaconFilteringTerm } from '@/types/beacon'

const FIELD: BeaconFilteringTerm = {
  id: 'observation_type',
  type: 'controlledValue',
  label: 'Observation type',
  description: 'How the finding or diagnosis is linked to the image.',
  scopes: ['clinical', 'non_clinical'],
  controlledValues: ['distinct', 'summary'],
}

let pinia: ReturnType<typeof createPinia>

function mountSelector(selected: string | null = null, hint?: string) {
  return mount(ObservationTypeSelector, {
    props: { field: FIELD, selected, hint },
    global: { plugins: [pinia] },
  })
}

const toggleInput = (wrapper: ReturnType<typeof mountSelector>) =>
  wrapper.find<HTMLInputElement>('input[role="switch"]')

describe('ObservationTypeSelector', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('shows the helper line it is given', () => {
    const wrapper = mountSelector(null, 'Applies to the Diagnosis filter.')
    expect(wrapper.find('.qualifier-hint').text()).toBe('Applies to the Diagnosis filter.')
  })

  it('shows no helper line when none is given', () => {
    expect(mountSelector().find('.qualifier-hint').exists()).toBe(false)
  })

  it('renders toggle unchecked when selected is undefined', () => {
    const wrapper = mountSelector()
    expect(toggleInput(wrapper).element.checked).toBe(false)
  })

  it('renders toggle checked when selected is distinct', () => {
    const wrapper = mountSelector('distinct')
    expect(toggleInput(wrapper).element.checked).toBe(true)
  })

  it('emits change with distinct when toggling on', async () => {
    const wrapper = mountSelector()
    const input = toggleInput(wrapper)
    input.element.checked = true
    await input.trigger('change')
    expect(wrapper.emitted('change')).toEqual([['observation_type', 'distinct']])
  })

  it('emits change with all when toggling off', async () => {
    const wrapper = mountSelector('distinct')
    const input = toggleInput(wrapper)
    input.element.checked = false
    await input.trigger('change')
    expect(wrapper.emitted('change')).toEqual([['observation_type', 'all']])
  })

  it('renders tooltip when qualifier has a description', () => {
    const wrapper = mountSelector()
    expect(wrapper.findComponent({ name: 'FieldInfoTooltip' }).exists()).toBe(true)
  })
})
