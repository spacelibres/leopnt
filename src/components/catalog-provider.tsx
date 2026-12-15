import {computed, defineComponent, inject, onScopeDispose, provide, shallowReactive, shallowRef, watch, type InjectionKey} from 'vue';
import {useRoute} from 'vue-router';
import {useLanguage, type Translate} from '@/lib/i18n';
import type {OrbitRecord} from '@/lib/starlink';
export type CatalogPayload = {
  id: string;
  dataMode: string;
  source: string;
  format: string;
  fetchedAt: string;
  latestEpoch: string;
  oldestEpoch: string;
  count: number;
  cacheAgeHours: number;
  warning: string | null;
  records: OrbitRecord[];
  updateMode: 'automatic';
};

type CatalogState = {catalog: CatalogPayload | null; loading: boolean; error: string};
const catalogKey: InjectionKey<CatalogState> = Symbol('catalog');
const catalogRoutes = new Set(['/', '/atlas', '/guide', '/console', '/opportunities', '/docs', '/pitch']);

function catalogError(message: string, t: Translate) {
  if (!message) return '';
  if (message.includes('npm run catalog:sync'))
    return t(
      message,
      'No local Starlink catalog is available. Run npm run catalog:sync or npm run catalog:import, then restart the service.',
    );
  if (message === '本地 Starlink 目录为空') return t(message, 'The local Starlink catalog is empty.');
  return t(message, /[\u3400-\u9fff]/.test(message) ? 'Unable to read the local Starlink catalog.' : message);
}

export function provideCatalog() {
  const route = useRoute();
  const {t} = useLanguage();
  const state = shallowReactive({catalog: null as CatalogPayload | null, loading: true, error: ''});
  const errorMessage = computed(() => catalogError(state.error, t));
  provide(catalogKey, {
    get catalog() {
      return state.catalog;
    },
    get loading() {
      return state.loading;
    },
    get error() {
      return errorMessage.value;
    },
  });
  watch(
    () => route.matched.some(record => catalogRoutes.has(record.path)),
    async (needed, _, onCleanup) => {
      if (!needed || state.catalog) return;
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      state.loading = true;
      state.error = '';
      try {
        const response = await fetch('/api/starlink/catalog', {
          signal: controller.signal,
          cache: 'no-store',
          priority: 'high',
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || '本地星历读取失败');
        if (!payload.records?.length) throw new Error('本地 Starlink 目录为空');
        if (!controller.signal.aborted) state.catalog = payload;
      } catch (error) {
        if (!controller.signal.aborted) state.error = error instanceof Error ? error.message : '本地星历读取失败';
      } finally {
        if (!controller.signal.aborted) state.loading = false;
      }
    },
    {immediate: true},
  );
}

export function useCatalog() {
  const state = inject(catalogKey);
  if (!state) throw new Error('Catalog provider is missing');
  return state;
}

export const CatalogNotice = defineComponent(() => {
  const state = useCatalog();
  const {t} = useLanguage();
  const now = shallowRef(Date.now());
  const timer = setInterval(() => { now.value = Date.now(); }, 60000);
  onScopeDispose(() => clearInterval(timer));
  return () => {
    if (state.error)
      return (
        <p class="error-message" role="alert">
          {state.error}
        </p>
      );
    if (state.catalog && Math.abs(now.value - Date.parse(state.catalog.latestEpoch)) > 72 * 3600000)
      return (
        <p class="error-message" role="alert">
          {t(
            '本地星历已超出当前时刻的72小时时效范围。后台会自动尝试同步；也可手动运行 npm run catalog:sync，或分析星历对应的历史时段。',
            'The local orbital data falls outside the 72-hour window for the current time. The service keeps retrying in the background. You can also run npm run catalog:sync or choose a time within the catalog’s epoch range.',
          )}
        </p>
      );
    return null;
  };
});
