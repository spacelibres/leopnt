import {computed, defineComponent, onBeforeUnmount, shallowRef} from 'vue';
import {useLanguage, type Translate} from '@/lib/i18n';
import './receiver-concept.css';

type LayerId = 'aperture' | 'rf' | 'sampling' | 'dsp' | 'compute' | 'power' | 'structure';
type Mode = 'assembled' | 'exploded';
type View = {x: number; z: number};

type Layer = {
  id: LayerId;
  level: number;
  code: string;
  name: string;
  role: string;
  specs: {label: string; value: string}[];
};

const DEFAULT_VIEW: View = {x: 58, z: -20};
const SPACING: Record<Mode, number> = {assembled: 18, exploded: 110};
const range = (count: number) => Array.from({length: count}, (_, index) => index);

function Screws() {
  return <>
    <i class="rc3-screw rc3-screw-1" />
    <i class="rc3-screw rc3-screw-2" />
    <i class="rc3-screw rc3-screw-3" />
    <i class="rc3-screw rc3-screw-4" />
  </>;
}

function Leds() {
  return <>
    <i class="rc3-led rc3-led-a" />
    <i class="rc3-led rc3-led-b" />
  </>;
}

function ApertureArt() {
  return <div class="rc3-art rc3-aperture-art">
    <div class="rc3-array">
      {range(128).map(index => <i key={index} class={index === 61 || index === 66 ? 'is-hot' : undefined} />)}
    </div>
    <div class="rc3-array-halo" />
    <span class="rc3-etch rc3-etch-start">TX / RX APERTURE</span>
    <span class="rc3-etch rc3-etch-end">DUAL POL · Ku</span>
    <Screws />
  </div>;
}

function RfArt() {
  return <div class="rc3-art rc3-board rc3-rf-art">
    <div class="rc3-rf-modules">
      {range(6).map(index => <div class="rc3-can" key={index}>
        <b>{index % 2 === 0 ? 'LNA' : 'BPF'}</b><i />
      </div>)}
    </div>
    <div class="rc3-sma-row">{range(8).map(index => <i class="rc3-sma" key={index} />)}</div>
    <span class="rc3-etch rc3-etch-start">RF FRONT-END · 10.7–12.7 GHz</span>
    <span class="rc3-etch rc3-etch-end">L5</span>
    <Leds />
    <Screws />
  </div>;
}

function SamplingArt() {
  return <div class="rc3-art rc3-board rc3-sampling-art">
    <div class="rc3-adc-grid">
      {range(24).map(index => <i class="rc3-adc-chip" key={index}><span /></i>)}
    </div>
    <div class="rc3-edge-connector" />
    <span class="rc3-etch rc3-etch-start">ADC / DIGITAL BEAMFORMING</span>
    <span class="rc3-etch rc3-etch-end">12-bit · 4–8 GSPS</span>
    <Leds />
    <Screws />
  </div>;
}

function DspArt() {
  return <div class="rc3-art rc3-board rc3-dsp-art">
    <div class="rc3-heatsink rc3-fpga-chip"><span>FPGA</span></div>
    <div class="rc3-ram-group">
      {range(4).map(index => <i class="rc3-ram" key={index}><span /></i>)}
    </div>
    <div class="rc3-passives">{range(16).map(index => <i key={index} />)}</div>
    <div class="rc3-edge-connector" />
    <span class="rc3-etch rc3-etch-start">CHANNELIZER · TRACKING</span>
    <span class="rc3-etch rc3-etch-end">RFSoC</span>
    <Leds />
    <Screws />
  </div>;
}

function ComputeArt() {
  return <div class="rc3-art rc3-board rc3-compute-art">
    <div class="rc3-heatsink rc3-soc-chip"><span>SoC</span></div>
    <div class="rc3-heatsink rc3-gpu-chip"><span>GPU</span></div>
    <div class="rc3-ram-group rc3-ram-group-compute">
      {range(4).map(index => <i class="rc3-ram" key={index}><span /></i>)}
    </div>
    <div class="rc3-passives">{range(10).map(index => <i key={index} />)}</div>
    <div class="rc3-edge-connector" />
    <span class="rc3-etch rc3-etch-start">PVT · INTEGRITY · 1PPS</span>
    <span class="rc3-etch rc3-etch-end">SoC + GPU</span>
    <Leds />
    <Screws />
  </div>;
}

