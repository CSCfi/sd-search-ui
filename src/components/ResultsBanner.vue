<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useSearchStore } from '@/stores/searchStore'
import { useFilteringTerms } from '@/composables/query/useFilteringTerms'
import { useFiltersWithoutMatches } from '@/composables/query/useFiltersWithoutMatches'
import { useClinicalSearch } from '@/composables/query/useClinicalSearch'
import { useNonClinicalSearch } from '@/composables/query/useNonClinicalSearch'
import { useActiveScope } from '@/composables/ui/useActiveScope'
import { useContentConfig } from '@/composables/ui/useContentConfig'

const { committedFilters, hasCommittedFilters } = storeToRefs(useSearchStore())
const { data: filteringTermsData } = useFilteringTerms()
const { search: searchContent } = useContentConfig()
const { committedScope } = useActiveScope()
const filtersWithoutMatches = useFiltersWithoutMatches()
// The same queries the results sections use, so TanStack Query shares them and sends no extra request.
const clinicalSearch = useClinicalSearch()
const nonClinicalSearch = useNonClinicalSearch()

// Only a scope with its own search can explain an empty result with a missing value.
const noMatchScope = computed<'clinical' | 'non_clinical' | null>(() => {
  const scope = committedScope.value
  if (scope === 'clinical' && clinicalSearch.data.value?.responseSummary.numTotalResults === 0)
    return scope
  if (
    scope === 'non_clinical' &&
    nonClinicalSearch.data.value?.responseSummary.numTotalResults === 0
  )
    return scope
  return null
})

const labelMap = computed<Map<string, string>>(() => {
  const terms = filteringTermsData.value ?? []
  return new Map(terms.map((t) => [t.id, t.label]))
})

function fieldLabel(id: string): string {
  return labelMap.value.get(id) ?? id
}

function displayValue(filter: { value: string | string[]; label?: string[] }): string {
  if (filter.label && filter.label.length > 0) return filter.label.join(', ')
  return Array.isArray(filter.value) ? filter.value.join(', ') : filter.value
}
</script>

<template>
  <div v-if="hasCommittedFilters" class="results-banner" aria-label="Active filters">
    <span class="banner-label">Active filters:</span>
    <ul class="filter-tags" role="list">
      <li v-for="filter in committedFilters" :key="filter.id" class="filter-tag">
        <span class="tag-id">{{ fieldLabel(filter.id) }}</span>
        <span class="tag-sep">:</span>
        <span class="tag-value">{{ displayValue(filter) }}</span>
      </li>
    </ul>
    <template v-if="noMatchScope && filtersWithoutMatches.length > 0">
      <span class="banner-label">{{ searchContent.noMatchLabel[noMatchScope] }}</span>
      <ul class="filter-tags" role="list">
        <li v-for="filter in filtersWithoutMatches" :key="filter.id" class="filter-tag no-match">
          <span class="tag-id">{{ fieldLabel(filter.id) }}</span>
          <span class="tag-sep">:</span>
          <span class="tag-value">{{ displayValue(filter) }}</span>
        </li>
      </ul>
      <p class="no-match-note" role="status">{{ searchContent.noMatchNote[noMatchScope] }}</p>
    </template>
  </div>
</template>

<style scoped lang="scss">
.results-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
}

.banner-label {
  color: var(--color-text);
  font-weight: var(--font-weight-heading);
  font-size: 0.875rem;
}

.filter-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.filter-tag {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  border: 1px solid var(--color-light-grey);
  border-radius: 9999px;
  background-color: var(--color-white);
  padding: 0.2rem 0.625rem;
  color: var(--color-text);
  font-size: 0.8125rem;
}

.filter-tag.no-match {
  border-style: dashed;
}

.no-match-note {
  flex-basis: 100%;
  margin: 0;
  color: var(--color-text-secondary);
  font-size: 0.8125rem;
}

.tag-id {
  color: var(--color-dark-blue);
  font-weight: var(--font-weight-heading);
  font-size: 0.75rem;
}

.tag-sep {
  color: var(--color-text-secondary);
}

.tag-value {
  color: var(--color-text);
}
</style>
