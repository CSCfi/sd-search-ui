import { describe, expect, it } from 'vitest'
import { describeScopeChange, NOTICE_LENGTH_LIMIT } from './scopeChangeNotice'

const labels: Record<string, string> = {
  diagnosis: 'Diagnosis',
  anatomical_site: 'Anatomical site',
  staining_target: 'Staining target',
}
const fieldLabel = (fieldId: string) => labels[fieldId] ?? fieldId

describe('describeScopeChange', () => {
  it('lists removed filters by name and removed values after their field', () => {
    const notice = describeScopeChange(
      {
        removedFilters: ['diagnosis'],
        removedValues: [{ fieldId: 'anatomical_site', labels: ['Lung structure', 'Kidney'] }],
      },
      fieldLabel,
    )
    expect(notice.fullList).toBe('Diagnosis; Anatomical site: Lung structure, Kidney')
    expect(notice.count).toBe(3)
    expect(notice.isLong).toBe(false)
  })

  it('collapses values to a count per field', () => {
    const notice = describeScopeChange(
      {
        removedFilters: ['diagnosis'],
        removedValues: [
          { fieldId: 'anatomical_site', labels: ['Lung structure', 'Kidney'] },
          { fieldId: 'staining_target', labels: ['CD3'] },
        ],
      },
      fieldLabel,
    )
    expect(notice.collapsedList).toBe(
      'Diagnosis; Anatomical site (2 values); Staining target (1 value)',
    )
  })

  it('marks a list longer than the limit as long', () => {
    const longLabel = 'x'.repeat(NOTICE_LENGTH_LIMIT)
    const notice = describeScopeChange(
      { removedFilters: [], removedValues: [{ fieldId: 'anatomical_site', labels: [longLabel] }] },
      fieldLabel,
    )
    expect(notice.isLong).toBe(true)
  })

  it('falls back to the field id for an unknown field', () => {
    const notice = describeScopeChange(
      { removedFilters: ['unknown_field'], removedValues: [] },
      fieldLabel,
    )
    expect(notice.fullList).toBe('unknown_field')
  })

  it('counts nothing for an empty change', () => {
    const notice = describeScopeChange({ removedFilters: [], removedValues: [] }, fieldLabel)
    expect(notice.count).toBe(0)
    expect(notice.fullList).toBe('')
  })
})
