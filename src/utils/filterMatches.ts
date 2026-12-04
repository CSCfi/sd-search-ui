import type { BeaconFilteringTermType, BeaconQueryFilter, FieldValue } from '@/types/beacon'
import type { DatasetType } from '@/stores/searchStore'

const VALUE_LIST_TYPES: BeaconFilteringTermType[] = ['ontology', 'ontologyOrValue', 'keyword']

export function usesValueList(type: BeaconFilteringTermType | undefined): boolean {
  return type !== undefined && VALUE_LIST_TYPES.includes(type)
}

/**
 * True only when the committed scope is clinical or non-clinical, the field has a value list,
 * that list has loaded, and none of the filter's values is in it. The backend filters shared
 * fields by value in every scope, so such a filter cannot match any image in the scope.
 *
 * A list that is still loading or failed (`undefined`) returns false: the banner must never
 * claim "no match" without evidence.
 */
export function filterHasNoMatchInScope(
  filter: BeaconQueryFilter,
  committedScope: DatasetType | 'mixed' | null,
  fieldType: BeaconFilteringTermType | undefined,
  valueList: FieldValue[] | undefined,
): boolean {
  if (committedScope !== 'clinical' && committedScope !== 'non_clinical') return false
  if (!usesValueList(fieldType) || valueList === undefined) return false

  const known = new Set(valueList.map((item) => item.concept_id ?? item.value))
  const values = Array.isArray(filter.value) ? filter.value : [filter.value]
  return values.length > 0 && values.every((v) => !known.has(v))
}
