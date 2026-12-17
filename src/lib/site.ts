export const SITE_URL = 'https://leopnt.net';
export const SITE_DESCRIPTION = '认识低轨卫星如何连接下一代导航，探索厘米级定位的未来潜力、应用场景与实现路径，并亲眼看见在轨 Starlink 星座。';

export const pageInfo = [
  {
    path: '/', name: ["首页", "Home"], title: ["LEOPNT · 低轨卫星机会导航", "LEOPNT · Low Earth Orbit Navigation"],
    description: [SITE_DESCRIPTION, 'Discover how low Earth orbit satellites connect the next generation of navigation, explore the potential of centimetre-level positioning, its applications and path to deployment, and view the live Starlink constellation.'],
  },
  {
    path: '/atlas', name: ["星座图谱", "Atlas"], title: ["星链轨道图谱", "Starlink Orbit Atlas"],
    description: ['按轨道倾角分组浏览 Starlink 星座图谱，下钻到轨道组、单颗卫星与三维轨道控制台。', 'Explore the Starlink constellation by orbital inclination and drill down from groups to individual satellites and the orbit console.'],
  },
  {
    path: '/console', name: ["三维轨道", "3D Orbits"], title: ["星座控制台", "Orbit Console"],
    description: ['星座控制台：查看实时 Starlink 卫星位置、轨道、过境窗口与地面站观测几何。', 'Orbit console for live Starlink satellite positions, tracks, pass windows and ground-station geometry.'],
  },
  {
    path: '/opportunities', name: ["机会分析", "Opportunities"], title: ["机会窗口分析", "Opportunity Window Analysis"],
    description: ['选择观测站与时间范围，计算 Starlink 可见窗口、峰值仰角、斜距、多普勒与几何精度（GDOP/PDOP）。', 'Analyse Starlink pass windows, peak elevation, slant range, Doppler and geometry (GDOP/PDOP) for a ground station and time range.'],
  },
  {
    path: '/guide', name: ["导航指南", "Guide"], title: ["认识低轨导航", "Guide to LEO Navigation"],
    description: ['低轨导航指南：了解低轨卫星如何补充北斗和 GPS，以及厘米级定位的含义、条件与边界。', 'A guide to low-orbit navigation: how LEO satellites complement BeiDou and GPS, what centimetre-level positioning means, and its conditions and limits.'],
  },
  {
    path: '/technology', name: ["应用场景", "Applications"], title: ["应用与未来", "Applications and Outlook"],
    description: ['探索低轨导航在智能出行、农业、机器人与测绘中的应用，查看原型接收机分层设计与下行信号链。', 'Explore low-orbit navigation applications in transport, agriculture, robotics and surveying, plus the prototype receiver breakdown and downlink signal chain.'],
  },
  {
    path: '/docs', name: ["开发文档", "Docs"], title: ["开发者文档", "Developer Documentation"],
    description: ['LEOPNT 开发者文档：本地 Starlink 星历、API 端点、计算参数、返回字段与模型限制。', 'LEOPNT developer documentation: local Starlink catalog, API endpoints, analysis parameters, response fields and model limits.'],
  },
  {
    path: '/research', name: ['研究与报道', 'Research'], title: ['低轨导航研究与报道', 'LEO Navigation Research & News'],
    description: ['持续收录全球低轨导航论文与行业报道，浏览研究摘要、原始来源、作者和公开PDF，跟踪LEO-PNT的最新进展。', 'Explore LEO-PNT research papers and news, with abstracts, authors, original sources and public PDFs, collected daily.'],
  },
  {
    path: '/pitch', name: ["路演", "Pitch"], title: ["开源项目融资交流", "Open-source Funding Presentation"],
    description: ['LEOPNT 开源项目融资交流：客户需求、开放产品、服务模式、验证目标与资金用途。', 'LEOPNT open-source funding presentation: customer needs, open products, services, milestones and use of funds.'],
  },
] as const;

export function pageTitle(path: string) {
  const page = pageInfo.find(item => item.path === path);
  return path === '/' ? pageInfo[0].title[0] : (page?.title[0] ?? '找不到这个页面') + ' | LEOPNT';
}

export function pageDescription(path: string) {
  return pageInfo.find(item => item.path === path)?.description[0] ?? SITE_DESCRIPTION;
}