function PowerArt() {
  return <div class="rc3-art rc3-board rc3-power-art">
    <div class="rc3-inductors">{range(3).map(index => <i key={index}><span /></i>)}</div>
    <div class="rc3-caps">{range(7).map(index => <i key={index} />)}</div>
    <div class="rc3-ocxo"><span>OCXO</span></div>
    <div class="rc3-power-connector"><i /><i /><i /></div>
    <span class="rc3-etch rc3-etch-start">LOW-NOISE POWER · TIMING</span>
    <span class="rc3-etch rc3-etch-end">L1</span>
    <Leds />
    <Screws />
  </div>;
}

function StructureArt() {
  return <div class="rc3-art rc3-base-art">
    <div class="rc3-base-rim" />
    <div class="rc3-vents">{range(8).map(index => <i key={index} />)}</div>
    <div class="rc3-io-panel">
      {range(4).map(index => <i key={index} />)}
    </div>
    <div class="rc3-standoffs">
      {range(4).map(index => <i key={index}><span /></i>)}
    </div>
    <span class="rc3-etch rc3-etch-start">CNC 6061 · THERMAL · EMC</span>
    <span class="rc3-etch rc3-etch-end">L0</span>
    <Screws />
  </div>;
}

function LayerArt({id}: {id: LayerId}) {
  switch (id) {
    case 'aperture': return <ApertureArt />;
    case 'rf': return <RfArt />;
    case 'sampling': return <SamplingArt />;
    case 'dsp': return <DspArt />;
    case 'compute': return <ComputeArt />;
    case 'power': return <PowerArt />;
    case 'structure': return <StructureArt />;
  }
}

function LayerView({layer, z, active, chooseLayer}: {
  layer: Layer;
  z: number;
  active: boolean;
  chooseLayer: (id: LayerId) => void;
}) {
  return <div
    class={`rc3-layer rc3-layer-${layer.id}` + (active ? ' is-active' : '')}
    style={{transform: `translateZ(${z}px)`}}
    role="button"
    tabindex={0}
    aria-label={`${layer.code} ${layer.name}`}
    aria-current={active ? 'true' : undefined}
    onClick={() => chooseLayer(layer.id)}
    onKeydown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        chooseLayer(layer.id);
      }
    }}>
    <div class="rc3-shadow" aria-hidden="true" />
    <div class="rc3-top">
      <LayerArt id={layer.id} />
      <span class="rc3-code">{layer.code}</span>
    </div>
    <div class="rc3-front" aria-hidden="true">
      <span />
    </div>
    <div class="rc3-right" aria-hidden="true" />
  </div>;
}

