'use client';
import Link from 'next/link';
import {Fragment} from 'react';
import {ArrowDown, ArrowUpRight} from 'lucide-react';
import {useLanguage} from '@/lib/i18n';
import {HomeGlobe} from './home-globe';
import {LandingSections} from './landing-sections';

export function Landing() {
  const {locale, t} = useLanguage();
  const localizedTitle = locale === 'zh' || locale === 'en'
    ? null
    : t('向厘米级的未来，\n再靠近一步。', 'Toward a centimeter-precision future,\none step closer.');
  return (
    <>
      <section className="landing-hero" aria-labelledby="home-title">
        <div className="landing-intro">
          <h1 id="home-title">
            {locale === 'en' ? (
              <>
                One step closer to <span>centimeter</span> precision.
              </>
            ) : localizedTitle ? (
              localizedTitle.split('\n').map((line, index) => <Fragment key={index}>{index > 0 && <br />}{line}</Fragment>)
            ) : (
              <>
                向<span>{t('厘米级', 'centimeter')}</span>的未来，
                <br />
                再靠近一步。
              </>
            )}
          </h1>
          <p>
            {t('让车辆行得更稳，让机器协作更准。', 'Help vehicles hold their lane and machines work together.')}
            <br />
            {t(
              '低轨卫星，正在打开下一代高精度导航的想象。',
              'See how low Earth orbit could bring precise navigation within reach.'
            )}
          </p>
          <nav className="landing-actions" aria-label={t('首页导览', 'Explore this site')}>
            <Link className="landing-atlas-link" prefetch={false} href="/atlas">
              {t('探索星座图谱', 'Explore the atlas')}
              <ArrowUpRight aria-hidden="true" />
            </Link>
            <Link className="landing-read-link" href="/#precision">
              {t('认识厘米级定位', 'How precision works')}
              <ArrowDown aria-hidden="true" />
            </Link>
          </nav>
          <small className="landing-note">
            {t(
              '实际定位精度取决于设备、校正服务和观测环境。',
              'Position accuracy depends on the receiver, correction service and observing conditions.'
            )}
          </small>
        </div>
        <div className="landing-observatory">
          <HomeGlobe overview />
        </div>
      </section>
      <LandingSections />
    </>
  );
}
