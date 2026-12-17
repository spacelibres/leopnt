import type {LucideIcon} from '@lucide/vue';
import {
  BookOpen, Bot, Building2, Car, Clock3, Cpu,
  Gauge, Globe2, Handshake, LineChart, Satellite, Server, Target,
  Tractor, Users, Wallet, Workflow, Search,
} from '@lucide/vue';

export type PitchAct = 'context' | 'technology' | 'market' | 'future';
export type PitchVisual = 'earth' | 'swarm' | 'signal' | 'orbit' | 'market' | 'grid' | 'risk' | 'vision';
export type PitchLayout = 'cover' | 'statement' | 'metrics' | 'cards' | 'flow' | 'market' | 'timeline' | 'competition' | 'closing' | 'appendix';
export type PitchMetric = {value: string; label: string; note?: string};
export type PitchCard = {icon?: LucideIcon; title: string; text: string; tag?: string};
export type PitchStep = {label: string; title: string; text: string};
export type PitchSlide = {
  id: string;
  act: PitchAct;
  kicker: string;
  title: string;
  subtitle?: string;
  layout: PitchLayout;
  visual: PitchVisual;
  metrics?: PitchMetric[];
  cards?: PitchCard[];
  steps?: PitchStep[];
  bars?: {label: string; value: number; note: string}[];
  bullets?: string[];
  note?: string;
  actions?: {label: string; href: string}[];
};

