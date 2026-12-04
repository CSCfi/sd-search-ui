<script setup lang="ts">
import { useRoute } from 'vue-router'
import DeploymentStatusBar from '@/components/ui/DeploymentStatusBar.vue'
import SearchForm from '@/components/SearchForm.vue'
import AiSearchInput from '@/components/AiSearchInput.vue'
import ScopeSelector from '@/components/filters/ScopeSelector.vue'
import ScopeStatus from '@/components/filters/ScopeStatus.vue'
import ResultsBanner from '@/components/ResultsBanner.vue'
import ResultsTable from '@/components/bigpicture/ResultsTable.vue'
import NonClinicalResults from '@/components/bigpicture/NonClinicalResults.vue'
import { useSearchStore, type DatasetType } from '@/stores/searchStore'
import { useResolveUrlLabels } from '@/composables/query/useResolveUrlLabels'
import type { BeaconQueryFilter } from '@/types/beacon'
import { fieldsConfig } from '@/services/config'

const route = useRoute()
const store = useSearchStore()
const { resolveLabelsFromUrl } = useResolveUrlLabels()

function parseFilterValue(raw: string): string | string[] {
  return raw.includes(',') ? raw.split(',') : raw
}

const entries = Object.entries(route.query)

const parsed: BeaconQueryFilter[] = []

for (const [id, raw] of entries) {
  if (typeof raw !== 'string' || raw === '') continue
  if (id === 'tab' || id === 'complementary') continue
  parsed.push({
    id,
    value: parseFilterValue(raw),
    operator: '=',
  })
}

// Unvalidated external string — an id that matches no backend scope is reset to 'all' by
// ScopeSelector once /filtering_scopes resolves.
const tabParam = typeof route.query.tab === 'string' ? (route.query.tab as DatasetType) : undefined
const complementaryParam = route.query.complementary === 'true'

if (parsed.length > 0) {
  store.initFromUrl(parsed, tabParam, complementaryParam)
  resolveLabelsFromUrl(parsed)
} else {
  if (tabParam) store.setDatasetType(tabParam)
  if (complementaryParam) store.setIncludeComplementary(true)
}
</script>

<template>
  <DeploymentStatusBar />
  <main class="search-layout">
    <section class="filters">
      <div class="section-inner">
        <h1 class="title">Discover digital pathology sets</h1>
        <div class="filters-wrapper">
          <SearchForm>
            <template v-if="fieldsConfig.ai_search === true" #ai-input>
              <AiSearchInput />
            </template>
            <template #scope-selector>
              <ScopeSelector />
            </template>
            <template #scope-status>
              <ScopeStatus />
            </template>
          </SearchForm>
        </div>
      </div>
    </section>
    <section class="results">
      <div class="section-inner">
        <ResultsBanner />
        <NonClinicalResults />
        <ResultsTable />
      </div>
    </section>
  </main>
</template>

<style scoped lang="scss">
.search-layout {
  flex: 1;

  .filters {
    background-color: var(--color-dark-blue);
    color: var(--color-white);
  }

  .section-inner {
    @include container;
  }

  // Keeps the page height steady while the results of a cleared scope change are empty.
  .results {
    min-height: 240px;
  }

  .title {
    padding-top: 3rem;
    color: var(--color-white);
    font-weight: var(--font-weight-heading);
    font-size: 1.5rem;
    text-align: center;
  }
}

@include tablet {
  .search-layout {
    .title {
      font-size: 1.875rem;
    }
  }
}
</style>
