import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { getFieldValues, getFilteringTerms } from '@/services/api'
import { useSearchStore, type DatasetType, type ScopeChange } from '@/stores/searchStore'
import { allowedValueKeys, hasValueList } from '@/utils/scopeValues'

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000

/**
 * Changes the scope from the selector, completely or not at all.
 *
 * The value lists of a shared field depend on the scope, so a selected value stays only if
 * the new scope still offers it. The lists are fetched first (usually from the cache the
 * pickers share), then `searchStore.selectScope` applies the change in one step. When any
 * lookup fails, nothing is written and the scope stays as it was.
 *
 * Loading and error state live in the mutation, not in the store. The mutation key
 * `['scopeChange']` lets other code, such as the AI input, see that a change is running.
 */
export function useScopeChange() {
  const queryClient = useQueryClient()
  const store = useSearchStore()

  const mutation = useMutation({
    mutationKey: ['scopeChange'],
    mutationFn: async (newScope: DatasetType): Promise<ScopeChange> => {
      const termsResponse = await queryClient.query({
        queryKey: ['filteringTerms'],
        queryFn: getFilteringTerms,
        staleTime: Infinity,
      })
      const terms = new Map(termsResponse.response.filteringTerms.map((term) => [term.id, term]))
      // Hidden fields are included on purpose: they carry a scope too, so their filters
      // must be dropped when the scope changes.
      const fieldScopes = new Map(
        [...terms.values()].map((term) => [term.id, term.scopes] as const),
      )

      const allowedValues = new Map<string, Set<string>>()
      const filtersToCheck = store.draftFilters.filter((filter) => {
        const term = terms.get(filter.id)
        return term && hasValueList(term) && term.scopes.includes(newScope)
      })

      await Promise.all(
        filtersToCheck.map(async (filter) => {
          const term = terms.get(filter.id)!
          const values = await queryClient.query({
            // Same key as useFieldValues, so the picker reuses this result.
            queryKey: ['values', filter.id, newScope],
            queryFn: () => getFieldValues(filter.id, newScope),
            staleTime: FOUR_HOURS_MS,
          })

          allowedValues.set(filter.id, allowedValueKeys(term, values))
        }),
      )

      return store.selectScope(newScope, fieldScopes, allowedValues)
    },
  })

  return {
    changeScope: mutation.mutateAsync,
    isPending: mutation.isPending,
    isError: mutation.isError,
    reset: mutation.reset,
  }
}
