<script setup lang="ts">
import { computed } from 'vue'
import type { BeaconFilteringTerm } from '@/types/beacon'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'
import FieldInfoTooltip from '@/components/ui/FieldInfoTooltip.vue'

const props = defineProps<{
  field: BeaconFilteringTerm
  selected: string | null
  /** Helper line that names the filter the switch applies to. Hidden when omitted. */
  hint?: string
}>()

const emit = defineEmits<{ change: [qualifierId: string, value: string] }>()

// ´Summary (default) = no filter (all).
const isDistinct = computed(() => props.selected === 'distinct')

function toggle(checked: boolean) {
  emit('change', props.field.id, checked ? 'distinct' : 'all')
}
</script>

<template>
  <div class="observation-type-toggle">
    <div class="toggle-row">
      <div class="label-row">
        <span :id="`obs-label-${field.id}`" class="field-label">
          {{ field.label }}
        </span>
        <FieldInfoTooltip
          v-if="field.description"
          :field-id="`obs-${field.id}`"
          :description="field.description"
        />
      </div>
      <div class="toggle-with-labels">
        <span class="side-label" :class="{ 'side-label--dim': isDistinct }">Summary</span>
        <ToggleSwitch
          :input-id="`obs-toggle-${field.id}`"
          :model-value="isDistinct"
          :aria-labelledby="`obs-label-${field.id}`"
          @update:model-value="toggle"
        />
        <span class="side-label" :class="{ 'side-label--dim': !isDistinct }">Distinct only</span>
      </div>
    </div>
    <p v-if="hint" class="qualifier-hint">{{ hint }}</p>
  </div>
</template>

<style scoped lang="scss">
.observation-type-toggle {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.toggle-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.label-row {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.field-label {
  color: var(--color-white);
  font-weight: var(--font-weight-heading);
  font-size: 1rem;
  letter-spacing: 0.15em;
}

.toggle-with-labels {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.side-label {
  transition: opacity 0.15s ease;
  color: rgba(255, 255, 255, 0.85);
  font-size: 0.875rem;
  user-select: none;

  &--dim {
    opacity: 0.4;
  }
}

.qualifier-hint {
  margin: 0;
  color: rgba(255, 255, 255, 0.6);
  font-size: 0.8125rem;
}
</style>
