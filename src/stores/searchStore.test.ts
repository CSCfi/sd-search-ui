import { setActivePinia, createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { router } from '@service-router'
import { fieldsConfig } from '@/services/config'
import { useSearchStore } from './searchStore'

describe('searchStore — setFilter', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('adds a new filter', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    expect(store.draftFilters).toEqual([{ id: 'sex', value: 'Female', operator: '=' }])
  })

  it('replaces existing filter for the same field', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setFilter('sex', 'Male')
    expect(store.draftFilters).toHaveLength(1)
    expect(store.draftFilters[0]?.value).toBe('Male')
  })

  it('removes filter when value is empty string', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setFilter('sex', '')
    expect(store.draftFilters).toEqual([])
  })

  it('removes filter when value is empty array', () => {
    const store = useSearchStore()
    store.setFilter('anatomical_site', ['80248007'])
    store.setFilter('anatomical_site', [])
    expect(store.draftFilters).toEqual([])
  })

  it('supports string value', () => {
    const store = useSearchStore()
    store.setFilter('dataset_description', 'lung carcinoma')
    expect(store.draftFilters[0]?.value).toBe('lung carcinoma')
  })

  it('supports string array value — OR logic', () => {
    const store = useSearchStore()
    store.setFilter('anatomical_site', ['80248007', '64033007'])
    expect(store.draftFilters[0]?.value).toEqual(['80248007', '64033007'])
  })

  it('multiple different fields — AND logic', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setFilter('anatomical_site', ['80248007'])
    expect(store.draftFilters).toHaveLength(2)
    expect(store.draftFilters.map((f) => f.id)).toEqual(['sex', 'anatomical_site'])
  })

  it('sets includeDescendantTerms when passed as true', () => {
    const store = useSearchStore()
    store.setFilter('anatomical_site', ['80248007'], undefined, true)
    expect(store.draftFilters[0]).toMatchObject({ includeDescendantTerms: true })
  })

  it('omits includeDescendantTerms when not passed', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    expect(store.draftFilters[0]).not.toHaveProperty('includeDescendantTerms')
  })
})

describe('searchStore — commit', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('copies draftFilters to committedFilters', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setFilter('anatomical_site', ['80248007'])
    store.commit()
    expect(store.committedFilters).toEqual(store.draftFilters)
  })

  it('committedFilters is independent copy — mutating draft does not affect committed', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.commit()
    store.setFilter('sex', 'Male')
    expect(store.committedFilters[0]?.value).toBe('Female')
    expect(store.draftFilters[0]?.value).toBe('Male')
  })

  it('hasCommittedFilters is false before commit', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    expect(store.hasCommittedFilters).toBe(false)
  })

  it('hasCommittedFilters is true after commit', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.commit()
    expect(store.hasCommittedFilters).toBe(true)
  })
})

describe('searchStore — datasetType scope', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('defaults both draft and committed scope to all', () => {
    const store = useSearchStore()
    expect(store.datasetType).toBe('all')
    expect(store.committedDatasetType).toBe('all')
  })

  it('changing the tab alone does not change the committed scope', () => {
    const store = useSearchStore()
    store.setDatasetType('clinical')
    expect(store.datasetType).toBe('clinical')
    expect(store.committedDatasetType).toBe('all')
  })

  it('commit copies datasetType to committedDatasetType', () => {
    const store = useSearchStore()
    store.setDatasetType('non_clinical')
    store.commit()
    expect(store.committedDatasetType).toBe('non_clinical')
  })

  it('initFromUrl sets both scopes when a scope is given', () => {
    const store = useSearchStore()
    store.initFromUrl([{ id: 'sex', value: 'Female', operator: '=' }], 'clinical')
    expect(store.datasetType).toBe('clinical')
    expect(store.committedDatasetType).toBe('clinical')
  })

  it('initFromUrl leaves the scope untouched when none is given', () => {
    const store = useSearchStore()
    store.setDatasetType('clinical')
    store.initFromUrl([{ id: 'sex', value: 'Female', operator: '=' }])
    expect(store.datasetType).toBe('clinical')
    expect(store.committedDatasetType).toBe('all')
  })
})