function getLayers(t: Translate): Layer[] {
  return [
    {
      id: 'structure', level: 0, code: 'L0',
      name: t('结构与热管理', 'Structure & thermal'),
      role: t('承载七层模块，负责导热、电磁密封、安装与外部接口。', 'Carries the seven modules and handles heat, EMC sealing, mounting and external interfaces.'),
      specs: [
        {label: t('外壳', 'Enclosure'), value: t('CNC 铝合金 + 导热垫', 'CNC aluminium + thermal pads')},
        {label: t('散热', 'Cooling'), value: t('被动散热 / 可选液冷', 'Passive / optional liquid cooling')},
        {label: t('接口', 'Ports'), value: '1PPS · 10GbE · 48V DC'},
      ],
    },
    {
      id: 'power', level: 1, code: 'L1',
      name: t('电源与时钟', 'Power & timing'),
      role: t('为射频与数字层提供低噪声电源，并维持统一的时间基准。', 'Supplies low-noise power to the RF and digital layers and holds the common time reference.'),
      specs: [
        {label: t('参考时钟', 'Reference'), value: t('OCXO / 芯片级原子钟（设想）', 'OCXO / chip-scale atomic clock (notional)')},
        {label: t('相位噪声', 'Phase noise'), value: '−150 dBc/Hz @ 10 kHz'},
        {label: t('电源纹波', 'Ripple'), value: '< 1 mV（目标）'},
      ],
    },
    {
      id: 'compute', level: 2, code: 'L2',
      name: t('导航解算与主控', 'Navigation & control'),
      role: t('融合多星测量、钟差与运动模型，输出位置、速度、时间与完好性。', 'Fuses multi-satellite measurements, clock states and motion models into position, velocity, time and integrity.'),
      specs: [
        {label: t('计算', 'Compute'), value: t('SoC + GPU，实时滤波', 'SoC + GPU, real-time filter')},
        {label: t('输出', 'Output'), value: 'PVT · 1PPS · raw observables'},
        {label: t('完好性', 'Integrity'), value: t('RAIM / 保护级（研究）', 'RAIM / protection level (research)')},
      ],
    },
    {
      id: 'dsp', level: 3, code: 'L3',
      name: t('实时处理', 'Real-time processing'),
      role: t('完成信道化、捕获、跟踪、相关以及多普勒和码相位测量。', 'Channelizes, acquires, tracks and correlates the signal, then measures Doppler and code phase.'),
      specs: [
        {label: t('器件', 'Device'), value: 'FPGA / RFSoC'},
        {label: t('并行通道', 'Channels'), value: t('≥ 64（设想）', '≥ 64 (notional)')},
        {label: t('端到端时延', 'Latency'), value: t('< 10 ms（目标）', '< 10 ms (target)')},
      ],
    },
    {
      id: 'sampling', level: 4, code: 'L4',
      name: t('波束形成与采样', 'Beamforming & sampling'),
      role: t('把阵列信号转成数字流，并通过数字波束形成获得指向增益。', 'Digitizes the array and applies digital beamforming to obtain pointing gain.'),
      specs: [
        {label: t('采样', 'Sampling'), value: t('12-bit · 4–8 GSPS（设想）', '12-bit · 4–8 GSPS (notional)')},
        {label: t('波束', 'Beams'), value: t('多波束数字形成', 'Multiple digital beams')},
        {label: t('瞬时带宽', 'Bandwidth'), value: t('≥ 500 MHz（目标）', '≥ 500 MHz (target)')},
      ],
    },
    {
      id: 'rf', level: 5, code: 'L5',
      name: t('射频前端', 'RF front-end'),
      role: t('低噪声放大、滤波和下变频，尽量保留微弱下行信号。', 'Low-noise amplification, filtering and downconversion preserve the weak downlink signal.'),
      specs: [
        {label: t('频段', 'Band'), value: t('Ku 10.7–12.7 GHz（设想）', 'Ku 10.7–12.7 GHz (notional)')},
        {label: t('噪声系数', 'Noise figure'), value: t('< 1.5 dB（目标）', '< 1.5 dB (target)')},
        {label: t('通道校准', 'Calibration'), value: t('双极化 · 多通道幅相校准', 'Dual-pol · multi-channel amplitude/phase')},
      ],
    },
    {
      id: 'aperture', level: 6, code: 'L6',
      name: t('孔径与阵面', 'Aperture & array'),
      role: t('低剖面电子扫描阵面，用大孔径和高增益快速捕获过境卫星。', 'A low-profile electronically scanned array uses a large aperture and high gain to acquire passing satellites quickly.'),
      specs: [
        {label: t('形态', 'Form'), value: t('瓦片式相控阵 / 平板', 'Tile phased array / panel')},
        {label: t('阵元', 'Elements'), value: t('256–1024（设想）', '256–1024 (notional)')},
        {label: t('极化', 'Polarization'), value: t('双圆极化 / 双线极化', 'Dual circular / dual linear')},
      ],
    },
  ];
}

