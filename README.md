# LEOPNT · 低轨卫星机会导航

工程内的每日文献/报道采集见 [运行说明](docs/research-collection.md)，首批离线 PDF 和引用索引见 [研究文献库](research/leopnt/README.md)。VPS 定时器每天北京时间09:00启动采集，不依赖Codex；失败15分钟后补采，安装与更新使用 `bash deploy/install-research.sh`。

中文 Vue 3 + Vite + TypeScript + Canvas 2D 网站，正式域名为 https://leopnt.net 。首页以可交互的 Starlink 地球介绍低轨导航、厘米级定位的实现路径与应用场景。独立星座图谱可从轨道倾角分组下钻到单颗卫星，再进入三维轨道控制台。科普指南介绍低轨导航、厘米级定位的研究潜力和应用场景。观测工具使用 SGP4 进行轨道传播与几何分析。

## 运行

Node.js ≥22.19，推荐 Node.js 24。

```powershell
npm ci
npm run dev
```

打开 http://localhost:3000 。Vue Router 管理页面导航，Vite 开发服务同时提供本地 API。

运行 `npm run build` 后，前端产物位于 `dist/client/`。`npm start` 启动 Node 服务，提供静态文件、页面直达和 API。默认监听所有网卡的 3000 端口，可用 `HOST`、`PORT` 环境变量调整。

## 真实数据接入

主源：[CelesTrak Starlink GP CSV](https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=csv)。CelesTrak 的 2026 年使用政策说明传统 TLE 下载停止，六位编号应使用现代格式，因此在线同步使用 OMM 字段，原生保留六位 NORAD 编号，仍支持真实 TLE 文件导入。

