import {computed, defineComponent} from 'vue';
import {RouterLink, useRoute, useRouter} from 'vue-router';
import {ArrowDown, ArrowUpRight, Orbit} from '@lucide/vue';
import {useHomeContent} from '@/hooks/use-home-content';
import {useLanguage, type Translate} from '@/lib/i18n';
import {ReceiverConcept} from './receiver-concept';
import './public-atlas.css';

function getScenes(t: Translate) {
  return [
    {
      title: t('车道保持与精准泊车', 'Lane keeping and precision parking'),
      x: 252,
      y: 57,
      color: 'var(--palette-secondary)',
      validation: t(
        '将位置测量与车载视觉、惯性等感知结合，通过真实道路测试评估安全性与稳定性。',
        'Combine position measurements with onboard cameras and inertial sensors, then test safety and stability on real roads.'
      ),
    },
    {
      title: t('规划农机的重复作业路线', 'Repeatable paths for farm equipment'),
      x: 413,
      y: 119,
      color: 'var(--palette-primary)',
      validation: t(
        '结合适配终端与校正服务，验证遮挡条件、重复作业与实际农艺需求。',
        'Test the receiver and correction service against actual field conditions, including blocked signals and repeated passes.'
      ),
    },
    {
      title: t('室外多机协同', 'Coordinating machines outdoors'),
      x: 432,
      y: 228,
      color: 'var(--palette-accent)',
      validation: t(
        '在室外评估可见性、定位连续性与多机协同。遮挡环境仍需视觉和惯性观测补充。',
        'Assess satellite visibility, continuity of the position estimate and coordination between machines. Cameras and inertial sensors can bridge gaps when the sky is obstructed.'
      ),
    },
    {
      title: t('工程测量与设施监测', 'Engineering surveys and infrastructure monitoring'),
      x: 277,
      y: 314,
      color: 'color-mix(in srgb, var(--palette-primary), var(--palette-secondary))',
      validation: t(
        '明确测量精度口径，使用可追溯的参考与校正，在真实现场验证长期稳定性。',
        'Define the accuracy measure, use traceable references and corrections, and validate long-term stability on site.'
      ),
    },
  ];
}

