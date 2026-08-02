# BoxToList

BoxToList 是一个仅在本机运行的实验性工作区：把按商品分组的照片文件夹转换为经过人工确认的多平台刊登草稿和批量文件。

它不会替你登录或发布到 Facebook Marketplace、Kijiji、小红书或微信。最终 ZIP 包含平台草稿、`manifest.csv` 和人工上传指南。

项目实现边界与 Facebook 模板分析见 [`docs/ai-workflow.md`](docs/ai-workflow.md)。

## 当前能力

- 一个一级子文件夹代表一件商品，可包含多张照片和一个 `item.md` 备注。
- 使用 OpenAI 分析图片与备注，生成结构化商品事实、价格研究和平台化文案。
- 在身份、价格、成色均经用户确认后导出：
  - Facebook Marketplace XLSX，每 50 件自动拆分；
  - Kijiji 结构化 CSV 草稿；
  - 小红书与微信 Markdown 发布草稿；
  - 图片/商品/输出文件映射 `manifest.csv`；
  - `UPLOAD_GUIDE.md` 和完整 ZIP。
- CSV/XLSX 文本字段包含公式注入防护，导出文件名会清理路径字符。

## 重要架构说明

BoxToList 不部署云端后端，也不使用数据库。`npm run local` 会在 `127.0.0.1` 启动本地 Next.js 服务；它按需启动 OpenAI 官方 Codex CLI 提供的实验性 `app-server` 子进程。浏览器 UI、文件夹解析、OpenAI 调用代理、凭证桥接和 XLSX/ZIP 生成都在这套本地进程中完成。

因此，本项目不是打开一个静态 HTML 就能工作的“纯前端应用”。这里的 API Route 只监听 localhost，不代表托管服务或远程后端。请不要把开发服务器改为监听局域网或公网地址，除非你已自行完成访问控制与安全审计。

项目不保存数据库记录。刷新页面或停止本地进程后，未导出的临时状态可能丢失；原始照片仍在你选择的本地文件夹中。

账户连接使用 Codex `app-server` 的官方 `account/login/start` 浏览器 OAuth 或 Device Code 流程。BoxToList 前端和 API 都不会接收、解析或回传 Access Token / Refresh Token；`app-server` 被配置为使用操作系统凭证钥匙串（macOS Keychain、Windows Credential Manager 或兼容 keyring）保存凭证，并按需执行官方刷新流程。项目配置目录默认位于系统应用数据目录，可用 `BOX_TO_LIST_CODEX_HOME` 覆盖；配置文件本身不写入令牌。

AI 执行固定使用 `gpt-5.6-sol`，不提供模型切换。若登录账户没有该模型权限，界面会返回明确错误而不是降级到另一个模型。

## 安装与运行

要求：Node.js 20.12 或更新版本，以及 npm。

```bash
npm install
npm run local
```

然后只打开终端显示的 `http://127.0.0.1:...` 地址。

Facebook 导出依赖：

```text
public/templates/Marketplace_Bulk_Upload_Template.xlsx
```

仓库根目录已有原始模板时，应在本地构建准备阶段复制到上述路径。不要修改隐藏的 `VALIDATION` 工作表。

开发检查：

```bash
npm run check
```

## 输入文件夹约定

```text
my-moving-sale/
├── lamp/
│   ├── 01.jpg
│   ├── 02.jpg
│   └── item.md
└── headphones/
    ├── front.jpg
    ├── model-label.jpg
    └── item.md
```

`item.md` 使用自然语言即可。建议明确写出 AI 无法从照片可靠判断的事实，例如功能是否正常、缺少的配件、期望价格、购买年份和瑕疵。参见 [`examples/sample-input`](examples/sample-input)。

## 数据与隐私

- 文件夹读取发生在本机；BoxToList 不提供自己的云端数据库。
- 为了进行图像识别，所选商品图片及相关备注会通过本地 app-server 发送给 OpenAI。不要选择含身份证件、住址、面部、访问令牌或其他不希望发送给 OpenAI 的内容。
- 请求仍受 OpenAI 的账户、计费、数据控制、速率限制和使用政策约束。请以你账户和官方文档中的当前设置为准。
- 本地凭证机制仍属实验性。不要复制 ChatGPT 浏览器会话、逆向私有登录流程，或提交凭证文件。退出/撤销后应确认本机凭证已清除。

## Marketplace 搜索限制

所谓“实时价格研究”不等于官方 Marketplace 全量成交数据库。Facebook Marketplace 等平台可能没有面向普通第三方应用的稳定公开搜索或已售 API。Web Search 只能看到搜索引擎可索引的公开页面，结果可能缺失、过期、地域不符或仅反映挂牌价。

BoxToList 应展示数据来源、观察时间、地区、样本数量和限制；样本不足时返回“证据不足”，不会假装得出可靠市场价。用户提供价格时，系统只提示风险，不会擅自修改；未提供价格时，建议价仍需用户确认。

## 导出与上传

- Facebook XLSX 使用提供的模板，每个文件最多 50 件。模板本身不包含图片、地址、配送、库存等字段。
- Kijiji CSV 是结构化刊登草稿，不保证普通账号存在通用 CSV 上传入口。
- 小红书与微信 Markdown 是人工发布草稿；不同入口没有统一批量上传格式。
- 图片不会复制进 ZIP。请按照 `manifest.csv` 回到原商品文件夹选择图片。
- 平台字段和上传入口会变化。发布前以你账号中显示的当前规则为准。

## 不在范围内

- 自动发布、代发、账号托管或绕过验证码；
- 保证能检索到完整或实时的 Marketplace 数据；
- 根据照片自动保证功能正常、配件齐全或真实成色；
- 未经确认自动改价或导出；
- 将本地开发服务器暴露为生产服务。

## 商标声明

Facebook 和 Facebook Marketplace 是 Meta Platforms, Inc. 的商标；Kijiji 是其各自权利人的商标；小红书是其各自权利人的商标；微信（WeChat）是 Tencent Holdings Limited 或其关联公司的商标。BoxToList 是独立开源项目，与上述四个平台均无隶属、合作、赞助、认可或官方集成关系。

## 参与贡献

请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)、[SECURITY.md](SECURITY.md) 和 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。项目采用 [MIT License](LICENSE)。
