<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { CircleAlert, Info, Loader, X } from '@lucide/vue'
import { useFilteringScopes } from '@/composables/query/useFilteringScopes'
import { useFilteringTerms } from '@/composables/query/useFilteringTerms'
import { useContentConfig } from '@/composables/ui/useContentConfig'
import { useScopeChangeStatus } from '@/composables/ui/useScopeChangeStatus'
import { useSearchStore } from '@/stores/searchStore'
import { describeScopeChange } from '@/utils/scopeChangeNotice'
import { scopeTabId } from '@/utils/scopeTabIds'

// A change that finishes sooner than this shows no pending message, to avoid a flicker.
const PENDING_DELAY_MS = 200

const { search } = useContentConfig()
const copy = search.scopeChange
const store = useSearchStore()
const { attempt } = useScopeChangeStatus()
const { data: filteringScopes } = useFilteringScopes()
const { data: filteringTerms } = useFilteringTerms()

const scopeName = (scopeId: string) =>
  (filteringScopes.value?.find((scope) => scope.id === scopeId)?.label ?? scopeId).toLowerCase()

const fieldLabel = (fieldId: string) =>
  filteringTerms.value?.find((term) => term.id === fieldId)?.label ?? fieldId

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => String(values[key] ?? ''))
}

const showPending = ref(false)
let pendingTimer: ReturnType<typeof setTimeout> | undefined

watch(
  () => attempt.value?.status === 'pending',
  (isPending) => {
    clearTimeout(pendingTimer)
    showPending.value = false
    if (isPending) {
      pendingTimer = setTimeout(() => {
        showPending.value = true
      }, PENDING_DELAY_MS)
    }
  },
  { immediate: true },
)
onUnmounted(() => clearTimeout(pendingTimer))

const pendingText = computed(() =>
  attempt.value ? fill(copy.pending, { scope: scopeName(attempt.value.targetScope) }) : '',
)

const failedText = computed(() =>
  attempt.value ? fill(copy.failed, { scope: scopeName(attempt.value.targetScope) }) : '',
)

// A dismissed notice stays hidden only for the change it belongs to. A new change shows its own.
const dismissedAttempt = ref<number | null>(null)
const isExpanded = ref(false)
watch(
  () => attempt.value?.submittedAt,
  () => {
    isExpanded.value = false
  },
)

const notice = computed(() => {
  const current = attempt.value
  if (current?.status !== 'success' || !current.change) return null
  if (dismissedAttempt.value === current.submittedAt) return null

  const removal = describeScopeChange(current.change, fieldLabel)
  if (removal.count === 0) return null

  const scope = scopeName(current.targetScope)
  const showFull = !removal.isLong || isExpanded.value
  return {
    isLong: removal.isLong,
    text: showFull
      ? fill(copy.removedFull, { scope, list: removal.fullList })
      : fill(copy.removedCollapsed, {
          scope,
          count: removal.count,
          list: removal.collapsedList,
        }),
  }
})

// Read by screen readers after a change made with the tabs. A change made by the AI input never
// sets it, because the AI input announces its own note.
const announcement = computed(() => {
  const current = attempt.value
  if (current?.status !== 'success') return ''
  const scopeId = current.targetScope
  return scopeId === 'clinical' || scopeId === 'non_clinical'
    ? search.scopeStatus[scopeId].description
    : ''
})

function dismiss() {
  if (attempt.value) dismissedAttempt.value = attempt.value.submittedAt
  // The notice has focus when it is dismissed. Without a new target, focus would be lost.
  document.getElementById(scopeTabId(store.datasetType))?.focus()
}
</script>

<template>
  <div class="scope-status">
    <div role="status">
      <p class="sr-only">{{ announcement }}</p>
      <p v-if="showPending" class="status-box">
        <Loader :size="16" class="spinner" aria-hidden="true" />
        {{ pendingText }}
      </p>
      <div v-else-if="notice" class="status-box">
        <Info :size="16" class="status-icon" aria-hidden="true" />
        <p class="status-text">
          {{ notice.text }}
          <button
            v-if="notice.isLong"
            type="button"
            class="link-button"
            :aria-expanded="isExpanded"
            @click="isExpanded = !isExpanded"
          >
            {{ isExpanded ? copy.hideDetails : copy.showDetails }}
          </button>
        </p>
        <button
          type="button"
          class="dismiss-button"
          :aria-label="copy.dismissLabel"
          @click="dismiss"
        >
          <X :size="18" aria-hidden="true" />
        </button>
      </div>
    </div>
    <p v-if="attempt?.status === 'error'" class="status-box status-box--error" role="alert">
      <CircleAlert :size="16" class="status-icon" aria-hidden="true" />
      {{ failedText }}
    </p>
  </div>
</template>

<style scoped lang="scss">
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

.status-box {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin: 1rem 0 0;
  border-radius: 0.375rem;
  background-color: rgba(255, 255, 255, 0.12);
  padding: 0.75rem 1rem;
  color: var(--color-white);
  font-size: 0.9375rem;
  line-height: 1.4;

  &--error {
    background-color: rgba(255, 99, 99, 0.16);
    color: #ffb3b3;
  }
}

.status-icon {
  flex-shrink: 0;
  margin-top: 0.125rem;
}

.status-text {
  flex: 1;
  margin: 0;
  min-width: 0;
}

.link-button {
  cursor: pointer;
  margin-left: 0.25rem;
  border: none;
  background: none;
  padding: 0;
  color: inherit;
  font: inherit;
  text-decoration: underline;

  &:focus-visible {
    outline: 2px solid var(--color-pink);
    outline-offset: 2px;
  }
}

// The dismiss target is 44 by 44 px, although the icon is smaller.
.dismiss-button {
  display: flex;
  flex-shrink: 0;
  justify-content: center;
  align-items: center;
  cursor: pointer;
  margin: -0.75rem -1rem -0.75rem 0;
  border: none;
  background: none;
  min-width: 44px;
  min-height: 44px;
  color: inherit;

  &:focus-visible {
    outline: 2px solid var(--color-pink);
    outline-offset: -2px;
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.spinner {
  animation: spin 1s linear infinite;
}

@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation: none;
  }
}
</style>