describe('searchStore — removeFilters', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('drops the given ids from draftFilters', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setFilter('finding', ['12710003'])
    store.removeFilters(['finding'])
    expect(store.draftFilters.map((f) => f.id)).toEqual(['sex'])
  })

  it('leaves committedFilters untouched', () => {
    const store = useSearchStore()
    store.setFilter('finding', ['12710003'])
    store.commit()
    store.removeFilters(['finding'])
    expect(store.draftFilters).toEqual([])
    expect(store.committedFilters.map((f) => f.id)).toEqual(['finding'])
  })

  it('ignores ids that are not set', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.removeFilters(['diagnosis'])
    expect(store.draftFilters.map((f) => f.id)).toEqual(['sex'])
  })
})

describe('searchStore — clearFilters', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('resets draftFilters to empty array', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.clearFilters()
    expect(store.draftFilters).toEqual([])
  })

  it('resets committedFilters to empty array', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.commit()
    store.clearFilters()
    expect(store.committedFilters).toEqual([])
  })

  it('hasCommittedFilters is false after clearFilters', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.commit()
    store.clearFilters()
    expect(store.hasCommittedFilters).toBe(false)
  })

  it('keeps the selected scope and sets the committed scope to it', () => {
    const store = useSearchStore()
    store.setDatasetType('non_clinical')
    store.commit()
    store.setDatasetType('clinical')
    store.clearFilters()
    expect(store.datasetType).toBe('clinical')
    expect(store.committedDatasetType).toBe('clinical')
  })

  it('keeps only tab in the URL', () => {
    const replace = vi.spyOn(router, 'replace').mockResolvedValue(undefined)
    const store = useSearchStore()
    store.setDatasetType('clinical')
    store.setFilter('sex', 'Female')
    store.clearFilters()
    expect(replace).toHaveBeenCalledWith({ query: { tab: 'clinical' } })
    vi.restoreAllMocks()
  })
})

describe('searchStore — resetScope', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('sets draft and committed scope to the given scope and leaves filters alone', () => {
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.commit()
    store.resetScope('clinical')
    expect(store.datasetType).toBe('clinical')
    expect(store.committedDatasetType).toBe('clinical')
    expect(store.draftFilters).toHaveLength(1)
    expect(store.committedFilters).toHaveLength(1)
  })

  it('defaults to all', () => {
    const store = useSearchStore()
    store.resetScope('clinical')
    store.resetScope()
    expect(store.datasetType).toBe('all')
  })
})

describe('searchStore — selectScope', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.spyOn(router, 'replace').mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function committedClinicalSearch() {
    const store = useSearchStore()
    store.resetScope('clinical')
    store.setFilter('diagnosis', ['1'])
    store.setFilter('sex', ['Female'])
    store.commit()
    return store
  }

  it('sets the scope and removes every draft filter, shared fields included', () => {
    const store = committedClinicalSearch()
    store.selectScope('non_clinical')
    expect(store.datasetType).toBe('non_clinical')
    expect(store.draftFilters).toEqual([])
  })

  it('clears committed filters and sets the committed scope together', () => {
    const store = committedClinicalSearch()
    store.selectScope('non_clinical')
    expect(store.committedFilters).toEqual([])
    expect(store.hasCommittedFilters).toBe(false)
    expect(store.committedDatasetType).toBe('non_clinical')
  })

  it('resets both the draft and the committed complementary toggle', () => {
    const original = fieldsConfig.complementary
    fieldsConfig.complementary = true
    const store = committedClinicalSearch()
    store.setIncludeComplementary(true)
    store.commit()
    store.selectScope('non_clinical')
    expect(store.committedIncludeComplementary).toBe(false)
    expect(store.includeComplementary).toBe(false)
    fieldsConfig.complementary = original
  })

  it('rewrites the URL to only the tab', () => {
    const store = committedClinicalSearch()
    store.selectScope('non_clinical')
    expect(router.replace).toHaveBeenLastCalledWith({ query: { tab: 'non_clinical' } })
  })
})

