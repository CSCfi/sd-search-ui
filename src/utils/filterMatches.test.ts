import { describe, expect, it } from 'vitest'
import { filterHasNoMatchInScope } from './filterMatches'
import type { BeaconQueryFilter, FieldValue } from '@/types/beacon'

const kidney: BeaconQueryFilter = { id: 'anatomical_site', value: ['64033007'], operator: '=' }
const breast: FieldValue = { value: 'Breast structure', count: 4, concept_id: '80248007' }
const kidneyItem: FieldValue = { value: 'Kidney structure', count: 2, concept_id: '64033007' }

describe('filterHasNoMatchInScope', () => {
  it('returns true when no value of the filter is in the loaded list', () => {
    expect(filterHasNoMatchInScope(kidney, 'clinical', 'ontology', [breast])).toBe(true)
  })

  it('returns false when the concept id is in the list', () => {
    expect(filterHasNoMatchInScope(kidney, 'clinical', 'ontology', [breast, kidneyItem])).toBe(
      false,
    )
  })

  it('returns false when at least one of several values is in the list', () => {
    const multi = { ...kidney, value: ['64033007', '80248007'] }
    expect(filterHasNoMatchInScope(multi, 'clinical', 'ontology', [breast])).toBe(false)
  })

  it('matches free-text values on value when concept_id is null', () => {
    const filter: BeaconQueryFilter = { id: 'fixation_type', value: 'Formalin', operator: '=' }
    const list: FieldValue[] = [{ value: 'Formalin', count: 1, concept_id: null }]
    expect(filterHasNoMatchInScope(filter, 'non_clinical', 'ontologyOrValue', list)).toBe(false)
    expect(filterHasNoMatchInScope(filter, 'non_clinical', 'ontologyOrValue', [])).toBe(true)
  })

  it.each(['all', 'mixed', null] as const)('returns false for scope %s', (scope) => {
    expect(filterHasNoMatchInScope(kidney, scope, 'ontology', [breast])).toBe(false)
  })

  it('returns false while the list is not loaded or failed', () => {
    expect(filterHasNoMatchInScope(kidney, 'clinical', 'ontology', undefined)).toBe(false)
  })

  it.each(['text', 'controlledValue', 'iso8601Range'] as const)(
    'returns false for field type %s',
    (type) => {
      expect(filterHasNoMatchInScope(kidney, 'clinical', type, [breast])).toBe(false)
    },
  )

  it('returns false when the field type is unknown', () => {
    expect(filterHasNoMatchInScope(kidney, 'clinical', undefined, [breast])).toBe(false)
  })
})
