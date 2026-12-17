# LEOPNT 文献集中与追踪计划

**Goal:** 将可公开获取的全球低轨导航研究集中到本地，保留来源和版本，并定期增量更新。

**Architecture:** TypeScript采集器调用arXiv Atom API及多语言RSS，分页检索并去重；原始响应保留以审计覆盖范围。PDF存入持久缓存，Node只读API提供检索。VPS systemd timer每日09:00（Asia/Shanghai）执行，不依赖Codex。

**Tech Stack:** TypeScript、undici、fast-xml-parser、arXiv API、RSS、systemd；不改网站界面。Python仅用于首批资料采集与PDF校验，不作为工程运行依赖。

- [x] 实现 scripts/research-sync.ts：限速、重试、分页、版本更新、并发锁、失败清单。
- [ ] 执行全量检索和公开 PDF 下载；用 pypdf 验证文件，保留错误状态。
- [ ] 输出 research/leopnt 下的目录、索引、检索日志及本期中文阅读建议。
- [ ] 安装每日北京时间09:00的VPS systemd定时器，执行首轮并核实调度成功。
- [ ] 核验可重复运行和工作区变更，更新补丁版本并提交采集工具与索引。PDF不随Git发布，不绕过付费墙，不将预印本视为同行评审结论。
