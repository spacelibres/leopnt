'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useState} from 'react';
import {ArrowUpRight, Minus, Orbit, Pause, Play, Plus} from 'lucide-react';
import {useLanguage, localeTag} from '@/lib/i18n';
import {useCatalog} from './catalog-provider';
import {useIpLocation} from '@/hooks/use-ip-location';

const Globe = dynamic(() => import('./globe').then((module) => module.Globe), {ssr: false});

export function HomeGlobe({overview = false}: {overview?: boolean}) {
  const {t, locale} = useLanguage();
  const {catalog, loading, error} = useCatalog();
  const {location} = useIpLocation();
  const [selected, setSelected] = useState<number | null>(null);
  const [rotating, setRotating] = useState(overview);
  const [zoom, setZoom] = useState(0);
  const zoomInLabel = t('放大地球', 'Zoom in');
  const zoomOutLabel = t('缩小地球', 'Zoom out');
  const rotationLabel = rotating
    ? t('暂停地球自转', 'Pause globe rotation')
    : t('恢复地球自转', 'Resume globe rotation');
  const waitLabel = loading
    ? t('正在读取 Starlink 星历', 'Loading Starlink orbital data')
    : t('星历暂不可用', 'Orbital data unavailable');
  const count = catalog?.count.toLocaleString(localeTag(locale));
  const record = catalog?.records.find((item) => item.noradId === selected) ?? catalog?.records[0];
  const time = Date.parse(catalog?.latestEpoch ?? '');
  const ready = catalog && Number.isFinite(time);
  const consoleHref = overview && selected ? '/console?sat=' + selected : '/console';

  return (
    <figure className="pa-globe-figure">
      <figcaption>
        <strong>Starlink</strong>
        <small>
          {catalog ? t(`本地星历 · ${count} 颗卫星`, `Local catalog · ${count} satellites`) : waitLabel}
        </small>
      </figcaption>
      <div className="pa-globe-rim" aria-hidden="true" />
      <div className="pa-earth">
        {ready ? (
          <Globe
            interactive={!rotating}
            pageScroll
            sample={2}
            records={catalog.records}
            time={time}
            selected={record?.noradId ?? null}
            showOrbits
            zoom={zoom}
            onSelect={setSelected}
            station={location ? {lat: location.latitude, lon: location.longitude} : null}
          />
        ) : (
          <div className="pa-globe-wait" role="status">
            <Orbit />
            {error || waitLabel}
          </div>
        )}
      </div>
      {ready && (
        <div className="pa-globe-controls" role="group" aria-label={t('地球视图控制', 'Globe view controls')}>
          <button
            className="orbit-nav-button"
            type="button"
            aria-label={zoomInLabel}
            title={zoomInLabel}
            onClick={() => setZoom((step) => step + 1)}
          >
            <Plus />
          </button>
          <button
            className="orbit-nav-button"
            type="button"
            aria-label={zoomOutLabel}
            title={zoomOutLabel}
            onClick={() => setZoom((step) => step - 1)}
          >
            <Minus />
          </button>
          {overview && (
            <button
              className="orbit-nav-button landing-rotation"
              type="button"
              aria-label={rotationLabel}
              title={rotationLabel}
              onClick={() => setRotating((value) => !value)}
            >
              {rotating ? <Pause /> : <Play />}
            </button>
          )}
        </div>
      )}
      <div className="pa-sky-foot">
        <div>
          <span>{record?.name || t('星座目录', 'Constellation catalog')}</span>
          <small>
            {ready
              ? t('星历历元 ', 'Epoch ') + catalog.latestEpoch.slice(0, 10) + ' UTC'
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
