import { computed } from 'vue'
import type { Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { getSuggestions } from '@/services/api'
import { useSearchStore } from '@/stores/searchStore'

export function useSuggestions(fieldId: string, searchTerm: Ref<string>) {
  const store = useSearchStore()

  return useQuery({
    queryKey: computed(
      () => ['suggestions', fieldId, searchTerm.value.trim(), store.datasetType] as const,
    ),
    queryFn: ({ signal }) =>
      getSuggestions(fieldId, searchTerm.value.trim(), signal, store.datasetType),
    enabled: computed(() => searchTerm.value.trim().length > 1),
    staleTime: 5 * 60 * 1000,
  })
}
