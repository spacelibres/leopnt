'use client';

import {useState} from 'react';
import {useLanguage} from '@/lib/i18n';
import './receiver-concept.css';

type LayerId = 'aperture' | 'rf' | 'sampling' | 'dsp' | 'compute' | 'power' | 'structure';
type Mode = 'assembled' | 'exploded';

type Layer = {
  id: LayerId;
  level: number;
  code: string;
  name: string;
  role: string;
  specs: {label: string; value: string}[];
};

const FACE = '-230,-18 230,-18 290,-42 -170,-42';
const FRONT = '-230,-18 230,-18 230,12 -230,12';
const SIDE = '230,-18 290,-42 290,-12 230,12';
const SPACING: Record<Mode, number> = {assembled: 30, exploded: 78};
const ORIGIN: Record<Mode, number> = {assembled: 250, exploded: 150};
const STAGE_W = 680;
const STAGE_H = 700;
const CX = 330;

function local(u: number, v: number): [number, number] {
  return [CX + u * 230 + v * 60, -18 - v * 24];
}

function quad(u: number, v: number, su: number, sv: number) {
  return [
    local(u - su, v - sv),
    local(u + su, v - sv),
    local(u + su, v + sv),
    local(u - su, v + sv),
  ].map(([x, y]) => `${x},${y}`).join(' ');
}

function ApertureFace({selected}: {selected: boolean}) {
  const rows = 5;
  const cols = 11;
  const elements: {x: number; y: number; key: string; hero: boolean}[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const u = -0.84 + (col / (cols - 1)) * 1.68;
      const v = 0.14 + (row / (rows - 1)) * 0.72;
      const [x, y] = local(u, v);
      elements.push({x, y, key: `${row}-${col}`, hero: row === 2 && col === 5});
    }
  }
  return <g className="rc-ink">
    {Array.from({length: rows}, (_, row) => {
      const v = 0.14 + (row / (rows - 1)) * 0.72;
      const [x1, y1] = local(-0.9, v);
      const [x2, y2] = local(0.9, v);
      return <line key={'feed-' + row} x1={x1} y1={y1} x2={x2} y2={y2} className="rc-feed" />;
    })}
    {elements.map(({x, y, key, hero}) => <circle key={key} cx={x} cy={y} r={hero && selected ? 4.2 : 2.8}
      className={hero ? 'rc-array-hero' : 'rc-array-element'} />)}
    <path className="rc-array-beam" d={`M${CX - 54} ${local(0, 0.52)[1]} A56 17 0 0 0 ${CX + 54} ${local(0, 0.52)[1]}`} />
  </g>;
}

function RfFace() {
  const modules: {points: string; key: string}[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 7; col++) {
      const u = -0.72 + (col / 6) * 1.44;
      const v = 0.24 + (row / 2) * 0.5;
      modules.push({points: quad(u, v, 0.055, 0.075), key: `${row}-${col}`});
    }
  }
  return <g className="rc-ink">
    {modules.map(({points, key}, index) => <polygon key={key} points={points}
      className={index % 3 === 0 ? 'rc-module rc-module-hot' : 'rc-module'} />)}
    <path className="rc-trace" d={`M${local(-0.86, 0.92)[0]} ${local(-0.86, 0.92)[1]} L${local(0.86, 0.92)[0]} ${local(0.86, 0.92)[1]}`} />
  </g>;
}

function SamplingFace() {
  const cells: {points: string; key: string; hot: boolean}[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 8; col++) {
      const u = -0.78 + (col / 7) * 1.56;
      const v = 0.2 + (row / 3) * 0.58;
      cells.push({points: quad(u, v, 0.038, 0.06), key: `${row}-${col}`, hot: (row + col) % 4 === 0});
    }
  }
  return <g className="rc-ink">
    {cells.map(({points, key, hot}) => <polygon key={key} points={points}
      className={hot ? 'rc-module rc-module-hot' : 'rc-module'} />)}
    <path className="rc-trace" d={`M${local(0, 0.08)[0]} ${local(0, 0.08)[1]} L${local(0, 0.92)[0]} ${local(0, 0.92)[1]}`} />
  </g>;
}

