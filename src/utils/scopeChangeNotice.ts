import type { ScopeChange } from '@/stores/searchStore'

// A removal notice longer than this many characters is collapsed to field names and counts.
export const NOTICE_LENGTH_LIMIT = 120

export interface ScopeChangeNotice {
  /** Every removed filter and value, by name. */
  fullList: string
  /** Field names with the number of removed values. */
  collapsedList: string
  /** Number of removed filters plus removed values. */
  count: number
  isLong: boolean
}

/**
 * Describes what a scope change removed, in two forms: the full list, and a short one for
 * a long list. `fieldLabel` turns a field id into its display name.
 */
export function describeScopeChange(
  change: ScopeChange,
  fieldLabel: (fieldId: string) => string,
): ScopeChangeNotice {
  const removedFilterNames = change.removedFilters.map(fieldLabel)

  const fullParts = [
    ...removedFilterNames,
    ...change.removedValues.map(
      ({ fieldId, labels }) => `${fieldLabel(fieldId)}: ${labels.join(', ')}`,
    ),
  ]
  const collapsedParts = [
    ...removedFilterNames,
    ...change.removedValues.map(({ fieldId, labels }) =>
      labels.length === 1
        ? `${fieldLabel(fieldId)} (1 value)`
        : `${fieldLabel(fieldId)} (${labels.length} values)`,
    ),
  ]
  const fullList = fullParts.join('; ')

  return {
    fullList,
    collapsedList: collapsedParts.join('; '),
    count:
      change.removedFilters.length +
      change.removedValues.reduce((total, { labels }) => total + labels.length, 0),
    isLong: fullList.length > NOTICE_LENGTH_LIMIT,
  }
}
