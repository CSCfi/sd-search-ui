<script setup lang="ts">
import { computed, ref } from 'vue'
import { Link, Loader, RotateCcw, Search } from '@lucide/vue'
import DynamicField from '@/components/dynamic/DynamicField.vue'
import ObservationTypeSelector from '@/components/filters/ObservationTypeSelector.vue'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'
import { SCOPE_PANEL_ID, scopeTabId } from '@/utils/scopeTabIds'
import { useFilteringTerms } from '@/composables/query/useFilteringTerms'
import { useSearchStore } from '@/stores/searchStore'
import { useResolvedGroups } from '@/composables/query/useResolvedGroups'
import type { ResolvedGroup } from '@/types/config'
import { useFilteringScopes } from '@/composables/query/useFilteringScopes'
import { fieldsConfig } from '@/services/config'
import { useContentConfig } from '@/composables/ui/useContentConfig'
import type { BeaconFilteringTerm } from '@/types/beacon'

const { search } = useContentConfig()

const OBSERVATION_TYPE_FIELD_ID = 'observation_type'

const {
  data: filteringTerms,
  isLoading: isFilteringTermsLoading,
  isError: isFilteringTermsError,
} = useFilteringTerms()
const { groups } = useResolvedGroups()
const {
  data: filteringScopes,
  isLoading: isFilteringScopesLoading,
  isError: isFilteringScopesError,
} = useFilteringScopes()

const store = useSearchStore()

const copied = ref(false)

// Tabs exist only when more than one scope is visible. Without them the frame is neutral and
// is not a tabpanel, because a tabpanel without a tab pointing at it is invalid ARIA.
const hasScopeTabs = computed(
  () =>
    (filteringScopes.value ?? []).filter((scope) => !fieldsConfig.hidden_scopes.includes(scope.id))
      .length > 1,
)

const scopeText = computed(() => {
  const scopeId = store.datasetType
  return scopeId === 'clinical' || scopeId === 'non_clinical' ? search.scopeStatus[scopeId] : null
})

// 'all' is never selected by the user. It is only the value before ScopeSelector sets the
// default scope. No field is shown for that moment: a field that mounts under 'all' would
// request its values with the default scope and get a 400 if it belongs to the other scope.
const isInSelectedScope = (field: BeaconFilteringTerm) =>
  store.datasetType !== 'all' && field.scopes.includes(store.datasetType)

// Groups with the fields of the selected scope. A group left with no field is not shown.
const visibleGroups = computed(() =>
  groups.value
    .map((group) => ({ ...group, fields: group.fields.filter(isInSelectedScope) }))
    .filter((group) => group.fields.length > 0),
)

const selectedObservationType = computed<string | null>(() => {
  const filter = store.draftFilters.find((filter) => filter.id === OBSERVATION_TYPE_FIELD_ID)
  return filter && typeof filter.value === 'string' ? filter.value : null
})

function onObservationTypeChange(fieldId: string, value: string) {
  if (value === 'all') store.removeFilters([fieldId])
  else store.setFilter(fieldId, value)
}

// Group borders come from fieldsConfig.bordered
const groupClass = (group: ResolvedGroup) => ({
  'group--border': fieldsConfig.bordered.includes(group.id),
})