function DspFace() {
  const [cx, cy] = local(0.02, 0.5);
  return <g className="rc-ink">
    <polygon points={quad(0.02, 0.5, 0.22, 0.23)} className="rc-chip" />
    <polygon points={quad(0.02, 0.5, 0.14, 0.15)} className="rc-chip-core" />
    {[-0.6, 0.62].map((u, index) => <polygon key={index} points={quad(u, 0.5, 0.09, 0.16)} className="rc-chip-small" />)}
    {Array.from({length: 7}, (_, index) => {
      const y = cy - 34 + index * 11;
      return <g key={index}>
        <line x1={cx - 50} y1={y} x2={cx - 40} y2={y} className="rc-pin" />
        <line x1={cx + 40} y1={y} x2={cx + 50} y2={y} className="rc-pin" />
      </g>;
    })}
  </g>;
}

function ComputeFace() {
  return <g className="rc-ink">
    <polygon points={quad(-0.16, 0.48, 0.18, 0.22)} className="rc-chip" />
    <polygon points={quad(-0.16, 0.48, 0.09, 0.1)} className="rc-chip-core" />
    <polygon points={quad(0.28, 0.42, 0.1, 0.13)} className="rc-chip-small" />
    <polygon points={quad(0.5, 0.6, 0.06, 0.1)} className="rc-chip-small" />
    {[
      [-0.42, 0.25, 0.2, 0.72],
      [0.05, 0.74, 0.64, 0.8],
    ].map(([u1, v1, u2, v2], index) => <line key={index}
      x1={local(u1, v1)[0]} y1={local(u1, v1)[1]}
      x2={local(u2, v2)[0]} y2={local(u2, v2)[1]} className="rc-trace" />)}
  </g>;
}

function PowerFace() {
  const parts: {points: string; key: string}[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 7; col++) {
      parts.push({points: quad(-0.78 + col * 0.13, 0.3 + row * 0.26, 0.04, 0.055), key: `${row}-${col}`});
    }
  }
  const [ox, oy] = local(0.5, 0.55);
  return <g className="rc-ink">
    {parts.map(({points, key}) => <polygon key={key} points={points} className="rc-module" />)}
    <circle cx={ox} cy={oy} r={11} className="rc-clock" />
    <circle cx={ox} cy={oy} r={5} className="rc-clock-core" />
    <path className="rc-trace" d={`M${local(-0.9, 0.75)[0]} ${local(-0.9, 0.75)[1]} L${local(0.9, 0.75)[0]} ${local(0.9, 0.75)[1]}`} />
  </g>;
}

function StructureFace() {
  return <g className="rc-ink">
    {[[-0.84, 0.16], [0.84, 0.16], [-0.84, 0.84], [0.84, 0.84]].map(([u, v], index) => {
      const [x, y] = local(u, v);
      return <g key={index}>
        <circle cx={x} cy={y} r={4.4} className="rc-screw" />
        <circle cx={x} cy={y} r={1.6} className="rc-screw-core" />
      </g>;
    })}
    <polygon points={quad(0, 0.1, 0.12, 0.07)} className="rc-connector" />
    {Array.from({length: 7}, (_, index) => {
      const u = -0.55 + index * 0.14;
      const [x1, y1] = local(u, 0.32);
      const [x2, y2] = local(u, 0.9);
      return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} className="rc-vent" />;
    })}
  </g>;
}

function LayerFace({id, selected}: {id: LayerId; selected: boolean}) {
  switch (id) {
    case 'aperture': return <ApertureFace selected={selected} />;
    case 'rf': return <RfFace />;
    case 'sampling': return <SamplingFace />;
    case 'dsp': return <DspFace />;
    case 'compute': return <ComputeFace />;
    case 'power': return <PowerFace />;
    case 'structure': return <StructureFace />;
  }
}