/** Open-source investor / funding presentation: evidence and plans are distinguished. */
export const pitchSlides: PitchSlide[] = [
  {id:'cover',act:'context',kicker:'LEOPNT · 开源项目融资交流',layout:'cover',visual:'earth',
    title:'让可靠的位置，\n成为每一次行动的底气。',
    subtitle:'面向低轨导航的新机会，以开放的数据、工具与协作，推动更可靠的位置服务。',
    metrics:[{value:'开放',label:'核心项目持续开源'},{value:'实用',label:'从行业场景出发'},{value:'可信',label:'让验证过程可追溯'}],
    note:'LEOPNT · 低轨卫星机会导航 · leopnt.net'},
  {id:'customer-problem',act:'context',kicker:'客户痛点',layout:'cards',visual:'signal',
    title:'当位置不可靠，\n业务就要为它付出代价。',
    subtitle:'依靠车辆、机器人和无人机作业的企业，需要减少等待、返工和人工接管。',
    cards:[{icon:Clock3,title:'作业被打断',text:'设备需要连续工作，短暂失去定位也可能打乱任务安排。'},
      {icon:Wallet,title:'验证成本高',text:'不同设备与场景反复测试，客户很难提前判断方案是否适合。'},
      {icon:Users,title:'选择越来越复杂',text:'新卫星、新设备与新服务不断出现，企业需要清楚、可信的选择依据。'}]},
  {id:'why-now',act:'context',kicker:'为什么是现在',layout:'cards',visual:'orbit',
    title:'新的卫星能力，\n正在遇见新的行业需求。',
    subtitle:'低轨导航正在被科研机构和商业企业持续探索，产业需要把新能力转化成具体应用。',
    cards:[{icon:Satellite,title:'供给在变化',text:'新的低轨卫星与导航项目，为位置服务带来更多选择。'},
      {icon:Bot,title:'需求更具体',text:'自动化作业更关心位置是否稳定、成本是否可接受、部署是否方便。'},
      {icon:Handshake,title:'连接仍有空间',text:'从研究成果到行业采用，需要产品、试点和合作伙伴共同推进。'}],
    note:'机会判断以公开进展与客户验证为依据。'},
  {id:'our-position',act:'context',kicker:'我们的切入点',layout:'statement',visual:'vision',
    title:'从帮助客户选对方案开始，\n走向更可靠的位置服务。',
    subtitle:'LEOPNT 先把分散的数据、研究与应用机会整理成可使用的产品，再与行业伙伴验证实际价值。',
    note:'当前已上线研究与评估平台；实际定位服务仍需接入设备并完成验证。'},
  {id:'open-source',act:'technology',kicker:'开源是长期原则',layout:'cards',visual:'grid',
    title:'让项目持续开放，\n让价值在使用中生长。',
    subtitle:'我们以开源组织推进项目，不以核心项目闭源作为融资或收入的前提。',
    cards:[{icon:BookOpen,title:'核心项目持续开源',text:'让使用者能够理解、检查和参与改进，降低对单一供应方的依赖。'},
      {icon:Users,title:'鼓励共同建设',text:'通过公开反馈、贡献和验证，让不同场景的经验积累到项目中。'},
      {icon:Handshake,title:'服务创造收入',text:'计划围绕托管、实施支持和联合验证提供服务，不以购买服务作为获取核心代码的前提。'}]},
  {id:'product',act:'technology',kicker:'产品价值',layout:'flow',visual:'grid',
    title:'让客户更早看清机会，\n更有把握地开始验证。',
    subtitle:'从“这项新能力与我有关吗”，到“值得在哪个场景投入试点”。',
    steps:[{label:'01',title:'看懂进展',text:'集中全球研究和行业报道，减少信息搜集与比较时间。'},
      {label:'02',title:'评估场景',text:'结合地点与任务时间，了解卫星的使用机会。'},
      {label:'03',title:'共同验证',text:'与设备和行业伙伴测试，用实际结果决定下一步投入。'}]},
  {id:'progress',act:'technology',kicker:'已完成的产品基础',layout:'cards',visual:'earth',
    title:'产品已经上线。\n下一步，要走进真实业务。',
    subtitle:'现有能力可以直接演示，商业价值将通过客户使用与试点结果验证。',
    cards:[{icon:Globe2,tag:'已上线',title:'星座观察与任务评估',text:'查看真实星链卫星数据，分析不同地点与时间的使用机会。'},
      {icon:BookOpen,tag:'已上线',title:'全球研究与报道频道',text:'每天自动补充公开资料，提供22种语言的标题与简介。'},
      {icon:Handshake,tag:'下一阶段',title:'真实设备与行业试点',text:'寻找适合共同验证的伙伴，建立可比较、可复查的测试结果。'}],
    note:'现有平台展示数据与评估能力；厘米级定位仍属于需要验证的后续方向。'},
  {id:'customer-value',act:'technology',kicker:'客户为什么愿意尝试',layout:'cards',visual:'signal',
    title:'少一些盲目投入，\n多一些有依据的选择。',
    subtitle:'产品要围绕可衡量的业务结果设计。',
    cards:[{icon:Search,title:'减少搜集与比较时间',text:'用统一入口了解研究与方案，让讨论从同一份资料开始。'},
      {icon:Target,title:'降低试点的不确定性',text:'提前约定场景、指标和测试方法，让验证有明确目标。'},
      {icon:Workflow,title:'为后续部署做准备',text:'把设备、服务和行业需求放到同一条验证流程中。'}],
    note:'这些是需要通过客户试点验证的价值主张，尚不代表已实现的节省或收益。'},
  {id:'first-customers',act:'market',kicker:'先服务谁',layout:'cards',visual:'market',
    title:'先找到会共同验证的客户，\n再扩大应用范围。',
    subtitle:'优先接触终端设备厂商和行业方案商，围绕一个明确场景开展合作。',
    cards:[{icon:Cpu,title:'设备厂商',text:'关注新能力能否被现有产品采用，以及接入和维护成本。'},
      {icon:Building2,title:'行业方案商',text:'关注现场效果是否改善，以及能否稳定交付给自己的客户。'},
      {icon:Users,title:'共同试点的企业用户',text:'提供真实作业需求，用测试结果判断是否值得持续采购。'}],
    note:'目标客户画像，不代表已签约客户或已达成合作。'},
  {id:'applications',act:'market',kicker:'从具体场景创造价值',layout:'cards',visual:'market',
    title:'先把一个场景做扎实，\n再复制到更多设备。',
    subtitle:'初期围绕可安排测试、可对比结果的作业场景筛选试点。',
    cards:[{icon:Tractor,title:'农机与园区设备',text:'观察作业连续性、重复作业效果和人工干预次数。'},
      {icon:Bot,title:'机器人与无人机',text:'观察复杂环境中的位置稳定性和任务完成情况。'},
      {icon:Car,title:'车辆与更广泛应用',text:'在验证基础上拓展；涉及安全的应用需要额外测试与准入。'}],
    note:'从一个明确场景开始，以客户需求、测试条件和资源投入确定优先级。'},
  {id:'business-model',act:'market',kicker:'开源如何持续发展',layout:'cards',visual:'grid',
    title:'核心项目保持开放，\n围绕使用价值提供服务。',
    subtitle:'拟验证的收入路径：客户为省心使用、顺利交付和实际效果付费。',
    cards:[{icon:Server,title:'托管与持续服务',text:'为希望减少自建维护工作的客户，探索托管、订阅和持续支持。'},
      {icon:Workflow,title:'实施与联合试点',text:'按具体场景提供接入、培训和测试支持，约定成果与验收。'},
      {icon:Handshake,title:'生态合作与资助',text:'探索机构资助、项目赞助及联合研发，支持公共能力持续维护。'}],
    note:'以上为拟验证路径；不以核心代码闭源换取收入。定价、收入与续费仍需验证。'},
  {id:'market-entry',act:'market',kicker:'市场怎么做实',layout:'flow',visual:'market',
    title:'从真实需求出发，\n一步步找到可持续的市场。',
    subtitle:'先建立目标客户清单，理解采购流程、替代方案和服务预算。',
    steps:[{label:'识别需求',title:'找到具体使用方',text:'确认谁使用、谁决策、谁付款，以及当前方案的不足。'},
      {label:'验证付费',title:'从小范围合作开始',text:'通过访谈和付费试点，检验服务是否值得采购。'},
      {label:'检验复制',title:'以交付结果决定扩张',text:'根据使用、交付成本及复购情况，再评估增长空间。'}],
    note:'市场测算将以目标客户、实际预算与验证后的单客收入为依据。'},
  {id:'competition',act:'market',kicker:'我们如何参与竞争',layout:'cards',visual:'swarm',
    title:'把卫星的新能力，\n连接到行业的实际需求。',
    subtitle:'从开放的应用评估与服务切入，与导航、设备和行业伙伴寻找互补价值。',
    cards:[{icon:Globe2,title:'尊重既有方案的基础',text:'成熟导航服务已有交付与客户基础，我们需要证明自己的补充价值。'},
      {icon:Satellite,title:'连接设备与应用伙伴',text:'围绕真实需求共同验证，明确双方提供的能力与交付责任。'},
      {icon:Target,title:'积累可持续的优势',text:'持续建设场景经验、验证方法、服务质量和协作网络。'}],
    note:'以开放协作降低采用门槛，以可靠服务积累长期优势。'},
  {id:'roadmap',act:'future',kicker:'下一阶段目标',layout:'timeline',visual:'orbit',
    title:'以愿意使用的客户，\n和可复查的结果检验进展。',
    subtitle:'先验证需求，再完成交付，最后判断是否值得复制。',
    steps:[{label:'需求验证',title:'确定首个试点',text:'确认采购方、应用场景和双方认可的成功标准。'},
      {label:'产品验证',title:'完成现场对比',text:'记录任务效果、使用成本及未解决的问题，积累可公开的验证方法。'},
      {label:'商业验证',title:'争取持续采用',text:'以付费、验收、复购或续约结果，决定是否扩大投入。'}],
    note:'阶段目标不代表已签合同；时间与预算结合实际资金和试点条件确定。'},
  {id:'funding',act:'future',kicker:'资金支持什么',layout:'cards',visual:'vision',
    title:'让资金转化为\n开放项目可持续的进展。',
    subtitle:'优先投入产品完善、真实场景验证与长期维护。',
    cards:[{icon:BookOpen,title:'开源产品与维护',text:'完善使用体验、文档、数据质量和贡献流程，降低采用门槛。'},
      {icon:Target,title:'设备与现场验证',text:'支持选定场景的设备接入、合作测试和可复查的对比结果。'},
      {icon:Handshake,title:'客户与生态连接',text:'验证需求与采购路径，推进试点合作和伙伴支持。'}],
    note:'融资或资助的规模、周期与安排，将以确认后的公开方案披露。'},
  {id:'risks',act:'future',kicker:'关键问题与应对',layout:'cards',visual:'risk',
    title:'提前验证关键问题，\n让每一步投入更有依据。',
    subtitle:'围绕客户、交付和合作条件推进，避免过早承诺未经验证的服务。',
    cards:[{icon:Wallet,title:'客户是否愿意付费',text:'先做需求访谈和小范围试点，再决定服务扩张。'},
      {icon:Gauge,title:'效果是否经得起对比',text:'使用真实设备与约定场景，记录效果和适用边界。'},
      {icon:Handshake,title:'是否可以持续交付',text:'核实数据、设备、使用授权及合作条件，再确认服务范围。'}]},
  {id:'evidence',act:'future',kicker:'可查看的产品与依据',layout:'cards',visual:'earth',
    title:'从可以打开的产品，\n走向可以复查的结果。',
    subtitle:'现阶段可直接查看产品与公开研究，后续以试点记录补充采用证据。',
    cards:[{icon:Globe2,title:'产品演示',text:'网站提供星座观察、任务机会评估和研究频道，可直接体验。'},
      {icon:BookOpen,title:'行业来源',text:'ESA Celeste、Xona Pulsar等公开材料提供背景，不代表与LEOPNT存在合作。'},
      {icon:Target,title:'下一步证据',text:'客户反馈、测试对比、验收记录与持续采购，将成为判断依据。'}],
    note:'来源：esa.int/Celeste、xonaspace.com/pulsar；其他机构的成果不等于LEOPNT已交付的能力。'},
  {id:'closing',act:'future',kicker:'一起把下一步做实',layout:'closing',visual:'vision',
    title:'让低轨导航的可能，\n成为更多人用得上的产品。',
    subtitle:'欢迎投资、资助与行业合作，共同推进开放验证和可持续服务。',
    actions:[{label:'查看已上线产品',href:'/atlas'},{label:'浏览研究与报道',href:'/research'},{label:'GitHub',href:'https://github.com/spacelibres/leopnt'}],
    note:'LEOPNT · 核心项目持续开源 · leopnt.net'},
];
