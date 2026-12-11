import {defineComponent} from 'vue';
import {RouterLink} from 'vue-router';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  Clock3,
  Crosshair,
  MapPinned,
  Navigation,
  Orbit,
  Plus,
  ShieldCheck,
  Tractor,
} from '@lucide/vue';
import {useHomeContent} from '@/hooks/use-home-content';
import {useLanguage} from '@/lib/i18n';

const scenarioIcons = [Navigation, Tractor, Bot, MapPinned];
function PrecisionStory() {
  const {t} = useLanguage();
  const ink = 'var(--palette-primary)';
  return (
    <section id="precision" class="landing-precision" aria-labelledby="precision-title">
      <div class="landing-precision-copy">
        <h2 id="precision-title">
          {t('从“找到一条路”，', 'From finding the road')}
          <br />
          {t('到“走好每一步”。', 'to holding the lane.')}
        </h2>
        <p>
          {t(
            '车辆要判断自己在哪条车道，农机要沿着上一遍的轨迹播种。位置误差越小，这些动作就越有机会做得准确。',
            'A vehicle needs to identify its lane. A planter needs to follow its previous pass. Smaller position errors give both a better chance of staying on course.'
          )}
        </p>
        <p>
          {t(
            '厘米级定位指在规定条件和统计口径下，把位置误差控制在厘米量级。低轨卫星带来的新信号与观察角度，有望让高精度定位更快可用。',
            'Centimeter-level positioning means keeping errors on the order of centimeters under defined conditions and a specified statistical measure. New signals and viewing angles from low Earth orbit could make precise fixes available sooner.'
          )}
        </p>
        <RouterLink to="/#path" class="landing-text-link">
          {t('了解三条技术路径', 'Explore three approaches')}
          <ArrowRight size={16} />
        </RouterLink>
      </div>
      <figure class="landing-precision-figure">
        <div class="landing-scale">
          <strong>
            cm<span>{t('级', '')}</span>
          </strong>
          <p>{t('面向未来的定位尺度', 'The scale of a precise fix')}</p>
        </div>
        <svg
          class="landing-lanes"
          viewBox="0 0 400 210"
          role="img"
          aria-label={t('车辆沿弯曲车道定位的示意图', 'A vehicle aligned with its lane on a curved road')}
        >
          <defs>
            <linearGradient id="landing-road" x1="0%" x2="100%" y1="0%" y2="0%">
              <stop stop-color={ink} stop-opacity="0" />
              <stop offset=".5" stop-color={ink} stop-opacity=".7" />
              <stop offset="1" stop-color={ink} stop-opacity="0" />
            </linearGradient>
          </defs>
          <g fill="none">
            <path
              d="M-30 180 C95 180 165 40 430 40"
              stroke="url(#landing-road)"
              stroke-width="55"
              opacity=".15"
            />
            <path
              d="M-30 140 C95 140 165 0 430 0 M-30 220 C95 220 165 80 430 80"
              stroke="url(#landing-road)"
              stroke-width="1.5"
            />
            <path d="M-30 180 C95 180 165 40 430 40" stroke={ink} stroke-width="1.5" stroke-dasharray="7 9" />
          </g>
          <g transform="translate(210 85) rotate(63)">
            <rect x="-14" y="-24" width="28" height="48" rx="9" fill="var(--palette-accent)" />
            <rect x="-9" y="-13" width="18" height="17" rx="4" fill="var(--vi-bg)" />
            <path d="M-31 0 H31 M0 -40 V40" stroke={ink} opacity=".45" />
            <circle r="50" fill="none" stroke={ink} opacity=".2" />
          </g>
        </svg>
        <figcaption class="landing-precision-caption">
          {t(
            '车道位置示意 · 具体精度取决于设备与环境',
            'Lane positioning, illustrated. Accuracy depends on equipment and conditions.'
          )}
        </figcaption>
      </figure>
    </section>
  );
}

