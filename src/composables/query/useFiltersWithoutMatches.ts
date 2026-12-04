import { computed } from 'vue'
import { useQueries, useQuery } from '@tanstack/vue-query'
import { storeToRefs } from 'pinia'
import { getFieldValues, getFilteringTerms } from '@/services/api'
import { useSearchStore } from '@/stores/searchStore'
import { scopeForField, useActiveScope } from '@/composables/ui/useActiveScope'
import { filterHasNoMatchInScope, usesValueList } from '@/utils/filterMatches'
import type { BeaconFilteringTermType, BeaconQueryFilter } from '@/types/beacon'

/**
 * Committed filters that cannot match any image in the committed scope, because none of their
 * values appears in that scope's value list. Search requests are not changed by this.
 *
 * Shares the `['filteringTerms']` key with `useFilteringTerms` and the `['values', ...]` key with
 * `useFieldValues`. It does not use `useFilteringTerms` itself: that one drops hidden fields,
 * and hidden fields such as `animal_species` can still carry a filter.
 *
 * A value list that is loading or failed never marks a filter.
 */
export function useFiltersWithoutMatches() {
  const { committedFilters } = storeToRefs(useSearchStore())
  const { committedScope } = useActiveScope()

  const { data: fields } = useQuery({
    queryKey: ['filteringTerms'],
    queryFn: getFilteringTerms,
    staleTime: Infinity,
    select: (data) =>
      new Map(
        data.response.filteringTerms.map(
          (t) => [t.id, { type: t.type, scopes: t.scopes }] as const,
        ),
      ),
  })

  const listFilters = computed<
    { filter: BeaconQueryFilter; type: BeaconFilteringTermType; scope: string }[]
  >(() => {
    const scope = committedScope.value
    if (scope !== 'clinical' && scope !== 'non_clinical') return []
    return committedFilters.value.flatMap((filter) => {
      const field = fields.value?.get(filter.id)
      if (!field || !usesValueList(field.type)) return []
      return [{ filter, type: field.type, scope: scopeForField(scope, field.scopes) }]
    })
  })

  const lists = useQueries({
    queries: computed(() =>
      listFilters.value.map(({ filter, scope }) => ({
        queryKey: ['values', filter.id, scope] as const,
        queryFn: () => getFieldValues(filter.id, scope),
        staleTime: 4 * 60 * 60 * 1000,
      })),
    ),
  })

  return computed(() =>
    listFilters.value
      .filter(({ filter, type }, i) =>
        filterHasNoMatchInScope(filter, committedScope.value, type, lists.value[i]?.data),
      )
      .map(({ filter }) => filter),
  )
}