async function copySearch() {
  const params = new URLSearchParams(
    store.draftFilters.map((f) => [f.id, Array.isArray(f.value) ? f.value.join(',') : f.value]),
  )
  if (store.datasetType !== 'all') {
    params.set('tab', store.datasetType)
  }
  if (store.includeComplementary) params.set('complementary', 'true')
  const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`
  try {
    await navigator.clipboard.writeText(url)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    // clipboard API unavailable (non-HTTPS non-localhost)
  }
}
</script>

<template>
  <section class="search-form">
    <div
      v-if="isFilteringTermsLoading || isFilteringScopesLoading"
      class="state-loading"
      aria-live="polite"
      aria-label="Loading filters"
    >
      <Loader :size="24" class="spinner" aria-hidden="true" />
    </div>

    <p v-else-if="isFilteringTermsError || isFilteringScopesError" class="state-error" role="alert">
      Service is currently unavailable. Please try again later.
    </p>

    <form v-else-if="filteringTerms && filteringScopes" class="form-content" @submit.prevent>
      <slot name="ai-input" />
      <!-- eslint-disable-next-line vue/no-v-html -->
      <p class="filter-hint" v-html="search.filterHintHtml" />
      <slot name="scope-selector" />
      <div
        :id="SCOPE_PANEL_ID"
        class="scope-frame"
        :data-scope="hasScopeTabs ? store.datasetType : undefined"
        :role="hasScopeTabs ? 'tabpanel' : undefined"
        :aria-labelledby="hasScopeTabs ? scopeTabId(store.datasetType) : undefined"
      >
        <template v-if="hasScopeTabs && scopeText">
          <h2 class="frame-heading">{{ scopeText.heading }}</h2>
          <p class="frame-description">{{ scopeText.description }}</p>
        </template>
        <div
          v-for="group in visibleGroups"
          :key="group.id"
          class="group"
          :class="groupClass(group)"
        >
          <h3 v-if="group.label" class="group-label">{{ group.label }}</h3>
          <div class="fields-grid">
            <template v-for="field in group.fields" :key="field.id">
              <ObservationTypeSelector
                v-if="field.id === OBSERVATION_TYPE_FIELD_ID"
                class="col-span-3"
                :field="field"
                :selected="selectedObservationType"
                @change="onObservationTypeChange"
              />
              <DynamicField
                v-else
                :field="field"
                :class="{ 'col-span-3': field.type === 'text' }"
              />
            </template>
          </div>
        </div>
      </div>

      <div v-if="fieldsConfig.complementary === true" class="complementary-card">
        <ToggleSwitch
          input-id="include-complementary-toggle"
          :model-value="store.includeComplementary"
          aria-labelledby="include-complementary-label"
          @update:model-value="store.setIncludeComplementary"
        />
        <div class="complementary-text">
          <span id="include-complementary-label" class="complementary-title">
            Search also for complementary data
          </span>
          <span class="complementary-description">
            Include annotations, observations and images that complement the matching datasets.
          </span>
        </div>
        <span
          class="complementary-status"
          aria-hidden="true"
          :class="{ 'complementary-status--on': store.includeComplementary }"
        >
          {{ store.includeComplementary ? 'ON' : 'OFF' }}
        </span>
      </div>

      <div class="form-actions">
        <c-button class="btn-search" type="submit" @click="store.commit()">
          <Search :size="16" aria-hidden="true" />
          Search
        </c-button>
        <c-button class="btn-clear" ghost @click="store.clearFilters()">
          <RotateCcw :size="16" aria-hidden="true" />
          Clear search
        </c-button>
        <c-button
          class="btn-copy"
          ghost
          :disabled="store.draftFilters.length === 0"
          @click="copySearch"
        >
          <Link :size="16" aria-hidden="true" />
          {{ copied ? 'Copied!' : 'Copy filter URL' }}
        </c-button>
      </div>
    </form>
  </section>
</template>

<style scoped lang="scss">
.search-form {
  background-color: var(--color-dark-blue);
  padding: 2rem 1.5rem;
  color: var(--color-white);
}

.state-loading {
  display: flex;
  justify-content: center;
  padding: 3rem 0;
}

.state-error {
  padding: 3rem 0;
  color: var(--color-white);
  text-align: center;
}

.filter-hint {
  margin-bottom: 1.5rem;
  border-left: 3px solid rgb(var(--color-scope-clinical-rgb) / 0.6);
  padding-left: 0.75rem;
  max-width: 100%;
  color: rgba(255, 255, 255, 0.7);
  font-size: 0.9375rem;
  line-height: 1.5;

  @include tablet {
    max-width: 50%;
  }
}

.scope-frame {
  --scope-rgb: 255 255 255;

  &[data-scope='clinical'] {
    --scope-rgb: var(--color-scope-clinical-rgb);
  }

  &[data-scope='non_clinical'] {
    --scope-rgb: var(--color-scope-non-clinical-rgb);
  }

  // Only a frame that belongs to a tab is colored. Without tabs the frame stays neutral.
  &[data-scope] {
    transition:
      background-color 0.15s,
      border-color 0.15s;
    border-top: 4px solid rgb(var(--scope-rgb));
    border-radius: 0 0 10px 10px;
    background-color: rgb(var(--scope-rgb) / 0.1);
    padding: 1.5rem 1.5rem 2rem;
  }
}

.frame-heading {
  margin: 0;
  color: var(--color-white);
  font-size: 1.25rem;
}

.frame-description {
  margin: 0.25rem 0 0;
  color: rgba(255, 255, 255, 0.85);
  font-weight: var(--font-weight-subheading);
}

.group {
  padding-top: 1.5rem;
}

.group--border {
  margin-top: 2rem;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 0.5rem;
  background-color: rgba(255, 255, 255, 0.06);
  padding: 1.25rem 1.5rem;
}

// A group without a border that follows a bordered one needs its own gap, or its title
// sits right under the box.
.group--border + .group:not(.group--border) {
  margin-top: 1.5rem;
}

.group-label {
  margin-bottom: 0.75rem;
  color: var(--color-white);
  font-size: 1rem;
}

.fields-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

.form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 1.5rem;
}

.complementary-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-top: 1.5rem;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 0.5rem;
  background-color: rgba(255, 255, 255, 0.06);
  padding: 1rem 1.25rem;
}

.complementary-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.125rem;
  min-width: 0;
}

.complementary-title {
  color: var(--color-white);
  font-weight: 700;
  font-size: 0.9375rem;
}

.complementary-description {
  color: rgba(255, 255, 255, 0.7);
  font-size: 0.8125rem;
  line-height: 1.4;
}

.complementary-status {
  flex-shrink: 0;
  border-radius: 9999px;
  background-color: rgba(255, 255, 255, 0.15);
  padding: 0.25rem 0.75rem;
  color: rgba(255, 255, 255, 0.85);
  font-weight: 700;
  font-size: 0.6875rem;
  letter-spacing: 0.06em;

  &--on {
    background-color: var(--color-pink);
    color: var(--color-white);
  }
}

.btn-search {
  --c-button-background-color: var(--color-pink);
  --c-button-background-color-hover: #ff2567;
  --c-button-text-color: var(--color-white);
  --c-button-loader-color: transparent;

  &:focus-within {
    outline: 2px solid var(--color-pink);
    outline-offset: 2px;
  }
}

.btn-clear,
.btn-copy {
  --c-button-background-color: transparent;
  --c-button-outlined-text-color: var(--color-white);
  --c-button-outlined-border-color: var(--color-white);
  --c-button-outlined-background-color-hover: rgba(255, 255, 255, 0.1);
  --c-button-outlined-loader-color: transparent;

  svg {
    fill: none !important;
  }

  &:focus-within {
    outline: 2px solid var(--color-pink);
    outline-offset: 2px;
  }
}

.btn-copy {
  transition: opacity 0.2s ease;

  &[disabled] {
    opacity: 0.4;
  }
}

// Fields that appear after a scope change fade in. Fields that stay do not animate.
@keyframes field-fade-in {
  from {
    opacity: 0;
  }
}

.fields-grid > * {
  animation: field-fade-in 0.15s ease-out;
}

@media (prefers-reduced-motion: reduce) {
  .fields-grid > * {
    animation: none;
  }

  .scope-frame[data-scope] {
    transition: none;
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

@include tablet {
  .fields-grid {
    grid-template-columns: repeat(2, 1fr);

    .col-span-3 {
      grid-column: 1 / -1;
    }
  }
}

@include desktop-small {
  .search-form {
    padding: 2.5rem;
  }

  .fields-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
