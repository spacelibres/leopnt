import {defineAsyncComponent, defineComponent, ref} from 'vue';
import {RouterLink} from 'vue-router';
import {ArrowUpRight} from '@lucide/vue';
import {useLanguage, localeTag} from '@/lib/i18n';
import {useCatalog} from './catalog-provider';
import {useIpLocation} from '@/hooks/use-ip-location';
import {MAX_AGE_HOURS} from '@/lib/starlink';
const Globe = defineAsyncComponent(() => import('./globe').then((module) => module.Globe));

const MIN_ZOOM = -5;
const MAX_ZOOM = 8;

export const HomeGlobe = defineComponent((props: {overview?: boolean}) => {
  const language = useLanguage();
  const source = useCatalog();
  const geo = useIpLocation();
  const selected = ref<number | null>(null);
  const zoom = ref(0);
  function changeZoom(delta: number) {
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom.value + delta));
    if (next === zoom.value) return false;
    zoom.value = next;
    return true;
  }
  return () => {
    const {overview = false} = props;
    const {t, locale} = language;
    const {catalog, loading, error} = source;
    const {location} = geo;
    const rotating = overview;
    const waitLabel = loading
      ? t('正在读取 Starlink 星历', 'Loading Starlink orbital data')
      : t('星历暂不可用', 'Orbital data unavailable');
    const count = catalog?.count.toLocaleString(localeTag(locale));
    const selectedRecord = selected.value === null ? undefined : catalog?.records.find((item) => item.noradId === selected.value);
    const catalogTime = catalog ? Date.parse(catalog.latestEpoch) : Number.NaN;
    const fresh = Number.isFinite(catalogTime) && Math.abs(Date.now() - catalogTime) <= MAX_AGE_HOURS * 3600000;
    const liveOrigin = Number.isFinite(catalogTime) ? (fresh ? Date.now() : catalogTime) : undefined;
    const time = liveOrigin ?? Date.now();
    const ready = Boolean(catalog) && Number.isFinite(catalogTime);
    const consoleHref = overview && selected.value ? '/console?sat=' + selected.value : '/console';

    return (
      <figure class="pa-globe-figure">
        <figcaption>
          <strong>Starlink</strong>
          <small>
            {catalog ? t(`本地星历 · ${count} 颗卫星`, `Local catalog · ${count} satellites`) : error || waitLabel}
          </small>
        </figcaption>
        <div class="pa-earth">
          <Globe
            interactive={!rotating}
            pageScroll
            canvasZoom
            sample={2}
            records={catalog?.records ?? []}
            selected={selectedRecord?.noradId ?? null}
            showOrbits={Boolean(selectedRecord)}
            time={time}
            live
            liveOrigin={liveOrigin}
            zoom={zoom.value}
            onSelect={id => { selected.value = id; }}
            onZoom={changeZoom}
            station={location ? {lat: location.latitude, lon: location.longitude} : null}
          />
        </div>
        <div class="pa-sky-foot">
          <div>
            <span>{selectedRecord?.name || t('星座目录', 'Constellation catalog')}</span>
            <small>
              {ready
                ? t('星历历元 ', 'Epoch ') + (catalog?.latestEpoch.slice(0, 10) ?? '') + ' UTC'
                : t('本地数据', 'Local data')}
            </small>
          </div>
          <RouterLink to={consoleHref} class="orbit-nav-button">
            {t('打开观测台', 'Open observatory')}
            <ArrowUpRight size={14} />
          </RouterLink>
        </div>
      </figure>
    );
  };
}, {name: 'HomeGlobe', props: ['overview']});
