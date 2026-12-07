# 版本与发布

LEOPNT 使用语义化版本，当前版本以 `package.json` 为准，变更记录见 `CHANGELOG.md`。

## 发布前

1. 更新 `CHANGELOG.md`，写清楚新增、修复和边界变化。
2. 同步更新 `package.json` 与 `package-lock.json` 的 `version`。
3. 运行完整校验：

```bash
npm run typecheck
npm test
npm run build
```

4. 确认 `git status` 干净，提交并推送到 `main`。

## 创建 GitHub Release

每次版本发布都创建对应标签和 GitHub Release，不只推送 `main`：

```bash
gh release create v0.1.19 \
  --target main \
  --title "v0.1.19 — 网页路演与实时 LEO-PNT 视界" \
  --notes-file docs/releases/v0.1.19.md
```

标签使用 `v` 前缀，例如 `v0.1.19`。Release 正文放在 `docs/releases/v0.1.19.md`，便于审阅和回滚。

历史版本需要补发时，使用对应提交作为 target：

```bash
gh release create v0.1.18 <commit> --title "..." --notes "..."
```

## 仓库 About

每个项目至少维护：

- `description`：一句话说明产品与核心能力。
- `homepageUrl`：正式站点 `https://leopnt.net`。
- `repositoryTopics`：技术栈、数据与业务关键词。

可使用：

```bash
gh repo edit spacelibres/leopnt \
  --description "..." \
  --homepage "https://leopnt.net" \
  --add-topic leo \
  --add-topic pnt \
  --add-topic starlink
```

## 部署关系

GitHub `main` 的推送会触发现有签名 Webhook 自动部署。Release 是版本记录和回滚锚点，不替代部署流程。
