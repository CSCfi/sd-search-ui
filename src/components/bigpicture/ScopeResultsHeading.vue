<script setup lang="ts">
import { FlaskConical, Stethoscope } from '@lucide/vue'

defineProps<{
  scope: 'clinical' | 'non_clinical'
  label: string
}>()

const ICONS = { clinical: Stethoscope, non_clinical: FlaskConical }
</script>

<template>
  <h2 class="scope-heading" :class="`scope-heading--${scope}`">
    <span class="scope-heading-title">
      <component :is="ICONS[scope]" :size="20" aria-hidden="true" />
      {{ label }}
    </span>
    <slot />
  </h2>
</template>

<style scoped lang="scss">
.scope-heading {
  --scope-rgb: 120 140 255;

  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
  margin: 1.5rem 0 0.5rem 1.5rem;
  font-weight: var(--font-weight-heading);
  font-size: 1.0625rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;

  &--clinical {
    --scope-rgb: var(--color-scope-clinical-rgb);
  }

  &--non_clinical {
    --scope-rgb: var(--color-scope-non-clinical-rgb);
  }
}

.scope-heading-title {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: rgb(var(--scope-rgb));
}
</style>
