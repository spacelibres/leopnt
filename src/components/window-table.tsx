'use client';
import {useLanguage} from '@/lib/i18n';

import Link from 'next/link';
import {formatTime,formatDuration,type Opportunity} from '@/lib/starlink';

type Props = {
  windows: Opportunity[];
  compact?: boolean;
  emptyMessage?: string;
};

export function WindowTable({windows, compact = false, emptyMessage}: Props) {
  const {locale,t}=useLanguage();
  if (!windows.length) return <p className="window-table-empty" role="status">{emptyMessage ?? t('当前条件下没有过境窗口。可调整观测时段或最低仰角。','No passes match these settings. Adjust the time span or minimum elevation.')}</p>;
  return <div className="table-scroll window-table" role="region" aria-label={t("卫星过境窗口","Satellite passes")} tabIndex={0}>
    <table>
      <thead><tr>
        <th scope="col">{t("卫星 / NORAD","Satellite / NORAD")}</th><th scope="col">{t("机会窗口 CST","Pass window UTC+8")}</th>
        <th scope="col">{t("持续时间","Duration")}</th><th scope="col">{t("最大仰角","Peak elevation")}</th>
        {!compact && <><th scope="col">{t("峰值斜距","Range at peak")}</th><th scope="col">{t("峰值多普勒","Doppler at peak")}</th></>}
      </tr></thead>
      <tbody>{windows.map(w => <tr key={w.id}>
        <td><Link className="pass-target-link" href={'/console?sat=' + w.noradId} aria-label={t(`查看 ${w.satellite} 轨道`, `View orbit for ${w.satellite}`)}>
          {w.satellite}<small>NORAD {w.noradId}</small>
        </Link></td>
        <td>{formatTime(w.start,false,locale)}{w.clippedStart ? '*' : ''} — {formatTime(w.end,false,locale)}{w.clippedEnd ? '*' : ''}</td>
        <td>{formatDuration(w.duration,locale)}</td><td>{w.maxElevation.toFixed(1)}°</td>
        {!compact && <><td>{w.rangeKm.toFixed(1)} km</td><td>{(w.dopplerHz/1000).toFixed(1)} kHz</td></>}
      </tr>)}</tbody>
    </table>
  </div>;
}