const ApplicationScenarios = defineComponent(() => {
  const {t} = useLanguage();
  const content = useHomeContent();
  return () => {
    const {navigationScenarios} = content.value;
    return (
      <section class="landing-section" aria-labelledby="scenarios-title">
        <div class="landing-section-heading">
          <h2 id="scenarios-title">
            {t('厘米级的意义，', 'What a few centimeters')}
            <br />
            {t('落在具体的场景里。', 'can change.')}
          </h2>
          <RouterLink to="/technology" class="landing-text-link">
            {t('了解应用场景', 'Explore applications')}
            <ArrowUpRight size={17} />
          </RouterLink>
        </div>
        <div class="landing-scenario-list">
          {navigationScenarios.map((scene, i) => {
            const Icon = scenarioIcons[i];
            return (
              <RouterLink to={'/technology#' + scene.id} key={scene.id} class="landing-scenario">
                <div class="landing-scenario-category">
                  <Icon size={20} />
                  <span>{scene.category}</span>
                </div>
                <h3>{scene.title}</h3>
                <p>{scene.text}</p>
                <span class="landing-scenario-action">
                  {t('查看应用条件', 'See requirements')}
                  <ArrowUpRight size={15} />
                </span>
              </RouterLink>
            );
          })}
        </div>
        <p class="landing-caption">
          {t(
            '这些场景描述未来应用方向，实际效果需要适配的基础设施、终端和实地验证。',
            'These are potential uses. Results depend on suitable infrastructure, compatible receivers and field validation.'
          )}
        </p>
      </section>
    );
  };
}, {name: 'ApplicationScenarios'});
const ResearchProgress = defineComponent(() => {
  const {t} = useLanguage();
  const content = useHomeContent();
  return () => {
    const {researchReferences} = content.value;
    const progress = [
      [
        t('专业高精度定位', 'Professional positioning'),
        t(
          '在适当终端、校正服务和环境下，现有卫星导航已能支持厘米量级的专业应用。',
          'With suitable receivers, corrections and observing conditions, current navigation systems already support centimeter-level work.'
        ),
      ],
      [
        t('低轨增强与相对定位', 'Augmentation and relative positioning'),
        t(
          '公开研究展示了缩短收敛时间的可能，也探索了短基线等特定条件下的厘米级相对定位。',
          'Studies point to shorter convergence times and explore centimeter-level relative positioning under specific conditions, including short baselines.'
        ),
      ],
      [
        t('更普遍的高精度体验', 'Precision for more users'),
        t(
          '让高精度定位更易获取，还需要覆盖、终端、校正、标准和实地验证共同成熟。',
          'Wider access depends on coverage, receivers, correction services, standards and field validation.'
        ),
      ],
    ];
    return (
      <section class="landing-section" aria-labelledby="progress-title">
        <div class="landing-section-heading">
          <h2 id="progress-title">
            {t('从专业应用，', 'From specialist equipment')}
            <br />
            {t('走向更普遍的高精度定位。', 'to wider access.')}
          </h2>
        </div>
        <div class="landing-columns landing-progress">
          {progress.map(([title, body]) => (
            <article key={title}>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
        <details class="landing-research">
          <summary>
            {t('阅读依据与研究进展', 'Research and references')}
            <span>
              <Plus size={15} />
            </span>
          </summary>
          <div class="landing-references">
            {researchReferences.map((reference) => (
              <article key={reference.id}>
                <a href={reference.url} target="_blank" rel="noreferrer">
                  {reference.title}
                  <ArrowUpRight size={14} />
                </a>
                <span>{reference.publication}</span>
                <p>{reference.note}</p>
              </article>
            ))}
          </div>
        </details>
      </section>
    );
  };
}, {name: 'ResearchProgress'});
export const LandingSections = defineComponent(() => {
  const {t} = useLanguage();
  const content = useHomeContent();
  return () => {
    const {navigationBenefits, precisionQuestions, researchReferences} = content.value;
    const pillars = [
      {
        icon: Crosshair,
        title: t('更细的位置', 'Finer positioning'),
        text: t('从知道在哪里，到支持更精细的行动', 'From finding a location to guiding a precise movement'),
      },
      {
        icon: Clock3,
        title: t('更短的等待', 'Less time waiting'),
        text: t('让高精度定位有望更快进入可用状态', 'Reach a usable high-precision fix sooner'),
      },
      {
        icon: ShieldCheck,
        title: t('更有韧性的导航', 'More resilient navigation'),
        text: t('多源协同，为连续定位增添更多可能', 'Combine observations to maintain a continuous fix'),
      },
    ];

    const paths = [
      {
        title: t('给已有导航增加一层观测', 'Add observations to existing navigation systems'),
        body: t(
          '低轨增强把低轨卫星观测与北斗、GPS 等系统的观测融合。快速变化的观测角度有望缩短高精度定位的等待时间。',
          'Augmentation combines low-orbit observations with BeiDou or GPS. The satellites offer rapidly changing viewing angles that may shorten the time to a precise fix.'
        ),
        condition: t(
          '需要接收设备同时利用多源观测和校正信息。',
          'Receivers need to combine observations from multiple sources with correction data.'
        ),
      },
      {
        title: t('从通信信号中寻找位置线索', 'Find position clues in communications signals'),
        body: t(
          '在机会导航研究中，接收机测量 Starlink 等通信卫星经过时的频移和时序，再结合轨道信息估算自身位置。',
          'Opportunistic navigation uses frequency shifts and signal timing from passing communications satellites such as Starlink. Researchers combine these measurements with orbital data to estimate the receiver’s position.'
        ),
        condition: t(
          '实际解算还需要信号测量、精密校正和时钟处理。',
          'A working solution also needs signal measurements, precise corrections and a clock model.'
        ),
      },
      {
        title: t('把导航需求带进星座设计', 'Design constellations for positioning'),
        body: t(
          '专用低轨导航围绕定位需求设计信号、终端与地面服务，让低轨卫星为既有导航系统提供互补观测。',
          'For dedicated navigation, signals, receivers and ground services are designed together so that a low-orbit constellation complements existing navigation systems.'
        ),
        condition: t(
          '在轨验证、持续覆盖和终端适配仍需推进。',
          'In-orbit testing, continuous coverage and compatible receivers are still needed.'
        ),
      },
    ];
    const conditions = [
      [
        t('把卫星位置认得更准', 'Know the satellite’s position'),
        t(
          '精密的轨道信息，让接收机能把信号关联到卫星发射时的空间位置。',
          'Precise orbits link each received signal to the satellite’s position when it was transmitted.'
        ),
      ],
      [
        t('让空间与地面的时间一致', 'Align clocks in space and on the ground'),
        t(
          '估计卫星钟和接收机钟的偏差，校正它们随时间的变化。',
          'Estimate the offsets of both satellite and receiver clocks and correct for drift.'
        ),
      ],
      [
        t('看清信号中细微的变化', 'Resolve small signal changes'),
        t(
          '高质量测量与校正服务，让微小的位置差异有机会被识别。',
          'High-quality measurements and corrections let receivers distinguish small differences in position.'
        ),
      ],
      [
        t('让不同感知各展所长', 'Combine complementary sensors'),
        t(
          '结合导航、惯性与视觉观测，帮助应对遮挡、失锁和复杂环境。',
          'Satellite, inertial and visual observations help when signals are blocked or tracking is lost.'
        ),
      ],
    ];
    return (
      <div class="landing-content">
        <div class="landing-pillars">
          {pillars.map(({icon: Icon, title, text}) => (
            <div key={title}>
              <Icon aria-hidden="true" size={20} />
              <strong>{title}</strong>
              <p>{text}</p>
            </div>
          ))}
        </div>
        <PrecisionStory />
        <section class="landing-section" aria-labelledby="why-title">
          <div class="landing-section-heading">
            <h2 id="why-title">
              {t('更近的天空，', 'A closer orbit,')}
              <br />
              {t('带来哪些新的观测？', 'a different view.')}
            </h2>
            <p>
              {t('从卫星到接收机的距离、观测角度的变化，', 'Distance, viewing angles and the way observations ')}
              <br />
              {t('到与已有导航系统的协作。', 'work alongside existing navigation systems.')}
            </p>
          </div>
          <div class="landing-columns">
            {navigationBenefits.map((benefit) => (
              <article key={benefit.number}>
                <h3>{benefit.title}</h3>
                <p>{benefit.text}</p>
              </article>
            ))}
          </div>
          <a
            class="landing-text-link landing-source"
            href={researchReferences[2].url}
            target="_blank"
            rel="noreferrer"
          >
            {t('阅读 ESA Celeste 的在轨探索', 'Read about ESA’s Celeste mission')}
            <ArrowUpRight size={12} />
          </a>
        </section>
        <ApplicationScenarios />
        <section id="path" class="landing-section" aria-labelledby="path-title">
          <div class="landing-section-heading">
            <h2 id="path-title">{t('走向高精度的三条路径。', 'Three paths to a more precise fix.')}</h2>
            <RouterLink to="/guide#path" class="landing-text-link">
              {t('进入导航指南', 'Read the navigation guide')}
              <ArrowUpRight size={17} />
            </RouterLink>
          </div>
          <div class="landing-columns">
            {paths.map((path) => (
              <article key={path.title}>
                <h3>{path.title}</h3>
                <p>{path.body}</p>
                <small>{path.condition}</small>
              </article>
            ))}
          </div>
        </section>
        <section class="landing-conditions" aria-labelledby="conditions-title">
          <div>
            <h2 id="conditions-title">
              {t('走到厘米级，', 'Accuracy depends')}
              <br />
              {t('每一个环节都要更准确。', 'on every measurement.')}
            </h2>
            <p>
              {t('从卫星、地面服务到接收机，', 'From the satellite to the receiver,')}
              <br />
              {t('定位精度来自整条观测链路。', 'every link contributes to the position estimate.')}
            </p>
          </div>
          <div class="landing-condition-list">
            {conditions.map(([title, body]) => (
              <article key={title}>
                <span>
                  <Check size={16} />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <ResearchProgress />
        <section class="landing-section landing-faq" aria-labelledby="faq-title">
          <div>
            <h2 id="faq-title">
              {t('关于低轨导航，', 'Understanding')}
              <br />
              {t('再多了解一点。', 'low-orbit navigation.')}
            </h2>
          </div>
          <div class="landing-faq-list">
            {precisionQuestions.map(({question, answer}, i) => (
              <details key={i}>
                <summary>
                  {question}
                  <Plus size={16} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section class="landing-explore" aria-labelledby="explore-title">
          <div>
            <h2 id="explore-title">
              {t('从看见低轨，', 'From orbits')}
              <br />
              {t('到探索观测机会。', 'to observation windows.')}
            </h2>
            <p>
              {t(
                '打开星座图谱，查看真实 Starlink 卫星和它们所属的轨道组。',
                'Explore real Starlink satellites and the orbit groups they belong to.'
              )}
            </p>
          </div>
          <RouterLink to="/atlas" class="landing-text-link">
            <Orbit size={16} />
            {t('探索星座图谱', 'Explore the atlas')}
            <ArrowUpRight size={15} />
          </RouterLink>
        </section>
      </div>
    );
  };
}, {name: 'LandingSections'});
