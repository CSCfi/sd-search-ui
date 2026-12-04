<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { Check, FlaskConical, Loader, Stethoscope } from '@lucide/vue'
import { useFilteringScopes } from '@/composables/query/useFilteringScopes'
import { useFieldScopes } from '@/composables/ui/useFieldScopes'
import { useScopeChange } from '@/composables/ui/useScopeChange'
import { fieldsConfig } from '@/services/config'
import { useSearchStore, type DatasetType } from '@/stores/searchStore'
import { deriveScope } from '@/utils/aiFilters'
import { SCOPE_PANEL_ID, scopeTabId } from '@/utils/scopeTabIds'

const store = useSearchStore()
const { data: filteringScopes } = useFilteringScopes()
const { data: fieldScopes } = useFieldScopes()
const { changeScope, isPending } = useScopeChange()

const visibleScopes = computed(() =>
  (filteringScopes.value ?? []).filter((scope) => !fieldsConfig.hidden_scopes.includes(scope.id)),
)

// Scope ids come from the backend, so a scope without an icon here simply shows no icon.
const SCOPE_ICONS = { clinical: Stethoscope, non_clinical: FlaskConical } as Record<
  string,
  typeof Stethoscope | undefined
>

// Clinical when it is visible, otherwise the first visible scope.
const defaultScopeId = computed(
  () =>
    (visibleScopes.value.find((scope) => scope.id === 'clinical') ?? visibleScopes.value[0])?.id,
)

// Scope to start in when the stored one is not a visible scope: the initial value, an invalid
// `?tab=` value, a scope hidden by hidden_scopes, or a URL without `tab` (links from before the
// scope selector). Filters restored from the URL decide first, so a link with a
// scope-only filter opens in the scope of that filter.
function initialScope(): string | undefined {
  const decision = deriveScope(
    store.draftFilters.map((filter) => filter.id),
    fieldScopes.value ?? new Map(),
    (filteringScopes.value ?? []).map((scope) => scope.id),
    'all',
  )
  if (
    decision.kind === 'switch' &&
    visibleScopes.value.some((scope) => scope.id === decision.scope)
  ) {
    return decision.scope
  }
  return defaultScopeId.value
}

// Runs on load and whenever the scope list changes.
watch(
  visibleScopes,
  (scopes) => {
    if (scopes.some((scope) => scope.id === store.datasetType)) return
    const scopeId = initialScope()
    if (scopeId) store.resetScope(scopeId as DatasetType)
  },
  { immediate: true },
)

// The tab that was clicked while the lookup for its scope runs.
const pendingScopeId = ref<string | null>(null)

function select(scopeId: string) {
  if (isPending.value || scopeId === store.datasetType) return
  pendingScopeId.value = scopeId
  // A failed lookup leaves the scope unchanged and is reported through the mutation state,
  // so the rejection itself needs no handling here.
  changeScope(scopeId as DatasetType)
    .catch(() => undefined)
    .finally(() => {
      pendingScopeId.value = null
    })
}

const stripRef = useTemplateRef<HTMLDivElement>('strip')

// Manual activation: arrow keys only move focus. Enter or Space (a button click) switches.
function onKeydown(event: KeyboardEvent, index: number) {
  const count = visibleScopes.value.length
  let nextIndex: number
  if (event.key === 'ArrowRight') nextIndex = (index + 1) % count
  else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + count) % count
  else if (event.key === 'Home') nextIndex = 0
  else if (event.key === 'End') nextIndex = count - 1
  else return

  event.preventDefault()
  stripRef.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus()
}
</script>

<template>
  <div
    v-if="visibleScopes.length > 1"
    ref="strip"
    class="scope-tabs"
    role="tablist"
    aria-label="Dataset type"
  >
    <button
      v-for="(scope, index) in visibleScopes"
      :id="scopeTabId(scope.id)"
      :key="scope.id"
      type="button"
      role="tab"
      class="scope-tab"
      :class="[`scope-tab--${scope.id}`, { 'scope-tab--selected': store.datasetType === scope.id }]"
      :aria-selected="store.datasetType === scope.id"
      :aria-controls="SCOPE_PANEL_ID"
      :aria-busy="pendingScopeId === scope.id ? 'true' : undefined"
      :aria-disabled="isPending ? 'true' : undefined"
      :tabindex="store.datasetType === scope.id ? 0 : -1"
      @click="select(scope.id)"
      @keydown="onKeydown($event, index)"
    >
      <component
        :is="SCOPE_ICONS[scope.id]"
        v-if="SCOPE_ICONS[scope.id]"
        :size="20"
        aria-hidden="true"
      />
      <span class="scope-tab-label">{{ scope.label }}</span>
      <Loader v-if="pendingScopeId === scope.id" :size="16" class="spinner" aria-hidden="true" />
      <Check
        v-else-if="store.datasetType === scope.id"
        :size="18"
        class="scope-tab-check"
        aria-hidden="true"
      />
    </button>
  </div>
</template>

<style scoped lang="scss">
.scope-tabs {
  display: flex;
  align-items: flex-end;
  gap: 0.5rem;
  margin-top: 1.5rem;
}

.scope-tab {
  --scope-rgb: 255 255 255;

  display: flex;
  flex: 1;
  justify-content: center;
  align-items: center;
  gap: 0.5rem;
  transition:
    background-color 0.15s,
    color 0.15s;
  cursor: pointer;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-bottom: none;
  border-radius: 10px 10px 0 0;
  background: transparent;
  padding: 0.5rem;
  min-height: 56px;
  color: var(--color-white);
  font-weight: var(--font-weight-heading);
  font-size: 1rem;
  font-family: var(--font-family);
  letter-spacing: 0.05em;

  &--clinical {
    --scope-rgb: var(--color-scope-clinical-rgb);
  }

  &--non_clinical {
    --scope-rgb: var(--color-scope-non-clinical-rgb);
  }

  // Icons keep their size on narrow screens. Without this the flex row shrinks them first, and
  // the label wraps instead.
  svg {
    flex-shrink: 0;
  }

  &:hover:not(.scope-tab--selected) {
    background-color: rgb(var(--scope-rgb) / 0.2);
  }

  &:focus-visible {
    outline: 2px solid var(--color-pink);
    outline-offset: 2px;
  }

  &[aria-disabled='true'] {
    cursor: progress;
  }

  // The selected tab is 4 px taller and joins the 4 px top bar of the frame below it.
  &--selected {
    border-color: transparent;
    background-color: rgb(var(--scope-rgb));
    min-height: 60px;
    color: var(--color-dark-blue);
  }
}

// The check icon is hidden on mobile, where the tabs are too narrow. The selected tab is still
// marked by its fill, its extra height and aria-selected.
.scope-tab-check {
  display: none;
}

.scope-tab-label {
  min-width: 0;
  text-align: center;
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
  .scope-tab {
    transition: none;
  }

  .spinner {
    animation: none;
  }
}

@include tablet {
  .scope-tab {
    flex: 0 0 auto;
    padding: 0.5rem 1rem;
    min-width: 220px;
  }

  .scope-tab-check {
    display: block;
  }
}
</style>
