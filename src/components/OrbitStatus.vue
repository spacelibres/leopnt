<script setup lang="ts">
import {Compass, LoaderCircle, RotateCcw} from '@lucide/vue';
import './orbit-status.css';

defineProps<{state: 'loading' | 'error' | 'missing'; title: string; description?: string}>();
const icons = {loading: LoaderCircle, error: RotateCcw, missing: Compass};
</script>

<template>
  <section class="os-state" :data-state="state" :role="state === 'loading' ? 'status' : undefined">
    <div class="os-card">
      <div class="os-emblem" aria-hidden="true"><component :is="icons[state]" :size="28" :stroke-width="1.5" /></div>
      <h1>{{ title }}</h1>
      <p v-if="description">{{ description }}</p>
      <div v-if="$slots.default" class="os-actions"><slot /></div>
    </div>
  </section>
</template>
