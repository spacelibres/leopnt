'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useRef, useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {useLanguage, localeTag} from '@/lib/i18n';
import {useCatalog} from './catalog-provider';
import {useIpLocation} from '@/hooks/use-ip-location';

const Globe = dynamic(() => import('./globe').then((module) => module.Globe), {ssr: false});

const MIN_ZOOM = -5;
const MAX_ZOOM = 8;

export function HomeGlobe({overview = false}: {overview?: boolean}) {
  const {t, locale} = useLanguage();
  const {catalog, loading, error} = useCatalog();
  const {location} = useIpLocation();
  const [selected, setSelected] = useState<number | null>(null);
  const [zoom, setZoom] = useState(0);
  const zoomRef = useRef(0);
  const rotating = overview;
  const waitLabel = loading
    ? t('正在读取 Starlink 星历', 'Loading Starlink orbital data')
    : t('星历暂不可用', 'Orbital data unavailable');
  const count = catalog?.count.toLocaleString(localeTag(locale));
  const selectedRecord = selected === null ? undefined : catalog?.records.find((item) => item.noradId === selected);
  const catalogTime = catalog ? Date.parse(catalog.latestEpoch) : Number.NaN;
  const time = Number.isFinite(catalogTime) ? catalogTime : Date.now();
  const ready = Boolean(catalog) && Number.isFinite(catalogTime);
  const consoleHref = overview && selected ? '/console?sat=' + selected : '/console';

  // Zoom in place: the canvas scales inside the figure while the surrounding
  // copy keeps its layout. Page scrolling resumes once the limits are reached.
  function changeZoom(delta: number) {
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomRef.current + delta));
    if (next === zoomRef.current) return false;
    zoomRef.current = next;
    setZoom(next);
    return true;
  }

  return (
    <figure className="pa-globe-figure">
      <figcaption>
        <strong>Starlink</strong>
        <small>
          {catalog ? t(`本地星历 · ${count} 颗卫星`, `Local catalog · ${count} satellites`) : error || waitLabel}
        </small>
      </figcaption>
      <div className="pa-earth">
        <Globe
          interactive={!rotating}
          pageScroll
          canvasZoom
          sample={2}
          records={catalog?.records ?? []}
          time={time}
          selected={selectedRecord?.noradId ?? null}
          showOrbits={Boolean(selectedRecord)}
          zoom={zoom}
          onSelect={setSelected}
          onZoom={changeZoom}
          station={location ? {lat: location.latitude, lon: location.longitude} : null}
        />
      </div>
      <div className="pa-sky-foot">
        <div>
          <span>{selectedRecord?.name || t('星座目录', 'Constellation catalog')}</span>
          <small>
            {ready
              ? t('星历历元 ', 'Epoch ') + (catalog?.latestEpoch.slice(0, 10) ?? '') + ' UTC'
              : t('本地数据', 'Local data')}
          </small>
        </div>
        <Link href={consoleHref} className="orbit-nav-button">
          {t('打开观测台', 'Open observatory')}
          <ArrowUpRight size={14} />
        </Link>
      </div>
    </figure>
  );
}
