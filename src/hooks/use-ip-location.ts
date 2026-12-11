import {onMounted, onScopeDispose, shallowReactive} from 'vue';
import type {IpLocation} from '@/lib/geo-types';

type GeoResponse = {location?: IpLocation; error?: string};

const CACHE_MS = 30 * 60000;
let cached: {at: number; value: IpLocation} | null = null;
let inFlight: Promise<IpLocation> | null = null;

function loadLocation(force = false): Promise<IpLocation> {
  if (!force && cached && Date.now() - cached.at < CACHE_MS) return Promise.resolve(cached.value);
  if (inFlight) return inFlight;
  inFlight = fetch('/api/geo', {cache: 'no-store'})
    .then(async (response) => {
      const data = (await response.json()) as GeoResponse;
      if (!response.ok || !data.location) throw new Error(data.error || 'IP 定位失败');
      cached = {at: Date.now(), value: data.location};
      return data.location;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export function useIpLocation() {
  let active = true;
  const state = shallowReactive({
    location: cached?.value ?? (null as IpLocation | null),
    loading: !cached,
    error: '',
    refresh: () => load(true),
  });

  async function load(force = false) {
    state.loading = true;
    state.error = '';
    try {
      const location = await loadLocation(force);
      if (active) state.location = location;
    } catch (error) {
      if (active) state.error = error instanceof Error ? error.message : 'IP 定位失败';
    } finally {
      if (active) state.loading = false;
    }
  }

  onMounted(() => {
    void load();
  });
  onScopeDispose(() => {
    active = false;
  });
  return state;
}
