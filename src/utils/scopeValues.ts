import type { BeaconFilteringTerm, FieldValue } from '@/types/beacon'

// Field types whose selected values come from a `/values` list. Text and range fields keep
// whatever the user typed, so they are never checked against a scope.
const VALUE_LIST_TYPES = new Set<BeaconFilteringTerm['type']>([
  'ontology',
  'ontologyOrValue',
  'keyword',
  'controlledValue',
])

export const hasValueList = (term: BeaconFilteringTerm) => VALUE_LIST_TYPES.has(term.type)

/**
 * Keys of the values that one scope offers for a field, matching what the picker stores:
 * `concept_id ?? value` for ontology and keyword fields, the value itself for a
 * controlled-value field. MultiSelect falls back to the static `controlledValues` of the
 * term when the API list is empty, so this does the same.
 */
export function allowedValueKeys(term: BeaconFilteringTerm, values: FieldValue[]): Set<string> {
  if (term.type === 'controlledValue') {
    const offered =
      values.length > 0 ? values.map((item) => item.value) : (term.controlledValues ?? [])
    return new Set(offered)
  }
  return new Set(values.map((item) => item.concept_id ?? item.value))
}

/**
 * Splits the values of one filter into those a scope offers and those it does not.
 * `keptLabels` stays parallel to `keptValues`. It is undefined when the filter has no
 * labels or its labels do not line up with its values.
 * `removedLabels` holds the label of each removed value, or the value itself without a label.
 */
export function splitByAvailability(
  values: string[],
  labels: string[] | undefined,
  allowedKeys: Set<string>,
) {
  const parallelLabels = labels?.length === values.length ? labels : undefined
  const keptValues: string[] = []
  const keptLabels: string[] = []
  const removedLabels: string[] = []

  values.forEach((value, index) => {
    const displayName = parallelLabels?.[index] ?? value
    if (allowedKeys.has(value)) {
      keptValues.push(value)
      keptLabels.push(displayName)
    } else {
      removedLabels.push(displayName)
    }
  })

  return { keptValues, keptLabels: parallelLabels ? keptLabels : undefined, removedLabels }
}
