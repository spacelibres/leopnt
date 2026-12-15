<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {
  AudioWaveform, Box, Compass, Cpu, Fan, Focus, Grid3x3, Image as ImageIcon, Layers3,
  Maximize, Minimize, Minus, Orbit, Plus, Radio, RotateCcw, Zap,
} from '@lucide/vue';
import {useLanguage} from '@/lib/i18n';
import type {createReceiverRenderer} from './receiver-renderer';

type Mode = 'assembled' | 'exploded' | 'isolated';
const layerIcons = {structure: Fan, power: Zap, compute: Compass, dsp: Cpu, sampling: AudioWaveform, rf: Radio, aperture: Grid3x3};
type Layer = {id: keyof typeof layerIcons; level: number; code: string; name: string};
const props = defineProps<{mode: Mode; selected: number; layers: Layer[]}>();
const emit = defineEmits<{
  mode: [mode: Mode];
  select: [index: number];
  resetFallback: [];
}>();
const {t} = useLanguage();
const studio = ref<HTMLElement>();
const surface = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const state = ref<'loading' | 'ready' | 'fallback'>('loading');
const fullscreen = ref(false);
const fullscreenAvailable = ref(false);
const fallbackFit = ref(1);
const fallbackZoom = ref(1);
const schematic = ref(false);
const hoveredLayer = ref<number | null>(null);
const focusedLayer = ref<number | null>(null);
const tooltipLayer = computed(() => hoveredLayer.value ?? focusedLayer.value);
const preview = computed(() => '/receiver/' + (props.mode === 'isolated' ? 'layer-' + props.selected : props.mode) + '.webp');
let renderer: ReturnType<typeof createReceiverRenderer> | undefined;
let visibility: IntersectionObserver | undefined;
let sizing: ResizeObserver | undefined;
let disposed = false;

function fitFallback() {
  if (!surface.value) return;
  const {clientWidth: w, clientHeight: h} = surface.value;
  fallbackFit.value = Math.min(w / 550, h / (props.mode === 'exploded' ? 840 : 440), 1.45);
}

function showFallback() {
  if (disposed) return;
  state.value = 'fallback';
  renderer?.dispose();
  renderer = undefined;
  fitFallback();
}

async function loadModel() {
  visibility?.disconnect();
  try {
    const {createReceiverRenderer} = await import('./receiver-renderer');
    if (disposed || !canvas.value) return;
    renderer = createReceiverRenderer(canvas.value, {
      exploded: props.mode === 'exploded',
      isolated: props.mode === 'isolated',
      selected: props.selected,
      onSelect: index => emit('select', index),
      onUnavailable: showFallback,
    });
    if (state.value === 'fallback') {
      renderer.dispose();
      renderer = undefined;
    } else {
      state.value = 'ready';
    }
  } catch {
    showFallback();
  }
}

watch(() => props.mode, value => {
  hideLayerNames();
  renderer?.setExploded(value === 'exploded');
  renderer?.setIsolated(value === 'isolated');
  fitFallback();
});
watch(() => props.selected, value => renderer?.setSelected(value));

function hideLayerNames() {
  hoveredLayer.value = null;
  focusedLayer.value = null;
}

function showTouchLabel(event: PointerEvent, level: number) {
  if (event.pointerType !== 'touch') return;
  (event.currentTarget as HTMLButtonElement).focus({preventScroll: true});
  focusedLayer.value = level;
}

function zoom(factor: number) {
  if (renderer) renderer.zoomBy(factor);
  else fallbackZoom.value = Math.max(0.65, Math.min(2, fallbackZoom.value * factor));
}

function reset() {
  renderer?.resetView();
  fallbackZoom.value = 1;
  emit('resetFallback');
}

function syncFullscreen() {
  fullscreen.value = document.fullscreenElement === studio.value;
}

async function toggleFullscreen() {
  try {
    if (fullscreen.value) await document.exitFullscreen();
    else await studio.value?.requestFullscreen();
  } catch {
    syncFullscreen();
  }
}

onMounted(() => {
  fullscreenAvailable.value = Boolean(document.fullscreenEnabled && studio.value?.requestFullscreen);
  document.addEventListener('fullscreenchange', syncFullscreen);
  sizing = new ResizeObserver(fitFallback);
  sizing.observe(surface.value!);
  if ('IntersectionObserver' in window) {
    visibility = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void loadModel();
    }, {rootMargin: '300px'});
    visibility.observe(studio.value!);
  } else {
    void loadModel();
  }
});

onBeforeUnmount(() => {
  disposed = true;
  visibility?.disconnect();
  sizing?.disconnect();
  document.removeEventListener('fullscreenchange', syncFullscreen);
  renderer?.dispose();
});
</script>

