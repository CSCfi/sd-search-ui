import { computed } from 'vue'
import { useMutationState } from '@tanstack/vue-query'
import { useSearchStore, type DatasetType, type ScopeChange } from '@/stores/searchStore'

export interface ScopeChangeAttempt {
  status: 'idle' | 'pending' | 'success' | 'error'
  /** The scope the user asked for. */
  targetScope: DatasetType
  change: ScopeChange | undefined
  /** Identifies the attempt, so a dismissed notice stays dismissed only for that attempt. */
  submittedAt: number
}

/**
 * The most recent manual scope change, read from the mutation cache. The selector owns the
 * mutation and the status slot is a different component, so the status slot reads it here
 * instead of sharing state through the store.
 *
 * A change made by the AI input never creates this mutation, so it never shows up here.
 * `attempt` is `null` once the stored scope no longer matches a finished attempt: after
 * a successful change the user is on the target scope, and after a failed one still on the
 * previous scope. If anything else has switched the scope since, the result is outdated.
 */
export function useScopeChangeStatus() {
  const store = useSearchStore()
  const attempts = useMutationState({
    filters: { mutationKey: ['scopeChange'] },
    select: (mutation): ScopeChangeAttempt => ({
      status: mutation.state.status,
      targetScope: mutation.state.variables as DatasetType,
      change: mutation.state.data as ScopeChange | undefined,
      submittedAt: mutation.state.submittedAt,
    }),
  })

  const attempt = computed(() => {
    const latest = attempts.value.at(-1)
    if (!latest) return null
    if (latest.status === 'success' && store.datasetType !== latest.targetScope) return null
    if (latest.status === 'error' && store.datasetType === latest.targetScope) return null
    return latest
  })

  return { attempt }
}