const chain: {zh: string; en: string; subZh: string; subEn: string; layer: LayerId}[] = [
  {zh: 'Ku 下行', en: 'Ku downlink', subZh: '10.7–12.7 GHz', subEn: '10.7–12.7 GHz', layer: 'aperture'},
  {zh: '阵面', en: 'Aperture', subZh: '双极化阵列', subEn: 'Dual-pol array', layer: 'aperture'},
  {zh: '射频前端', en: 'RF front-end', subZh: 'LNA · 滤波', subEn: 'LNA · filter', layer: 'rf'},
  {zh: 'ADC / DBF', en: 'ADC / DBF', subZh: '高速采样 · 波束', subEn: 'Sampling · beams', layer: 'sampling'},
  {zh: '信道化', en: 'Channelizer', subZh: '捕获 · 跟踪', subEn: 'Acquire · track', layer: 'dsp'},
  {zh: '测量解算', en: 'Measurement', subZh: '多普勒 · 码相位', subEn: 'Doppler · code', layer: 'compute'},
  {zh: 'PVT · 授时', en: 'PVT · timing', subZh: '1PPS · 完好性', subEn: '1PPS · integrity', layer: 'power'},
];

export const ReceiverConcept = defineComponent({
  name: 'ReceiverConcept',
  setup() {
    const {t} = useLanguage();
    const translatedLayers = computed(() => getLayers(t));
    const mode = shallowRef<Mode>('exploded');
    const selected = shallowRef<LayerId>('aperture');
    const view = shallowRef<View>(DEFAULT_VIEW);
    const orbiting = shallowRef(false);
    let lastDrag = -Infinity;
    let stopOrbit: (() => void) | undefined;

    function choose(layer: LayerId) {
      if (performance.now() - lastDrag < 220) return;
      selected.value = layer;
    }

    function startOrbit(event: PointerEvent) {
      if (event.button !== 0 || stopOrbit) return;
      const start = {x: event.clientX, y: event.clientY, view: view.value};
      let moved = false;
      orbiting.value = true;

      function move(pointer: PointerEvent) {
        if (pointer.pointerId !== event.pointerId) return;
        const dx = pointer.clientX - start.x;
        const dy = pointer.clientY - start.y;
        if (!moved && Math.hypot(dx, dy) < 4) return;
        moved = true;
        view.value = {
          x: Math.max(44, Math.min(66, start.view.x + dy * 0.28)),
          z: Math.max(-36, Math.min(0, start.view.z + dx * 0.22)),
        };
      }

      function end(pointer?: PointerEvent) {
        if (pointer && pointer.pointerId !== event.pointerId) return;
        if (moved) lastDrag = performance.now();
        orbiting.value = false;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        stopOrbit = undefined;
      }

      stopOrbit = end;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    }
    onBeforeUnmount(() => stopOrbit?.());

    return () => {
      const layers = translatedLayers.value;
      const active = layers.find(layer => layer.id === selected.value) ?? layers[layers.length - 1];
      const spacing = SPACING[mode.value];
      return <section class="receiver-concept" id="receiver" aria-labelledby="receiver-title">
        <header class="receiver-head">
          <div>
            <span class="receiver-kicker">
              <i /> {t('原型接收机 · 3D 分解', 'Prototype receiver · 3D breakdown')}
            </span>
            <h2 id="receiver-title">
              {t('从天线的形态，', 'From aperture form')}<br />{' '}
              {t('到高速信号链。', 'to a high-speed signal chain.')}
            </h2>
            <p>
              {t(
                '一套可以分层分解、也能装配成一体的接收机设计体：孔径、射频、采样、实时处理、解算、电源时钟与结构逐层叠加，每一层都对应下行信号链上的一段。',
                'A receiver design body that can be exploded into layers or assembled as one unit. Aperture, RF, sampling, real-time processing, navigation, power/timing and structure stack together, each mapping to a segment of the downlink chain.'
              )}
            </p>
          </div>
          <div class="receiver-modes" role="group" aria-label={t('接收机视图', 'Receiver view')}>
            <button type="button" aria-pressed={mode.value === 'assembled'} onClick={() => (mode.value = 'assembled')}>
              {t('整机装配', 'Assembled')}
            </button>
            <button type="button" aria-pressed={mode.value === 'exploded'} onClick={() => (mode.value = 'exploded')}>
              {t('分层分解', 'Exploded')}
            </button>
          </div>
        </header>

        <div class="receiver-body">
          <div class={'rc3-stage' + (mode.value === 'assembled' ? ' is-assembled' : ' is-exploded') + (orbiting.value ? ' is-orbiting' : '')}
            onPointerdown={startOrbit}>
            <div class="rc3-meta" aria-hidden="true">
              <span>{mode.value === 'exploded' ? 'EXPLODED · 7 MODULES' : 'ASSEMBLED · 1 UNIT'}</span>
              <span>PROTOTYPE / 2026</span>
            </div>
            <div class="rc3-floor" aria-hidden="true" />
            <div class="rc3-world" style={{transform: `rotateX(${view.value.x}deg) rotateZ(${view.value.z}deg) scale(calc(var(--rc3-scale) * var(--rc3-mode)))`}}>
              {layers.map(layer => <LayerView key={layer.id}
                layer={layer}
                z={layer.level * spacing}
                active={layer.id === selected.value}
                chooseLayer={choose} />)}
            </div>
            <div class="rc3-ruler" aria-hidden="true">
              <span>7</span><i /><span>1</span>
            </div>
            <p class="rc3-hint">
              {t('拖拽旋转 · 点击图层查看参数', 'Drag to orbit · select a module to inspect')}
            </p>
          </div>

          <aside class="receiver-panel" aria-live="polite">
            <div class="receiver-panel-head">
              <span>{active.code} · {String(layers.length - active.level).padStart(2, '0')} / 07</span>
              <h3>{active.name}</h3>
              <p>{active.role}</p>
            </div>
            <dl class="receiver-specs">
              {active.specs.map(spec => <div key={spec.label}>
                <dt>{spec.label}</dt>
                <dd>{spec.value}</dd>
              </div>)}
            </dl>
            <dl class="receiver-facts">
              <div><dt>{t('模块数', 'Modules')}</dt><dd>7</dd></div>
              <div><dt>{t('装配', 'Assembly')}</dt><dd>{t('垂直堆叠 · 螺栓压紧', 'Vertical stack · bolted')}</dd></div>
              <div><dt>{t('维护', 'Service')}</dt><dd>{t('逐层替换', 'Layer-level replacement')}</dd></div>
              <div><dt>{t('冷却', 'Cooling')}</dt><dd>{t('导热板 + 外壳', 'Thermal plate + shell')}</dd></div>
            </dl>
            <div class="receiver-stack">
              <span class="receiver-stack-title">{t('组合顺序', 'Stack order')}</span>
              <ol>
                {[...layers].reverse().map(layer => <li key={layer.id}>
                  <button type="button" aria-current={layer.id === selected.value ? 'true' : undefined}
                    onClick={() => choose(layer.id)}>
                    <span>{layer.code}</span>
                    <strong>{layer.name}</strong>
                    <i style={{opacity: 0.18 + layer.level * 0.12}} />
                  </button>
                </li>)}
              </ol>
            </div>
          </aside>
        </div>

        <div class="receiver-chain">
          <div class="receiver-chain-head">
            <span>{t('下行信号链', 'Downlink signal chain')}</span>
            <small>{t('脉冲表示从 Ku 下行到定位、授时输出的数据流', 'The pulse traces data from the Ku downlink to position and timing output')}</small>
          </div>
          <div class="receiver-chain-track">
            <i class="receiver-chain-pulse" aria-hidden="true" />
            {chain.map((node, index) => <button key={node.zh} type="button"
              class={node.layer === selected.value ? 'is-active' : undefined}
              onClick={() => choose(node.layer)}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <strong>{t(node.zh, node.en)}</strong>
              <small>{t(node.subZh, node.subEn)}</small>
            </button>)}
          </div>
        </div>

        <p class="receiver-note">
          {t(
            '概念设想，非在售产品。接收 Starlink 下行信号需取得运营商授权并遵守当地频谱与无线电管理规定；图中频段、阵元数和处理能力为目标假设，不代表现网可接收或已实现的性能。',
            'Concept study, not a product. Receiving Starlink downlink signals requires operator authorisation and compliance with local spectrum and radio regulations. Bands, element counts and processing figures are target assumptions, not measured or achieved performance.'
          )}
        </p>
      </section>;
    };
  },
});