<template>
  <section ref="studio" class="receiver-studio" :aria-label="t('接收机交互模型', 'Interactive receiver model')">
    <div class="receiver-studio-head">
      <span class="receiver-studio-id"><i aria-hidden="true"></i>LEOPNT <b>/</b> RX</span>
      <div class="receiver-modes" role="group" :aria-label="t('接收机视图', 'Receiver view')">
        <button type="button" :aria-pressed="mode === 'assembled'" @click="emit('mode', 'assembled')">
          <Box :size="15" aria-hidden="true" />{{ t('整机', 'Assembled') }}
        </button>
        <button type="button" :aria-pressed="mode === 'exploded'" @click="emit('mode', 'exploded')">
          <Layers3 :size="15" aria-hidden="true" />{{ t('分解', 'Exploded') }}
        </button>
        <button type="button" :aria-pressed="mode === 'isolated'" @click="emit('mode', 'isolated')">
          <Focus :size="15" aria-hidden="true" />{{ t('单层', 'Isolate') }}
        </button>
      </div>
    </div>
    <div ref="surface" class="receiver-studio-surface" :aria-busy="state === 'loading'">
      <img v-if="state !== 'ready' && !schematic" class="receiver-studio-preview"
        :src="preview" loading="lazy" decoding="async" draggable="false"
        :alt="t('接收机模型高清预览', 'High-resolution receiver model preview')"
        :style="{transform: 'scale(' + fallbackZoom + ')'}" @error="schematic = true" />
      <canvas v-if="state !== 'fallback'" ref="canvas" :tabindex="state === 'ready' ? 0 : -1"
        :style="{visibility: state === 'ready' ? 'visible' : 'hidden'}"
        :aria-label="t('接收机三维模型，使用方向键旋转，加减键缩放。', '3D receiver model. Use arrow keys to rotate and plus or minus to zoom.')" />
      <span v-if="state === 'loading'" class="receiver-studio-loading" role="status">{{ t('正在载入三维模型…', 'Loading 3D model…') }}</span>
      <div v-if="state === 'fallback' && schematic" class="receiver-studio-fallback" :style="{'--rc-fit': fallbackFit * fallbackZoom}">
        <slot />
      </div>
      <button v-if="state === 'fallback'" class="receiver-preview-toggle" type="button" @click="schematic = !schematic">
        <component :is="schematic ? ImageIcon : Orbit" :size="15" aria-hidden="true" />
        {{ schematic ? t('返回高清预览', 'Show render') : t('旋转简化模型', 'Rotate schematic') }}
      </button>
    </div>
    <div class="receiver-studio-foot">
      <div v-if="mode === 'isolated'" class="receiver-layer-picker" role="group"
        :aria-label="t('查看模块', 'Inspect module')" @keydown.esc="hideLayerNames">
        <button v-for="layer in [...layers].reverse()" :key="layer.id" type="button"
          :aria-pressed="selected === layer.level" :aria-label="layer.code + ' · ' + layer.name"
          @pointerenter="event => { if (event.pointerType !== 'touch') hoveredLayer = layer.level }"
          @pointerleave="hoveredLayer = null" @pointerup="showTouchLabel($event, layer.level)"
          @focus="event => { if ((event.currentTarget as HTMLElement).matches(':focus-visible')) focusedLayer = layer.level }"
          @blur="focusedLayer = null" @click="emit('select', layer.level)">
          <component :is="layerIcons[layer.id]" :size="18" aria-hidden="true" />
          <span v-show="tooltipLayer === layer.level" class="receiver-layer-tooltip" aria-hidden="true">
            <b>{{ layer.code }}</b> {{ layer.name }}
          </span>
        </button>
      </div>
      <span v-else-if="state === 'fallback'" class="receiver-studio-hint">
        {{ schematic ? t('简化视图 · 拖动旋转', 'Simplified view · drag to rotate') : t('高清预览 · 固定视角', 'Rendered preview · fixed view') }}
      </span>
      <span v-else class="receiver-studio-hint">{{ t('拖动旋转 · 点选部件', 'Drag to orbit · select a module') }}</span>
      <div class="receiver-studio-tools" role="group" :aria-label="t('模型查看工具', 'Model viewing tools')">
        <button type="button" :disabled="state === 'loading'" :aria-label="t('缩小', 'Zoom out')" :title="t('缩小', 'Zoom out')" @click="zoom(1 / 1.22)"><Minus :size="17" /></button>
        <button type="button" :disabled="state === 'loading'" :aria-label="t('放大', 'Zoom in')" :title="t('放大', 'Zoom in')" @click="zoom(1.22)"><Plus :size="17" /></button>
        <button type="button" :disabled="state === 'loading'" :aria-label="t('复位视角', 'Reset view')" :title="t('复位视角', 'Reset view')" @click="reset"><RotateCcw :size="15" /></button>
        <button v-if="fullscreenAvailable" type="button" :aria-label="fullscreen ? t('退出全屏', 'Exit fullscreen') : t('全屏查看', 'View fullscreen')" :title="fullscreen ? t('退出全屏', 'Exit fullscreen') : t('全屏查看', 'View fullscreen')" @click="toggleFullscreen">
          <component :is="fullscreen ? Minimize : Maximize" :size="15" />
        </button>
      </div>
    </div>
  </section>
</template>
