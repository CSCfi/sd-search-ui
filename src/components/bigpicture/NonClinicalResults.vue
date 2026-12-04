<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { Key, Search } from '@lucide/vue'
import { useSearchStore } from '@/stores/searchStore'
import { useDatasetOnDemand } from '@/composables/query/useDatasetOnDemand'
import { useNonClinicalSearch } from '@/composables/query/useNonClinicalSearch'
import { useFilteringScopes } from '@/composables/query/useFilteringScopes'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import ScopeResultsHeading from '@/components/bigpicture/ScopeResultsHeading.vue'
import { useContentConfig } from '@/composables/ui/useContentConfig'
import ErrorBanner from '@/components/ui/ErrorBanner.vue'

const { hasCommittedFilters, committedDatasetType } = storeToRefs(useSearchStore())
const { data, isLoading, isError } = useNonClinicalSearch()
const { data: filteringScopes } = useFilteringScopes()
const { dodStatus, dodError, isDodBusy, applyForNonClinicalImages } = useDatasetOnDemand()

const emptyResultsText = useContentConfig().search.scopeStatus.non_clinical.emptyResults

const nonClinicalLabel = computed(
  () => filteringScopes.value?.find((scope) => scope.id === 'non_clinical')?.label + ' results',
)

const errorDismissed = ref(false)
const dodErrorDismissed = ref(false)

const isActiveTab = computed(() => committedDatasetType.value === 'non_clinical')

const imageCount = computed(() => data.value?.responseSummary.numTotalResults ?? 0)

const hasMatches = computed(() => data.value !== undefined && imageCount.value > 0)

function onApplyClick() {
  dodErrorDismissed.value = false
  applyForNonClinicalImages()
}
</script>

<template>
  <template v-if="isActiveTab">
    <ScopeResultsHeading
      v-if="hasCommittedFilters"
      scope="non_clinical"
      :label="nonClinicalLabel"
    />

    <div v-if="!hasCommittedFilters" class="no-filters-state" aria-live="polite">
      <Search :size="40" class="no-filters-icon" aria-hidden="true" />
      <h2 class="no-filters-heading">{{ emptyResultsText }}</h2>
      <p class="no-filters-subtext">
        Select one or more filters above and click Search to find datasets.
      </p>
    </div>

    <section
      v-if="hasCommittedFilters"
      class="non-clinical-results"
      aria-label="Non-clinical results"
      aria-live="polite"
    >
      <div class="non-clinical-card">
        <LoadingSpinner v-if="isLoading" :size="24" />

        <ErrorBanner
          v-else-if="isError && !errorDismissed"
          message="Search failed. Please try again."
          @dismiss="errorDismissed = true"
        />

        <template v-else>
          <div v-if="data && !hasMatches" class="nc-row">
            <p class="nc-heading nc-heading--empty">No matching non-clinical images</p>
          </div>

          <template v-else-if="hasMatches">
            <div class="nc-row">
              <p class="nc-heading">
                Matching non-clinical images : <span class="nc-count">{{ imageCount }}</span>
              </p>
            </div>
            <c-button
              class="btn-apply-non-clinical"
              :disabled="isDodBusy || dodStatus === 'sent'"
              @click="onApplyClick"
            >
              <Key :size="16" aria-hidden="true" />
              Apply for the non-clinical images
            </c-button>

            <div v-if="dodStatus === 'loading'" class="dod-progress" aria-live="polite">
              <LoadingSpinner :size="18" />
              <span>Processing the request to create a dataset..</span>
            </div>

            <p v-else-if="dodStatus === 'sent'" class="dod-sent" aria-live="polite">
              The request for the non-clinical dataset has been sent. You will receive later an
              email with the link to apply for the access.
            </p>

            <ErrorBanner
              v-else-if="dodStatus === 'error' && !dodErrorDismissed"
              class="dod-error"
              :message="dodError ?? 'Something went wrong. Please try again.'"
              @dismiss="dodErrorDismissed = true"
            />

            <p v-else class="nc-disclaimer">
              Image access is subject to approval. You will receive an email when your virtual
              dataset is ready.
            </p>
          </template>
        </template>
      </div>
    </section>
  </template>
</template>

<style scoped lang="scss">
.no-filters-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 4rem 1.5rem;
  color: var(--color-text-secondary);
  text-align: center;
}

.no-filters-icon {
  color: var(--color-light-grey);
}

.no-filters-heading {
  margin: 0;
  color: var(--color-dark-blue);
  font-weight: var(--font-weight-heading);
  font-size: 1.25rem;
}

.no-filters-subtext {
  margin: 0;
  max-width: 32rem;
  color: var(--color-text-secondary);
  font-size: 0.9375rem;
}

.non-clinical-results {
  margin-top: 1.5rem;
  margin-right: 1.5rem;
  margin-bottom: 2.5rem;
  margin-left: 1.5rem;
  max-width: 35rem;
}

.non-clinical-card {
  border: 1px solid var(--color-light-grey);
  border-radius: 0.5rem;
  background: var(--color-surface);
  padding: 1.75rem 2rem;
}

.nc-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.nc-heading {
  margin: 0;
  color: var(--color-text);
  font-weight: var(--font-weight-heading);
  font-size: 1.0625rem;
}

.nc-heading--empty {
  color: var(--color-text-secondary);
}

.nc-count {
  color: var(--color-dark-blue);
}

.btn-apply-non-clinical {
  margin-top: 1.25rem;
  --c-button-background-color: var(--color-pink);
  --c-button-background-color-hover: #ff2567;
  --c-button-text-color: var(--color-white);
  --c-button-loader-color: transparent;

  &:focus-within {
    outline: 2px solid var(--color-pink);
    outline-offset: 2px;
  }
}

.dod-error {
  margin-top: 0.875rem;
}

.nc-disclaimer {
  margin: 0.875rem 0 0;
  color: var(--color-text-secondary);
  font-size: 0.75rem;
  line-height: 1.5;
}

.dod-progress,
.dod-sent {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.875rem;
  color: var(--color-text-secondary);
  font-size: 0.8125rem;

  .loading {
    padding: 0;
  }
}
</style>
