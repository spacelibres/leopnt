import {defineComponent} from 'vue';
import {useLanguage} from '@/lib/i18n';

import {RouterLink} from 'vue-router';
import {formatTime, formatDuration, type Opportunity} from '@/lib/starlink';

type Props = {
  windows: Opportunity[];
  compact?: boolean;
  emptyMessage?: string;
};

export const WindowTable = defineComponent(
  (props: Props) => {
    const language = useLanguage();
    return () => {
      if (!props.windows.length)
        return (
          <p class="window-table-empty" role="status">
            {props.emptyMessage ??
              language.t(
                '当前条件下没有过境窗口。可调整观测时段或最低仰角。',
                'No passes match these settings. Adjust the time span or minimum elevation.',
              )}
          </p>
        );
      return (
        <div
          class="table-scroll window-table"
          role="region"
          aria-label={language.t('卫星过境窗口', 'Satellite passes')}
          tabindex={0}
        >
          <table>
            <thead>
              <tr>
                <th scope="col">{language.t('卫星 / NORAD', 'Satellite / NORAD')}</th>
                <th scope="col">{language.t('机会窗口 CST', 'Pass window UTC+8')}</th>
                <th scope="col">{language.t('持续时间', 'Duration')}</th>
                <th scope="col">{language.t('最大仰角', 'Peak elevation')}</th>
                {!props.compact && (
                  <>
                    <th scope="col">{language.t('峰值斜距', 'Range at peak')}</th>
                    <th scope="col">{language.t('峰值多普勒', 'Doppler at peak')}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {props.windows.map((w) => (
                <tr key={w.id}>
                  <td>
                    <RouterLink
                      class="pass-target-link"
                      to={'/console?sat=' + w.noradId}
                      aria-label={language.t(`查看 ${w.satellite} 轨道`, `View orbit for ${w.satellite}`)}
                    >
                      {w.satellite}
                      <small>NORAD {w.noradId}</small>
                    </RouterLink>
                  </td>
                  <td>
                    {formatTime(w.start, false, language.locale)}
                    {w.clippedStart ? '*' : ''} — {formatTime(w.end, false, language.locale)}
                    {w.clippedEnd ? '*' : ''}
                  </td>
                  <td>{formatDuration(w.duration, language.locale)}</td>
                  <td>{w.maxElevation.toFixed(1)}°</td>
                  {!props.compact && (
                    <>
                      <td>{w.rangeKm.toFixed(1)} km</td>
                      <td>{(w.dopplerHz / 1000).toFixed(1)} kHz</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    };
  },
  {name: 'WindowTable', props: ['windows', 'compact', 'emptyMessage']},
);