describe('searchStore — includeComplementary toggle', () => {
  const original = fieldsConfig.complementary

  beforeEach(() => {
    setActivePinia(createPinia())
    fieldsConfig.complementary = true
  })

  afterEach(() => {
    fieldsConfig.complementary = original
  })

  it('defaults both draft and committed toggle to false', () => {
    const store = useSearchStore()
    expect(store.includeComplementary).toBe(false)
    expect(store.committedIncludeComplementary).toBe(false)
  })

  it('setting the draft toggle alone does not change the committed value', () => {
    const store = useSearchStore()
    store.setIncludeComplementary(true)
    expect(store.includeComplementary).toBe(true)
    expect(store.committedIncludeComplementary).toBe(false)
  })

  it('commit copies the draft toggle to the committed toggle', () => {
    const store = useSearchStore()
    store.setIncludeComplementary(true)
    store.commit()
    expect(store.committedIncludeComplementary).toBe(true)
  })

  it('clearFilters resets both toggle values to false', () => {
    const store = useSearchStore()
    store.setIncludeComplementary(true)
    store.commit()
    store.clearFilters()
    expect(store.includeComplementary).toBe(false)
    expect(store.committedIncludeComplementary).toBe(false)
  })

  it('initFromUrl sets both toggle values when complementary is true', () => {
    const store = useSearchStore()
    store.initFromUrl([{ id: 'sex', value: 'Female', operator: '=' }], undefined, true)
    expect(store.includeComplementary).toBe(true)
    expect(store.committedIncludeComplementary).toBe(true)
  })

  it('initFromUrl leaves the toggle untouched when complementary is not given', () => {
    const store = useSearchStore()
    store.initFromUrl([{ id: 'sex', value: 'Female', operator: '=' }])
    expect(store.includeComplementary).toBe(false)
    expect(store.committedIncludeComplementary).toBe(false)
  })
})

describe('searchStore — complementary disabled by service config', () => {
  const original = fieldsConfig.complementary

  beforeEach(() => {
    setActivePinia(createPinia())
    fieldsConfig.complementary = false
  })

  afterEach(() => {
    fieldsConfig.complementary = original
    vi.restoreAllMocks()
  })

  it('setIncludeComplementary(true) is a no-op', () => {
    const store = useSearchStore()
    store.setIncludeComplementary(true)
    expect(store.includeComplementary).toBe(false)
  })

  it('initFromUrl ignores complementary=true', () => {
    const store = useSearchStore()
    store.initFromUrl([{ id: 'sex', value: 'Female', operator: '=' }], undefined, true)
    expect(store.includeComplementary).toBe(false)
    expect(store.committedIncludeComplementary).toBe(false)
    expect(store.committedFilters).toHaveLength(1)
  })

  it('commit never enables the committed flag or writes complementary to the URL', () => {
    const replace = vi.spyOn(router, 'replace').mockResolvedValue(undefined)
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setIncludeComplementary(true)
    store.commit()
    expect(store.committedIncludeComplementary).toBe(false)
    expect(replace).toHaveBeenCalledWith({ query: { sex: 'Female' } })
  })

  it('treats an omitted config key as disabled', () => {
    fieldsConfig.complementary = undefined
    const store = useSearchStore()
    store.setIncludeComplementary(true)
    expect(store.includeComplementary).toBe(false)
  })
})

describe('searchStore — tab URL param', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('writes tab to the URL for a selected scope', () => {
    const replace = vi.spyOn(router, 'replace').mockResolvedValue(undefined)
    const store = useSearchStore()
    store.setFilter('sex', 'Female')
    store.setDatasetType('clinical')
    store.commit()
    expect(replace).toHaveBeenCalledWith({ query: { sex: 'Female', tab: 'clinical' } })
  })
})
