export const SITE_URL = 'https://leopnt.net';
export const SITE_DESCRIPTION = '认识低轨卫星如何连接下一代导航，探索厘米级定位的未来潜力、应用场景与实现路径，并亲眼看见在轨 Starlink 星座。';

export const pageInfo = [
  {path: '/', name: ["首页", "Home"], title: ["LEOPNT · 低轨卫星机会导航", "LEOPNT · Low Earth Orbit Navigation"]},
  {path: '/atlas', name: ["星座图谱", "Atlas"], title: ["星链轨道图谱", "Starlink Orbit Atlas"]},
  {path: '/console', name: ["三维轨道", "3D Orbits"], title: ["星座控制台", "Orbit Console"]},
  {path: '/opportunities', name: ["机会分析", "Opportunities"], title: ["机会窗口分析", "Opportunity Window Analysis"]},
  {path: '/guide', name: ["导航指南", "Guide"], title: ["认识低轨导航", "Guide to LEO Navigation"]},
  {path: '/technology', name: ["应用场景", "Applications"], title: ["应用与未来", "Applications and Outlook"]},
  {path: '/docs', name: ["开发文档", "Docs"], title: ["开发者文档", "Developer Documentation"]},
  {path: '/pitch', name: ["路演", "Pitch"], title: ["LEO-PNT 路演", "LEO-PNT Pitch"]},
] as const;

export function pageTitle(path: string) {
  const page = pageInfo.find(item => item.path === path);
  return path === '/' ? pageInfo[0].title[0] : (page?.title[0] ?? '找不到这个页面') + ' | LEOPNT';
}
