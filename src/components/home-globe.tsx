'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useEffect, useState} from 'react';
import {ArrowUpRight, X} from 'lucide-react';
import {useLanguage, localeTag} from '@/lib/i18n';
import {useCatalog} from './catalog-provider';
import {useIpLocation} from '@/hooks/use-ip-location';

const Globe = dynamic(() => import('./globe').then((module) => module.Globe), {ssr: false});

export function HomeGlobe({overview = false}: {overview?: boolean}) {
  const {t, locale} = useLanguage();
  const {catalog, loading, error} = useCatalog();
  const {location} = useIpLocation();
  const [selected, setSelected] = useState<number | null>(null);
  const [zoom, setZoom] = useState(0);
  const [immersive, setImmersive] = useState(false);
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

  useEffect(() => {
    if (!immersive) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [immersive]);

  function close() {
    setImmersive(false);
    setZoom(0);
  }

  return (
    <figure className={'pa-globe-figure' + (immersive ? ' pa-globe-figure--immersive' : '')}>
      <figcaption>
        <strong>Starlink</strong>
        <small>
          {catalog ? t(`本地星历 · ${count} 颗卫星`, `Local catalog · ${count} satellites`) : error || waitLabel}
        </small>
      </figcaption>
      <div className="pa-earth">
        <Globe
          interactive={!rotating}
          pageScroll={!immersive}
          sample={2}
          records={catalog?.records ?? []}
          time={time}
          selected={selectedRecord?.noradId ?? null}
          showOrbits={Boolean(selectedRecord)}
          zoom={zoom}
          onSelect={setSelected}
          onZoom={(delta) => {
            if (!immersive && delta < 0) return false;
            if (!immersive) {
              setImmersive(true);
              setZoom(2);
            } else {
              setZoom((value) => Math.max(-2, Math.min(8, value + delta)));
            }
            return true;
          }}
          station={location ? {lat: location.latitude, lon: location.longitude} : null}
        />
      </div>
      {immersive && (
        <>
          <button type="button" className="pa-globe-close" onClick={close} aria-label={t('关闭全屏地球', 'Close full-screen globe')}>
            <X />
          </button>
          <p className="pa-globe-hint">{t('滚轮缩放 · 拖拽旋转 · Esc 退出', 'Wheel to zoom · drag to rotate · Esc to close')}</p>
        </>
      )}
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
