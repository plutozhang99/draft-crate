# Contributing to DraftCrate

感谢你帮助改进 DraftCrate。贡献须遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)，并按项目的 MIT License 发布。

## 开始之前

1. 搜索现有 issue，避免重复工作。
2. 新平台 adapter、认证机制或数据源应先说明合法来源、隐私边界和失败行为。
3. 不要提交真实商品照片、个人资料、密钥、令牌、Cookie、本地凭证或敏感路径。
4. 示例和测试必须使用合成数据。

## 本地开发

使用项目固定的 Node.js `22.23.2` 和 npm `11.17.0`（见 `.nvmrc`、`package.json` 和 CI），并从 lockfile 重现安装：

```bash
npm ci
npm run local
```

提交前运行完整验证：

```bash
npm run check
```

该命令依次执行 lint、typecheck、tests 和 production build。若环境阻止某项检查，请在 Pull Request 中准确列出已运行命令、失败输出和未运行项。

## 代码要求

- 保持 localhost-only、无数据库、无自动发布边界；不要把 transient workflow state 描述为持久化。
- 平台输出须通过独立 schema/validator。
- CSV/XLSX 模型或用户文本须防公式注入；文件名和 ZIP 路径须清理。
- 身份、价格、成色未确认时阻止导出。
- AI 或搜索证据不足时 fail closed，展示限制，不伪造来源。
- 模型选择必须来自账户公布目录，并限制到模型支持的 reasoning effort；保留安全默认回退。
- 新依赖须说明用途、许可证、体积以及无法复用现有依赖的原因，并更新第三方通知。
- 导出器改动应覆盖 50 件边界、中文文本、公式前缀和未确认阻断测试。

## Pull Request

保持 PR 单一主题并填写模板。UI 改动附脱敏截图；导出改动列出 ZIP 内容与合成数据抽查结果，但不要上传用户数据。工作簿不得在未核验来源与再分发权利的情况下替换或修改。