export function ReceiverConcept() {
  const {t} = useLanguage();
  const [mode, setMode] = useState<Mode>('exploded');
  const [selected, setSelected] = useState<LayerId>('aperture');

  const layers: Layer[] = [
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

  const chain: {zh: string; en: string; subZh: string; subEn: string; layer: LayerId}[] = [
    {zh: 'Ku 下行', en: 'Ku downlink', subZh: '10.7–12.7 GHz', subEn: '10.7–12.7 GHz', layer: 'aperture'},
    {zh: '阵面', en: 'Aperture', subZh: '双极化阵列', subEn: 'Dual-pol array', layer: 'aperture'},
    {zh: '射频前端', en: 'RF front-end', subZh: 'LNA · 滤波', subEn: 'LNA · filter', layer: 'rf'},
    {zh: 'ADC / DBF', en: 'ADC / DBF', subZh: '高速采样 · 波束', subEn: 'Sampling · beams', layer: 'sampling'},
    {zh: '信道化', en: 'Channelizer', subZh: '捕获 · 跟踪', subEn: 'Acquire · track', layer: 'dsp'},
    {zh: '测量解算', en: 'Measurement', subZh: '多普勒 · 码相位', subEn: 'Doppler · code', layer: 'compute'},
    {zh: 'PVT · 授时', en: 'PVT · timing', subZh: '1PPS · 完好性', subEn: '1PPS · integrity', layer: 'power'},
  ];

  const active = layers.find(layer => layer.id === selected) ?? layers[layers.length - 1];
  const spacing = SPACING[mode];
  const origin = ORIGIN[mode];
  const topY = origin;
  const satelliteY = 48;
  const beamEnd = topY - 28;

  function choose(layer: LayerId) {
    setSelected(layer);
  }

  return <section className="receiver-concept" id="receiver" aria-labelledby="receiver-title">
    <header className="receiver-head">
      <div>
        <span className="receiver-kicker">
          <i /> {t('原型接收机 · 概念设计', 'Prototype receiver · concept design')}
        </span>
        <h2 id="receiver-title">
          {t('从天线的形态，', 'From aperture form')}<br />{' '}
          {t('到高速信号链。', 'to a high-speed signal chain.')}
        </h2>
        <p>
          {t(
            '一套可以分层展开、也能装配成一体的接收机设计体：孔径、射频、采样、实时处理、解算、电源时钟与结构逐层叠加，每一层都对应下行信号链上的一段。',
            'A receiver design body that can be exploded into layers or assembled as one unit. Aperture, RF, sampling, real-time processing, navigation, power/timing and structure stack together, each mapping to a segment of the downlink chain.'
          )}
        </p>
      </div>
      <div className="receiver-modes" role="group" aria-label={t('接收机视图', 'Receiver view')}>
        <button type="button" aria-pressed={mode === 'assembled'} onClick={() => setMode('assembled')}>
          {t('整机装配', 'Assembled')}
        </button>
        <button type="button" aria-pressed={mode === 'exploded'} onClick={() => setMode('exploded')}>
          {t('分层展开', 'Exploded')}
        </button>
      </div>
    </header>

    <div className="receiver-body">
      <div className={'receiver-stage' + (mode === 'assembled' ? ' is-assembled' : '')}>
        <div className="receiver-stage-meta" aria-hidden="true">
          <span>{mode === 'exploded' ? 'EXPLODED · 7 LAYERS' : 'ASSEMBLED · 1 UNIT'}</span>
          <span>PROTOTYPE / 2026</span>
        </div>
        <svg viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} role="img"
          aria-label={t('原型接收机的七层剖分示意', 'Seven-layer exploded view of the prototype receiver')}>
          <defs>
            <linearGradient id="rc-beam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--palette-primary)" stopOpacity=".34" />
              <stop offset="1" stopColor="var(--palette-primary)" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="rc-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="var(--palette-primary)" stopOpacity=".14" />
              <stop offset="1" stopColor="var(--palette-primary)" stopOpacity="0" />
            </radialGradient>
          </defs>
          <g className="receiver-grid" aria-hidden="true">
            {Array.from({length: 11}, (_, index) => <line key={'v' + index} x1={index * 68} y1={40} x2={index * 68} y2={640} />)}
            {Array.from({length: 9}, (_, index) => <line key={'h' + index} x1={40} y1={40 + index * 75} x2={640} y2={40 + index * 75} />)}
          </g>
          <ellipse cx={CX + 30} cy={topY + 6 * spacing + 36} rx={260} ry={42} fill="url(#rc-glow)" aria-hidden="true" />
          <g className="receiver-downlink" aria-hidden="true">
            <path d={`M${CX + 78} ${satelliteY + 18} L${CX - 112} ${beamEnd} L${CX + 112} ${beamEnd} Z`} fill="url(#rc-beam)" />
            {[-56, 0, 56].map((offset, index) => <path key={index}
              d={`M${CX + 214 + offset * 0.25} ${satelliteY + 5} Q${CX + 120 + offset} ${satelliteY + 70} ${CX + offset * 0.18} ${beamEnd}`}
              className="receiver-ray" style={{animationDelay: `${index * 0.4}s`}} />)}
            <g transform={`translate(${CX + 218} ${satelliteY - 8})`} className="receiver-sat">
              <rect x="-7" y="-5" width="14" height="10" rx="1" />
              <rect x="-30" y="-4" width="16" height="8" rx="1" />
              <rect x="14" y="-4" width="16" height="8" rx="1" />
              <line x1="-14" y1="0" x2="-7" y2="0" />
              <line x1="7" y1="0" x2="14" y2="0" />
            </g>
            <text x={CX + 218} y={satelliteY + 24} textAnchor="middle" className="receiver-ray-label">KU DOWNLINK · CONCEPT</text>
          </g>

          {layers.map(layer => {
            const offset = origin + (6 - layer.level) * spacing;
            const isActive = layer.id === selected;
            return <g key={layer.id}
              className={'receiver-layer' + (isActive ? ' is-active' : '')}
              style={{transform: `translateY(${offset}px)`}}
              role="button" tabIndex={0}
              aria-label={`${layer.code} ${layer.name}`}
              onClick={() => choose(layer.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  choose(layer.id);
                }
              }}>
              <defs>
                <clipPath id={`rc-face-${layer.id}`}>
                  <polygon points={`${FACE}`} transform={`translate(${CX} 0)`} />
                </clipPath>
              </defs>
              <polygon points={`${FACE}`} transform={`translate(${CX} 14)`} className="receiver-shadow" />
              <polygon points={FRONT} transform={`translate(${CX} 0)`} className="receiver-side" />
              <polygon points={SIDE} transform={`translate(${CX} 0)`} className="receiver-side receiver-side-right" />
              <polygon points={`${FACE}`} transform={`translate(${CX} 0)`} className="receiver-top" />
              <g clipPath={`url(#rc-face-${layer.id})`}
                transform={`translate(0 0)`} className="receiver-ink-wrap">
                <LayerFace id={layer.id} selected={isActive} />
              </g>
              <polygon points={`${FACE}`} transform={`translate(${CX} 0)`} className="receiver-outline" />
              <g className="receiver-level-tag" aria-hidden="true">
                <text x={62} y={-14}>{layer.code}</text>
                <line x1={78} y1={-18} x2={CX - 226} y2={-18} />
              </g>
            </g>;
          })}
        </svg>
        <p className="receiver-stage-hint">{t('点击任意一层查看设计参数；切换模式观察装配关系。', 'Select a layer to inspect it; switch modes to compare assembly.')}</p>
      </div>

      <aside className="receiver-panel" aria-live="polite">
        <div className="receiver-panel-head">
          <span>{active.code} · {String(layers.length - active.level).padStart(2, '0')} / 07</span>
          <h3>{active.name}</h3>
          <p>{active.role}</p>
        </div>
        <dl className="receiver-specs">
          {active.specs.map(spec => <div key={spec.label}>
            <dt>{spec.label}</dt>
            <dd>{spec.value}</dd>
          </div>)}
        </dl>
        <div className="receiver-stack">
          <span className="receiver-stack-title">{t('组合顺序', 'Stack order')}</span>
          <ol>
            {[...layers].reverse().map(layer => <li key={layer.id}>
              <button type="button" aria-current={layer.id === selected ? 'true' : undefined}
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

    <div className="receiver-chain">
      <div className="receiver-chain-head">
        <span>{t('下行信号链', 'Downlink signal chain')}</span>
        <small>{t('脉冲表示从 Ku 下行到定位、授时输出的数据流', 'The pulse traces data from the Ku downlink to position and timing output')}</small>
      </div>
      <div className="receiver-chain-track">
        <i className="receiver-chain-pulse" aria-hidden="true" />
        {chain.map((node, index) => <button key={node.zh} type="button"
          className={node.layer === selected ? 'is-active' : undefined}
          onClick={() => choose(node.layer)}>
          <span>{String(index + 1).padStart(2, '0')}</span>
          <strong>{t(node.zh, node.en)}</strong>
          <small>{t(node.subZh, node.subEn)}</small>
        </button>)}
      </div>
    </div>

    <p className="receiver-note">
      {t(
        '概念设想，非在售产品。接收 Starlink 下行信号需取得运营商授权并遵守当地频谱与无线电管理规定；图中频段、阵元数和处理能力为目标假设，不代表现网可接收或已实现的性能。',
        'Concept study, not a product. Receiving Starlink downlink signals requires operator authorisation and compliance with local spectrum and radio regulations. Bands, element counts and processing figures are target assumptions, not measured or achieved performance.'
      )}
    </p>
  </section>;
}
