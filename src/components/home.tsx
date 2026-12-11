import {defineComponent, ref} from 'vue';
import {RouterLink} from 'vue-router';
import {ArrowDown, ArrowUpRight, Layers3, Plus, RadioTower, Satellite} from '@lucide/vue';
import {HomeGlobe} from './home-globe';
import {useHomeContent} from '@/hooks/use-home-content';
import {useLanguage} from '@/lib/i18n';
import './public-atlas.css';

export const Home = defineComponent(() => {
  const {t} = useLanguage();
  const content = useHomeContent();
  const selected = ref(0);
  return () => {
    const {navigationBenefits, navigationScenarios, precisionQuestions, researchReferences} = content.value;
    const routes = [
      {
        label: t('低轨增强', 'Augmentation'),
        input: t('导航星座与低轨观测', 'Navigation constellations and low-orbit observations'),
        icon: Layers3,
        description: t(
          '将低轨观测与北斗、GPS 等导航观测结合。卫星掠过天空时，观测角度更快改变，有助于高精度定位更早收敛。',
          'Receivers can combine low-orbit signals with BeiDou or GPS. The rapidly changing viewing angles of a passing satellite may help the position estimate converge sooner.'
        ),
        condition: t(
          '终端需要同时使用多源观测和校正信息。',
          'The receiver must process observations from multiple sources and apply corrections.'
        ),
        source: 1,
      },
      {
        label: t('机会导航', 'Signals of opportunity'),
        input: t('通信卫星的信号测量', 'Measurements from communications satellites'),
        icon: RadioTower,
        description: t(
          '接收机测量 Starlink 等通信卫星的信号频移和时序。结合卫星轨道、接收机运动和钟差模型，可以研究怎样约束位置。',
          'Receivers measure frequency shifts and timing from satellites such as Starlink. Orbit data, receiver motion and clock models help researchers constrain the receiver’s position.'
        ),
        condition: t(
          '星历给出观测几何，位置解算还需要接收机的实际测量。',
          'Orbital elements describe the geometry. A position solution also requires measurements from the receiver.'
        ),
        source: 3,
      },
      {
        label: t('专用低轨导航', 'Dedicated navigation'),
        input: t('为定位设计的信号与终端', 'Signals and receivers designed for positioning'),
        icon: Satellite,
        description: t(
          '为导航设计信号、星座和地面服务，让低轨层与既有卫星导航系统共同提供多种观测。ESA 的 Celeste 正在探索这一方向。',
          'Designing navigation signals, constellations and ground services together lets a low-orbit layer complement existing systems. ESA’s Celeste mission is exploring this approach.'
        ),
        condition: t(
          '覆盖、授时、在轨验证和终端支持共同决定可用性。',
          'Coverage, timing, in-orbit validation and receiver support all affect availability.'
        ),
        source: 2,
      },
    ];
    const conditions = [
      [
        t('精密轨道', 'Precise orbits'),
        t(
          '把每次观测关联到卫星发射信号时的空间位置。',
          'Link each observation to the satellite’s position when it transmitted the signal.'
        ),
      ],
      [
        t('时间同步', 'Clock synchronization'),
        t(
          '估计卫星钟差、接收机钟差和它们随时间的变化。',
          'Estimate satellite and receiver clock offsets and correct for drift.'
        ),
      ],
      [
        t('测量与校正', 'Measurements and corrections'),
        t(
          '用适配的终端观测载波等细节，并校正传播误差。',
          'Use compatible receivers to measure signals, including carrier phase, and correct for propagation errors.'
        ),
      ],
      [
        t('多源观测', 'Multi-sensor observations'),
        t(
          '在遮挡和失锁时，结合惯性、视觉与其他卫星观测。',
          'Combine satellite observations with inertial and visual data when signals are blocked or tracking is lost.'
        ),
      ],
    ];
    const benefitTitles = [
      t('信号距离', 'Signal distance'),
      t('观测几何', 'Observation geometry'),
      t('多源协同', 'Complementary sources'),
    ];
    const current = routes[selected.value];
    return (
      <article class="public-atlas pa-guide">
        <header class="pa-mast">
          <div>
            <h1 id="home-title">{t('认识低轨导航', 'A guide to low-orbit navigation')}</h1>
            <p>
              {t(
                '导航卫星提供位置和时间基准。地球低轨道上的卫星运行得更快，也为地面接收机带来了不同的观测角度。',
                'Navigation satellites provide position and time references. Satellites in low Earth orbit move faster across the sky, giving ground receivers a changing view.'
              )}
            </p>
          </div>
          <nav aria-label={t('导览章节', 'Guide sections')}>
            <a class="pa-link" href="#precision">
              {t('定位精度', 'Positioning accuracy')}
              <ArrowDown size={13} />
            </a>
            <a class="pa-link" href="#progress-title">
              {t('研究依据', 'Research')}
              <ArrowDown size={13} />
            </a>
          </nav>
        </header>
        <section class="pa-observatory" id="path" aria-labelledby="path-title">
          <div class="pa-sky">
            <HomeGlobe />
          </div>
          <div class="pa-routes">
            <h2 id="path-title">{t('三条技术路径', 'Three approaches')}</h2>
            <div
              class="pa-route-switch"
              role="group"
              aria-label={t('选择研究路径', 'Choose a research approach')}
            >
              {routes.map((r, index) => (
                <button
                  class="pa-route-choice"
                  type="button"
                  key={r.source}
                  aria-pressed={index === selected.value}
                  aria-controls="pa-route-detail"
                  onClick={() => selected.value = index}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div id="pa-route-detail" aria-live="polite">
              <div class="pa-reading" key={current.label}>
                <h3>
                  <current.icon size={17} />
                  {current.input}
                </h3>
                <p>{current.description}</p>
                <small>{current.condition}</small>
                <a class="pa-link" href={'#ref-' + researchReferences[current.source].id}>
                  {t('查看研究依据', 'View the research')}
                  <ArrowDown size={13} />
                </a>
              </div>
            </div>
          </div>
        </section>
        <section id="precision" class="pa-precision pa-section" aria-labelledby="precision-title">
          <div>
            <h2 id="precision-title">{t('什么是厘米级定位？', 'What is centimeter-level positioning?')}</h2>
            <p>
              {t(
                '在给定条件和统计口径下，位置误差达到厘米量级。已有专业设备可以借助校正服务实现这一精度。低轨观测能带来多少改善，还取决于测量链路和现场环境。',
                'Position errors are on the order of centimeters under stated conditions and a defined statistical measure. Professional receivers can already achieve this with correction services. The gains from low-orbit observations depend on the measurements and the field environment.'
              )}
            </p>
          </div>
          <dl
            class="pa-chain"
            id="conditions-title"
            aria-label={t('定位所需条件', 'Positioning requirements')}
          >
            {conditions.map(([title, desc]) => (
              <div key={title}>
                <dt>{title}</dt>
                <dd>{desc}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section class="pa-section" aria-labelledby="why-title">
          <div class="pa-section-head">
            <h2 id="why-title">{t('低轨观测改变了什么？', 'What changes in low Earth orbit?')}</h2>
            <RouterLink class="pa-link" to="/opportunities">
              {t('计算观测机会', 'Find observation windows')}
              <ArrowUpRight size={14} />
            </RouterLink>
          </div>
          <div class="pa-benefits">
            {navigationBenefits.map((b, i) => (
              <article key={b.number}>
                <h3>{benefitTitles[i]}</h3>
                <p>{b.text}</p>
              </article>
            ))}
          </div>
        </section>
        <section class="pa-section pa-sources" aria-labelledby="progress-title">
          <div class="pa-aside">
            <h2 id="progress-title">{t('研究依据', 'Research and references')}</h2>
            <p>
              {t(
                '对照实验条件，再理解论文中的定位精度和收敛速度。',
                'Read the experimental conditions alongside each study’s reported accuracy and convergence time.'
              )}
            </p>
          </div>
          <div class="pa-source-list">
            {researchReferences.map((r) => (
              <article key={r.id} id={'ref-' + r.id}>
                <h3>{r.title}</h3>
                <small>{r.publication}</small>
                <p>{r.note}</p>
                <a class="pa-link" href={r.url} target="_blank" rel="noreferrer">
                  {t('阅读原文', 'Read source')}
                  <ArrowUpRight size={13} />
                </a>
              </article>
            ))}
          </div>
        </section>
        <section class="pa-section pa-faq" aria-labelledby="faq-title">
          <div>
            <h2 id="faq-title">{t('常见问题', 'Common questions')}</h2>
            <p>
              {t(
                '从定位精度到 LEOPNT 的能力边界。',
                'Positioning accuracy, current capabilities and what you can explore with LEOPNT.'
              )}
            </p>
          </div>
          <div>
            {precisionQuestions.map((q, i) => (
              <details key={i}>
                <summary>
                  {q.question}
                  <Plus size={16} />
                </summary>
                <p>{q.answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section class="pa-section pa-app-links" aria-labelledby="scenarios-title">
          <h2 id="scenarios-title">{t('应用场景', 'Applications')}</h2>
          <nav aria-label={t('应用场景', 'Applications')}>
            {navigationScenarios.map((s) => (
              <RouterLink key={s.id} class="pa-link" to={'/technology#' + s.id}>
                {s.category}
                <ArrowUpRight size={13} />
              </RouterLink>
            ))}
          </nav>
        </section>
      </article>
    );
  };
}, {name: 'Home'});