生产服务入口 `server/index.ts` 和 Vite 中间件 `server/vite.ts` 在启动时检查本地目录，并按 CelesTrak 要求的两小时最短间隔自动同步官方 GP 数据。页面和 API 请求只读取本地缓存，不会在请求过程中触发下载。主源错误时可自动使用 [findstarlink 的 CelesTrak SupGP 镜像](https://github.com/findstarlink/data)，完整性以镜像内容为准，不能保证与 GP 主源同一时刻完全一致。API 和导出保留实际来源、目录指纹、获取时间、历元与源警告。页面不再显示常驻数据状态栏。

随附 `data/starlink-snapshot.json` 为 2026-11-25 实际下载的 OMM JSON 快照：**11,196 颗 Starlink，含 606 个六位 NORAD 编号**。来源为 `https://data.findstarlink.com/celestrak.json`，原始内容 SHA-256 前16位 `e09f11e18570cf40`。获取时间 2026-11-25 11:51:35 UTC，历元范围 2026-11-24 01:12:41 UTC～2026-11-25 06:01:42 UTC。当时 CelesTrak GP 主源返回 HTTP503，未伪称直接主源下载。

```powershell
# 手动立即同步（相邻下载至少间隔两小时）；后台同步通常无需手动执行
npm run catalog:sync

# 本机导入真实 TLE、OMM CSV 或 OMM JSON，仅接纳 Starlink
npm run catalog:import -- "C:\data\starlink.tle"

# 同步并更新随附快照（用于维护打包的真实数据）
npm run catalog:sync -- --snapshot
```

手动导入或同步后重启服务以更新内存目录；后台自动同步会自动刷新内存。导入与同步写入 `.cache/starlink/catalog.json`，不覆写随附快照。TLE 校验成对编号、行长度与校验和，支持 Alpha-5 编号。OMM 过滤其他星座，按 NORAD 去重取较新历元。只提供只读 HTTP API，目录不能从公共 POST 请求覆写；设置 `STARLINK_AUTO_SYNC=off` 可关闭后台同步。

需要网络代理时，将 `.env.example` 复制为 `.env.local`，设置 `STARLINK_HTTP_PROXY=http://127.0.0.1:你的端口`；IP 定位可单独设置 `GEO_HTTP_PROXY`，未设置时复用 `STARLINK_HTTP_PROXY`。Web 服务与同步/导入 CLI 均读取 `.env.local`。`STARLINK_SOURCE=mirror` 可只读取镜像；默认 auto 优先主源。机器专用代理不提交到 Git。

**后台自动同步，请求只读本地。** 服务启动后自动检查星历年龄，超过两小时会尝试下载并原子替换本地目录；两次实际下载仍至少间隔两小时以遵守 [CelesTrak 使用政策](https://celestrak.org/usage-policy.php)。打开页面、前端定时刷新和调用分析 API 不会触发下载；重启服务只会启动后台检查，下载仍受冷却限制。没有本地目录时返回明确错误。快照会过期，分析保留72小时星历门限，离线可分析快照对应的历史时段。

## 页面与 API

- `/`：公众首页，包含交互地球、定位精度、导航路径、应用、研究与常见问题。
- `/atlas`：交互星链轨道图谱。以代表卫星绘制关系图，各组计数、分页和搜索基于完整本地目录。支持聚焦分组、卫星档案、按名称或 NORAD 编号搜索、缩放、演示播放和减少动态效果。图上布局表示归属关系，三维位置由控制台展示。
- `/guide`：保留低轨导航科普、厘米级定位愿景、应用场景、研究依据、常见问题及轻量 Canvas 2D 地球。
- `/console`：可旋转缩放地球、全量有效卫星点云、搜索与选择 Starlink、悬停预览 SGP4 轨迹（移开后恢复原选中状态）、时间轴、播放倍速、方位/仰角/斜距和预测多普勒。默认站点由访问者 IP 地址定位，可重新定位；搜索下拉仅显示前80个匹配，点云和分析不抽样卫星。
- `/opportunities`：自动使用访问者 IP 地址填入经纬度，也可手动修改或输入自定义坐标、WGS84 椭球高、绝对开始时间、时间跨度、最低仰角、研究载频、采样步长；全量 Worker 分析、进度与取消、几何报告、搜索分页、本地任务与 CSV/JSON 导出。观测天区图实时跟随当前时间，点击卫星才显示过境轨迹与进入/离开时刻，点击空白处取消选择；进入/离开天区的卫星使用不同颜色；每 30 秒刷新候选卫星，星历过期时回退到星历时刻。保存的是参数；重开用当前目录重算，导出才是当次完整结果。
- `/technology`：智能出行、智慧农业、机器人与低空、测绘与基础设施等未来应用。
- `/docs`：计算链路、公式、来源、局限与可运行 API。
- `/pitch`：LEO-PNT 网页路演，27 页全屏演示，分为全球格局、技术真相、市场窗口与未来路线四章，覆盖全球 PNT 分层、三条低轨技术路径、六项工程难点、市场与价值链、2026–2030 路线图、全球 GTM 与风险边界；使用 8 种 Canvas 2D 场景和真实 Starlink 点云作为背景。
- `/sitemap.xml`、`/robots.txt`：使用正式域名 leopnt.net；各页面包含规范地址与中文分享元信息。
- `GET /api/starlink/catalog`：Starlink 全目录与元数据，包括自动同步状态。无数据503。
- `GET /api/geo`：根据请求 IP 返回当前位置；私网或本机访问时使用服务器公网地址。定位服务不可用时502。IP 定位通过 `ipwho.is`，失败时回退 `ipapi.co`；只发送访问 IP（或服务器出口地址）。
- `GET /api/starlink/opportunities?lat=YOUR_LAT&lon=YOUR_LON&minutes=15&minElevation=10&frequencyGHz=12&stepSeconds=60`：完整分析。省略 `lat/lon` 时按请求 IP 定位；`start` 可为带时区的 ISO8601 时间，省略使用请求时刻。非法参数400、忙429、无数据503。
- 旧 `/api/demo/*` 返回410，不再提供合成轨道。

API 的窗口 `start/end/peakTime` 和几何时间为 **Unix 毫秒**。界面/CSV 为 UTC+8 并保留秒；JSON 同时保存参数、来源、目录版本、窗口和几何时间序列。API 与浏览器使用同一模型；服务端分批让出事件循环，并限制一个在途分析。

## 计算假设与边界

- SGP4 使用 satellite.js **7.2.0** 固定版本。`src/lib/satellite-runtime.ts` 引用其已发布纯JS单元，避免根入口将 Emscripten pthread / Node 模块带入浏览器。升级该依赖须重新跑基准、类型与构建检查。
- WGS84 观测站固定于地固坐标，输入站高为椭球高（米），不是海拔。TEME 传播结果使用恒星时近似转换至 ECEF；真地固速度扣除地球自转。
- `rangeRate = dot(r_sat−r_obs, v_ECEF)/range`，远离为正；`Doppler = −frequency·rangeRate/c`。默认12GHz为可修改的研究假设，不是信道分配或可接收性声明。
- 对任务起止应用 ±72小时星历年龄门限，过期记录计入排除数量；传播失败点不可见。此门限为工程选择，不是轨道误差保证。
- 支持5/10/30/60/120秒采样；窗口边界误差约一个采样间隔，短窗口可能漏检。截断窗口有明确标记。一次最多1200万次传播，超限请缩短时段或增大步长，不删减卫星凑上限。
- 几何 DOP 使用等权独立伪距、单一公共接收机钟差，`H=[LOSx,LOSy,LOSz,1]`，`Q=(HᵀH)⁻¹`。少于4颗或秩不足返回null。GDOP≤10占比按采样左端值时间加权。
- 规则推断可复核数量、窗口与几何条件，没有语言模型猜测或API Key依赖。**伪距几何DOP不能直接当作Starlink多普勒定位精度。** 实际机会导航还需要接收机观测、独立卫星时钟/钟漂、信号和链路模型、波束与接收权限等；本项目不凭星历输出真实用户位置或精度保证。

## 验证

```powershell
npm test
npm run typecheck
npm run build
# 当前本地缓存或随附快照的全量实际传播/一小时分析验收，星历失效时会报错
npx tsx scripts/verify-starlink.ts
```

覆盖 TLE 校验、OMM六位编号与过滤、Vallado卫星00005 SGP4基准、ECEF距离数值差分/多普勒、DOP退化、参数上限、缓存与故障、自动同步元数据、IP 头解析与私网判断、旧接口410和同步/异步一致性。最新实际浏览器与API验收记录：`docs/starlink-verification.md`。版本发布、标签和 GitHub Release 流程见 [发布说明](docs/release.md)。

## 素材与来源

- [satellite.js](https://github.com/shashwatak/satellite-js)：SGP4与坐标变换，MIT。
- [CelesTrak GP格式说明](https://celestrak.org/NORAD/documentation/gp-data-formats.php)、[findstarlink镜像](https://github.com/findstarlink/data)：真实轨道数据。
- [spacelibre VI](https://github.com/spacelibres/vi)：批准的SVG几何与完整配色角色，白色字标保持单色，产品名称为LEOPNT。
- world-atlas / Natural Earth：公共领域地理轮廓，运行时本地加载；@lucide/vue：ISC 图标。本站不是SpaceX或Starlink官方服务。

## 多语言

首次访问会读取设备语言并自动显示，支持中文、繁体中文、英语、日语、韩语、西班牙语、法语、德语、意大利语、葡萄牙语、俄语、阿拉伯语、波斯语、希伯来语、印地语、印尼语、荷兰语、波兰语、泰语、土耳其语、乌克兰语和越南语。其他页面手动选择会保存到浏览器，下次优先使用；路演页不显示语言下拉菜单，按设备语言自动进入对应语言。阿拉伯语、波斯语和希伯来语使用 RTL 方向。

静态词典位于 `src/lib/locales/`，按语言动态加载；未命中的动态字符串回退英文。更新中文源字符串后运行 `npm run i18n:build` 增量生成词典。

## 视觉规范

八个主页面统一使用深色背景和共享导航；路演页使用全屏演示界面，保留同一套 VI 配色和品牌。首页与导航指南共用 Starlink 交互地球，从首页可以打开星座图谱或进入三维观测台。星图、观测天区、应用关系图和路演背景也支持交互。配色菜单提供六套预设，浏览器会记住选择，并在下次访问时恢复。配色遵循 [spacelibre VI 1.5.34](https://vi.spacelibre.cn/)。

## 性能与滚动

- 首页/指南的 Canvas 地球支持滚轮缩放：向上滚动进入全屏地球并铺满界面，Esc 或右上角关闭按钮退出；全屏时页面滚动锁定，关闭后恢复。未进入全屏时向下滚动仍可滚动页面。
- 控制台地球支持滚轮缩放；普通页面滚动请使用地球区域外的空白或文字区域。
- 星图关系图仅 `Ctrl` / `Cmd` + 滚轮缩放，普通滚轮用于页面滚动。
- Canvas 2D 场景限制像素比并降低绘制频率，离开视口或标签页隐藏时暂停渲染；首页与路演背景点云隔点采样，控制台保留全量目录。Three.js 已从依赖中移除。
- 实时天区图以 10fps 更新位置，候选卫星集合每 45 秒刷新一次。

官方素材随项目本地提供，页面运行不请求 VI 网站。维护时可手动运行 `npm run vi:sync`（只接受核对过的 1.5.34 版本），再执行 `npm run vi:prepare` 生成背景适配图标与轨道素材。来源、对比度和渲染检查见 `docs/vi-verification.md`。网站已部署至 https://leopnt.net ，www 域名跳转到根域名。源代码提交至 [GitHub](https://github.com/spacelibres/leopnt)，main 推送通过签名 Webhook 自动测试、构建并发布。部署与回滚结构见 [生产部署说明](docs/deployment.md)。
