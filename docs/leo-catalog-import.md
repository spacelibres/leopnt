# LeoSOP 文献目录

用户指定来源：https://github.com/spacelibres/LeoSOP/blob/main/docs/leo-pnt-catalog.tsv 。2026-12-19 随附快照903行，原始TSV保存于 `research/leopnt/leo-pnt-catalog.tsv`。

`research:sync` 每日读取远程TSV并验证格式，失败时导入随附快照并记录源失败状态。用户明确选择的目录不再被关键词相关性过滤删除。重复条目按arXiv编号、DOI及规范化标题合并，已有摘要、版本、PDF及首次发现时间保留。TSV只有摘要可用标记，没有摘要正文，不能据此声称已取得摘要或全文；arXiv生成官方PDF入口，其他条目保留DOI等原文链接，不虚构PDF链接。

仅导入目录：`npm run research:sync -- --catalog-only --metadata-only`。离线导入增加 `--offline-catalog`。常规每日任务继续采集其他源、下载可获取的PDF并补齐22语种简介。无摘要的条目按标题翻译，前台明确标注依据。

验证：903行完整解析、保留日期精度、安全链接校验、重复导入幂等、已有摘要及PDF保留；35项测试通过。
