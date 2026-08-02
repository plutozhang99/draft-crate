# Contributing to BoxToList

感谢你帮助改进 BoxToList。提交代码即表示你同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)，并同意贡献以项目的 MIT License 发布。

## 开始之前

1. 先搜索现有 issue，避免重复工作。
2. 对新的平台 adapter、认证机制或数据来源，先开 issue 说明合法数据来源、隐私边界和失败行为。
3. 不要提交真实商品照片、个人资料、API Key、访问/刷新令牌、浏览器 Cookie 或本地凭证文件。

## 本地开发

```bash
npm install
npm run local
```

提交前运行：

```bash
npm run check
```

如果完整检查受环境限制，请在 Pull Request 中逐项列出实际运行和未运行的命令。

## 代码要求

- 保持 localhost-only、无数据库、无自动发布的边界。
- 平台输出必须通过独立 schema/validator，不要把一个平台的字段假设复制到另一个平台。
- 所有 CSV/XLSX 用户或模型文本必须防公式注入；所有文件名和 ZIP 路径必须清理。
- 识别、价格、成色未显式确认时必须阻断导出。
- AI 或搜索证据不足时应 fail closed，展示真实限制，不生成伪造来源。
- 新增依赖时说明用途、许可证、体积和为何不能复用现有依赖。
- 改动导出器时同时提供不超过 50 件、超过 50 件、中文文本、公式前缀和未确认阻断测试。

## Pull Request

请保持 PR 单一主题，并填写模板中的行为、隐私、验证和截图部分。UI 改动应包含关键状态截图；导出改动应列出 ZIP 内容及抽查结果，但不要上传真实用户数据。
