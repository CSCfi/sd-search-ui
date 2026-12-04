import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { getFieldValues } from '@/services/api'
import { useSearchStore } from '@/stores/searchStore'

export function useFieldValues(fieldId: string) {
  const store = useSearchStore()

  return useQuery({
    queryKey: computed(() => ['values', fieldId, store.datasetType] as const),
    queryFn: () => getFieldValues(fieldId, store.datasetType),
    staleTime: 4 * 60 * 60 * 1000,
  })
}