const RelationMap = defineComponent((props: {active: number; scenes: ReturnType<typeof getScenes>; choose: (event: MouseEvent, index: number) => void}) => {
  const {t} = useLanguage();
  const content = useHomeContent();
  return () => {
    const {active, scenes, choose} = props;
    const {navigationScenarios} = content.value;
    return (
      <div class="pa-map">
        <div class="pa-map-heading">
          <span>
            <Orbit size={15} />
            {t('应用关系图', 'Application map')}
          </span>
          <small>{t('选择场景，查看落地条件', 'Select a use case to see its requirements')}</small>
        </div>
        <div class="pa-map-graphic">
          <svg viewBox="0 0 640 372" aria-hidden="true" class="pa-fan">
            <defs>
              <radialGradient id="pa-app-core" cx="32%" cy="22%" r="90%">
                <stop stop-color="var(--palette-text)" />
                <stop offset=".24" stop-color="var(--pa-signal)" />
                <stop offset=".65" stop-color="color-mix(in srgb, var(--pa-signal) 60%, var(--palette-bg))" />
                <stop offset=".94" stop-color="var(--palette-panel)" />
                <stop offset="1" stop-color="var(--pa-signal)" />
              </radialGradient>
              <radialGradient id="pa-app-halo">
                <stop stop-color="var(--pa-signal)" stop-opacity=".27" />
                <stop offset="1" stop-color="var(--pa-signal)" stop-opacity="0" />
              </radialGradient>
            </defs>
            <g fill="none" stroke="var(--pa-grid)" stroke-width="1">
              <path d="M114 26 A189 189 0 0 1 285 301" stroke-dasharray="3 7" />
              <path d="M174 0 A241 241 0 0 1 308 349" />
              <path d="M316 8 A320 320 0 0 1 349 366" stroke-dasharray="1 8" />
              <path d="M44 192 H610 M97 25 V343" stroke-dasharray="1 12" />
            </g>
            {scenes.map((s, i) => (
              <g
                key={navigationScenarios[i].id}
                class={i === active ? 'pa-ray is-active' : 'pa-ray'}
                fill="none"
              >
                <path
                  pathLength="1"
                  d={`M97 192 L${s.x} ${s.y}`}
                  stroke={
                    i === active ? 'var(--pa-signal)' : `color-mix(in srgb, ${s.color} 62%, var(--pa-text))`
                  }
                />
                <g stroke={s.color} opacity=".6" stroke-width=".75">
                  <path d={`M${s.x} ${s.y} l${13 + i * 3} -24 17 -5 m-17 5 4 -14`} />
                  <circle cx={s.x + 34 + i * 3} cy={s.y - 29} r="2.1" fill={s.color} />
                  <circle cx={s.x + 17 + i * 3} cy={s.y - 38} r="1.5" fill={s.color} />
                </g>
                <circle
                  class="pa-map-halo"
                  cx={s.x}
                  cy={s.y}
                  r="16"
                  stroke={s.color}
                  opacity={i === active ? 0.85 : 0.28}
                  stroke-dasharray={i === active ? '3 3' : undefined}
                />
                <circle cx={s.x} cy={s.y} r="9.5" fill="var(--palette-panel)" stroke={s.color} />
                <circle cx={s.x} cy={s.y} r="6.5" fill={s.color} />
                <circle cx={s.x - 2} cy={s.y - 2} r="2" fill="var(--palette-text)" opacity=".7" />
              </g>
            ))}
            <g transform="translate(97 192)">
              <circle r="58" fill="url(#pa-app-halo)" />
              <circle r="29" fill="none" stroke="var(--pa-signal)" opacity=".5" />
              <circle r="21" fill="url(#pa-app-core)" />
              <ellipse
                rx="10"
                ry="20"
                transform="rotate(-28)"
                fill="none"
                stroke="var(--palette-text)"
                opacity=".55"
              />
            </g>
          </svg>
          <span class="pa-root-label">{t('高精度定位', 'Precise positioning')}</span>
          {navigationScenarios.map((s, i) => (
            <a
              key={s.id}
              href={'#' + s.id}
              onClick={(e) => choose(e, i)}
              class="pa-map-choice"
              aria-current={active === i ? 'location' : undefined}
              style={{left: (scenes[i].x / 640) * 100 + '%', top: (scenes[i].y / 372) * 100 + '%'}}
            >
              {s.category}
            </a>
          ))}
        </div>
      </div>
    );
  };
}, {name: 'RelationMap', props: ['active', 'scenes', 'choose']});
export const Applications = defineComponent(() => {
  const {t} = useLanguage();
  const content = useHomeContent();
  const route = useRoute();
  const router = useRouter();
  const active = computed(() => Math.max(0, content.value.navigationScenarios.findIndex(s => '#' + s.id === route.hash)));
  return () => {
    const {navigationScenarios} = content.value;
    const scenes = getScenes(t);
    const needs = [
      [
        t('覆盖', 'Coverage'),
        t(
          '空间与地面设施共同支持持续观测、数据传输与校正。',
          'Space and ground infrastructure must support continuous observations, communications and corrections.'
        ),
      ],
      [
        t('终端', 'Receivers'),
        t(
          '设备需要适配所用信号，并能在作业环境中稳定测量。',
          'Equipment must support the signals in use and make stable measurements in the working environment.'
        ),
      ],
      [
        t('验证', 'Validation'),
        t(
          '用独立参考，在现场评估精度、可用性和可靠性。',
          'Test accuracy, availability and reliability on site against an independent reference.'
        ),
      ],
    ];
    function choose(event: MouseEvent, index: number) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const hash = '#' + navigationScenarios[index].id;
      if (route.hash !== hash) void router.push({hash});
    }
    return (
      <article class="public-atlas pa-applications">
        <header class="pa-mast">
          <div>
            <h1>{t('低轨导航应用', 'Low-orbit navigation in practice')}</h1>
            <p>
              {t(
                '车道、田垄、机群和测量基准线，对位置精度与连续性的要求各不相同。选择一个场景，查看观测如何进入实际作业。',
                'Road lanes, crop rows, robot fleets and survey baselines each place different demands on position accuracy and continuity. Select a use case to see how measurements support the work.'
              )}
            </p>
          </div>
          <nav aria-label={t('应用页导航', 'Application page sections')}>
            <a class="pa-link" href="#receiver">
              {t('原型接收机', 'Prototype receiver')}
              <ArrowDown size={13} />
            </a>
            <a class="pa-link" href="#requirements">
              {t('部署条件', 'Deployment requirements')}
              <ArrowDown size={13} />
            </a>
            <RouterLink to="/guide#precision" class="pa-link">
              {t('理解定位精度', 'About accuracy')}
              <ArrowUpRight size={13} />
            </RouterLink>
          </nav>
        </header>
        <ReceiverConcept />
        <section class="pa-scenario-stage" aria-label={t('四类应用场景', 'Four navigation applications')}>
          <RelationMap active={active.value} scenes={scenes} choose={choose} />
          <div class="pa-scene-data" aria-live="polite">
            {navigationScenarios.map((s, i) => {
              const scene = scenes[i];
              return (
                <article id={s.id} key={s.id} hidden={i !== active.value} class="pa-scene-detail">
                  <h2>{scene.title}</h2>
                  <p>{s.text}</p>
                  <dl>
                    <div>
                      <dt>{t('定位用途', 'Positioning task')}</dt>
                      <dd>{s.detail}</dd>
                    </div>
                    <div>
                      <dt>{t('如何验证', 'Field validation')}</dt>
                      <dd>{scene.validation}</dd>
                    </div>
                  </dl>
                  <RouterLink to="/opportunities" class="pa-link">
                    {t('计算观测机会', 'Find observation windows')}
                    <ArrowUpRight size={14} />
                  </RouterLink>
                </article>
              );
            })}
          </div>
        </section>
        <section class="pa-section pa-req" id="requirements">
          <div class="pa-section-head">
            <h2>{t('部署条件', 'Deployment requirements')}</h2>
          </div>
          <div class="pa-benefits">
            {needs.map(([label, desc]) => (
              <article key={label}>
                <h3>{label}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
          <p class="pa-boundary">
            {t(
              '以上场景描述低轨导航的应用方向。LEOPNT 当前提供轨道与观测几何分析。实际厘米级定位还需要接收机观测、精密校正和现场验证。',
              'These are potential applications of low-orbit navigation. LEOPNT currently models orbits and observation geometry. Actual centimeter-level positioning also requires receiver measurements, precise corrections and field validation.'
            )}
          </p>
        </section>
      </article>
    );
  };
}, {name: 'Applications'});
