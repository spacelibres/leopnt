# 工程内每日文献与报道采集

多语言简介：每日采集后自动执行22语种增量翻译。可独立执行 `npm run research:translate`，或 `npm run research:translate -- --locales=zh,ja` 补指定语种。源摘要/版本指纹不变时跳过。译文存于持久缓存 `introductions.json`，不会修改原始论文、摘要或PDF。`/api/research?lang=zh` 返回当前语种标题、简介和translation覆盖统计，支持译文搜索。网页切换语言自动加载对应简介。

简介从原始摘要抽取前导句后翻译；仅有标题的报道明确标记headline依据。沿用工程已有Google网页翻译流程，非具有SLA的官方Cloud Translation服务；失败保留旧缓存并标明pending/failed，下一轮重试。机器译文未经人工学术审校，原始摘要始终可对照阅读。

网站频道：`/research`，可由主导航或页脚进入。支持论文/报道分类、标题/作者/来源/摘要搜索、按发表或修订日期排序、分页和完整摘要展开。筛选保存在URL中；页面显示收录统计、北京时间更新时间、缺失摘要提示及源故障/过期状态。读者可前往原始论文、报道或公开PDF；浏览频道只读归档，不触发后台下载。

程序：`scripts/research-sync.ts`，命令 `npm run research:sync`；仅抓元数据可加 `-- --metadata-only`。无Codex、AI模型、API密钥或Python运行依赖。定时执行与网站访问解耦，请求API不会触发采集。

VPS使用 `leopnt-research.timer`，每日 **09:00 Asia/Shanghai** 触发 `leopnt-research.service`。`Persistent=true` 会在停机恢复后补跑；执行中不会启动第二份采集。进程崩溃留下的锁经PID存活核验后恢复。

配置见 [sources.json](../research/leopnt/sources.json)：7组arXiv主题检索（分页，无固定前200篇截断）和11组多语言Google News RSS检索（中、英、法、德、日、西、葡、俄、韩、阿地区），另同步LeoSOP文献目录。后者为聚合发现源，保留原始发布者及链接，不等于已独立核实报道。对已知同词误命中应用 `scope-review.json`；未知候选仍需人工审核。可扩展其他可信RSS，条目URL必须是HTTP(S)。arXiv请求至少间隔3.2秒，最多尝试3次，退避并遵守Retry-After（单次等待最多5分钟）；单个PDF上限64MiB，校验PDF文件头、EOF及SHA-256。已存有效版本跳过下载，修订版本重新获取。

数据库与PDF默认存于 `.cache/research/`，VPS实际路径为 `/opt/leopnt/shared/cache/research/`；发布版本切换不会清空归档。结构：`index.json`、`pdf/`、`raw/`、`reports/YYYY-MM-DD.md`。报告为自动新增/修订清单和源状态，不使用AI判断“突破”。PDF不随Git发布，旧版本文件保留。

只读接口：`GET /api/research?kind=paper&q=doppler&limit=50&offset=0`，或 `kind=news`。返回已存结果、最后完成时间、各源状态及范围说明；限制单页最多200条。没有公开写入/下载触发接口。公开接口只提供索引与原始PDF链接，不从本服务再分发存档PDF。

安装或更新定时器（管理员执行，源代码先部署）：

```bash
bash /opt/leopnt/current/deploy/install-research.sh
systemctl start --no-block leopnt-research.service  # 可选：立即执行一轮
systemctl list-timers leopnt-research.timer
journalctl -u leopnt-research.service -n 30 --no-pager
```

覆盖边界：开放资料、配置源、多语言关键词匹配，不承诺全球全部报道或付费论文。来源故障记录为failed并保留旧数据；任一来源、PDF或翻译未完成，任务记录partial并退出非零；systemd在15分钟后补采，12小时窗口最多启动3次，避免无限重试。已成功数据先保存，重跑按版本和指纹跳过已完成内容。更改源配置后随主分支正常部署，定时服务下次执行使用新版本。代理可通过systemd drop-in设置 `RESEARCH_HTTP_PROXY`。

## 运行状态与验收

- 日历明确绑定 `Asia/Shanghai`，与VPS系统时区无关。每天北京时间09:00启动采集，而非承诺09:00完成全部下载及翻译；`AccuracySec=1s`，不添加随机延迟。停机恢复自动补跑。
- `.cache/research/last-run.json` 记录开始时间、当前阶段、完成/部分失败/异常及失败数量。网页继续读取既有 `index.json`，不中断浏览。
- 采集源配置及代码提交GitHub，VPS执行任务；无需Codex在线或GitHub Actions定时器。PDF及运行缓存保存在VPS持久目录，不自动发布到公开Git仓库。
- 更新服务配置后再次运行安装脚本；不会停止正在进行的采集，也不清空任何归档。
- 运行 `npm test` 核验时区日历、失败退出语义、限流退避和源配置；在VPS用 `systemd-analyze calendar '*-*-* 09:00:00 Asia/Shanghai'` 及 `systemctl list-timers` 核验下次运行时间。
