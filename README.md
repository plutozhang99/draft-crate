# DraftCrate — Local listing studio

**Turn folders of resale photos into reviewed, platform-ready listing drafts.**

Languages: [English](#english) · [中文](#中文)

---

## English

DraftCrate is an experimental, local-only workspace for turning folders of item photos and notes into reviewed listing drafts. It helps you analyze items, confirm facts, prices, and condition, create platform-specific copy versions, and export files for manual upload.

DraftCrate does **not** sign in to selling platforms, publish listings automatically, persist projects, or guarantee that a platform provides bulk import. See [`docs/ai-workflow.md`](docs/ai-workflow.md) for the implemented workflow and boundaries.

### Workflow and routes

The interface has five routed steps:

1. `/connection` — connect an OpenAI/Codex account.
2. `/init` — choose a local folder and analyze its photos and optional `item.md` notes.
3. `/review` — review and confirm item identity, price, and condition.
4. `/copy` — inspect, select, or regenerate platform-specific copy versions.
5. `/export` — create Facebook XLSX, Kijiji CSV, Chinese Markdown drafts, a manifest, an upload guide, and a ZIP archive.

Workflow state is transient and exists only in the current browser memory session. It survives client-side navigation between these routes, but not a page refresh or a new direct visit to a protected route. When required state is missing, the interface shows an actionable guard that explains the new session and links back to the appropriate import or review step. DraftCrate does not currently save or restore projects. Losing session state does not delete the original photos.

### Local architecture and security boundary

`npm run local` starts a Next.js service on `127.0.0.1` and launches the experimental OpenAI Codex CLI `app-server` process when needed. Folder parsing, OpenAI request proxying, credential bridging, and XLSX/ZIP generation are coordinated by these local processes. This is not a static site, hosted service, or remote backend.

Do not change the service to listen on a LAN or public interface unless you have implemented access control and completed a security review.

Account connection uses the browser OAuth or Device Code flows exposed by Codex app-server. The DraftCrate frontend and API do not receive, parse, or return access or refresh tokens. App-server uses the operating system credential keyring and handles the official refresh flow; its configuration file does not contain tokens.

### Models and reasoning effort

DraftCrate does not pin or promise a particular model. After account connection, it dynamically requests the visible model catalog advertised for that account, including each model's supported reasoning efforts.

The UI only offers reasoning efforts supported by the selected model. The server validates every selection again. If a requested model or effort is missing, invalid, or no longer advertised, the request safely falls back to the catalog's advertised default model and that model's default reasoning effort rather than guessing a fixed model.

### Requirements, installation, and validation

Requirements:

- Node.js `22.23.2` (the exact version pinned by `.nvmrc`, `package.json`, and CI)
- npm `11.17.0` (the exact version pinned by `packageManager`, `package.json`, and CI)
- An OpenAI account with access to Codex app-server

Install exactly from the lockfile and start the local service:

```bash
npm ci
npm run local
```

Open only the `http://127.0.0.1:...` address printed by the terminal.

Run the complete validation suite with:

```bash
npm run check
```

This runs linting, TypeScript checks, tests, and the production build.

### Input folder format

Each first-level subfolder represents one item and may contain JPEG, PNG, or WebP photos plus an optional `item.md` note:

```text
my-sale/
├── lamp/
│   ├── 01.jpg
│   ├── 02.jpg
│   └── item.md
└── headphones/
    ├── front.jpg
    ├── model-label.jpg
    └── item.md
```

Use `item.md` for facts that photos cannot establish reliably, such as tested functionality, missing accessories, desired price, purchase year, and known defects. Video, voice, cloud-drive synchronization, product-link imports, and automatic splitting of mixed-item folders are not supported.

### Environment variables

| Variable | Type and default | Purpose |
|---|---|---|
| `DRAFTCRATE_CODEX_HOME` | Optional path; platform default below | Codex configuration and credential-reference directory. Relative values resolve from the process working directory. |
| `DRAFTCRATE_ITEM_CONCURRENCY` | Optional integer; default `2`, range `1`–`4` | Number of items analyzed concurrently. Invalid values fall back to `2`. |
| `CODEX_BINARY` | Optional executable path; default `node_modules/.bin/codex` | Overrides the Codex executable, primarily for development. |

Default `DRAFTCRATE_CODEX_HOME` locations:

- macOS: `~/Library/Application Support/DraftCrate/codex`
- Linux and other Unix systems: `~/.draftcrate/codex`
- Windows: the current implementation uses `.draftcrate/codex` under the user's home directory

`BOX_TO_LIST_CODEX_HOME` and `BOX_TO_LIST_ITEM_CONCURRENCY` are deprecated compatibility aliases only. Migrate to `DRAFTCRATE_*`. To avoid losing an existing login, DraftCrate may also discover and continue using the former default Codex directory. Canonical examples are in [`.env.example`](.env.example).

### Data, AI, and privacy

- DraftCrate has no project database, and workflow state does not persist across refreshes.
- Selected item images and related notes are sent to OpenAI through the local app-server for analysis. Do not select files containing identity documents, addresses, faces, tokens, or other information you do not want to send.
- Requests remain subject to the account's billing, data controls, rate limits, and current OpenAI policies.
- Market research uses only searchable public evidence and is not a complete sold-listings database. Results may be missing, stale, from the wrong region, or limited to asking prices. Insufficient evidence must be shown as such, and suggested prices always require human confirmation.
- Do not copy ChatGPT browser cookies or private session tokens, and do not reverse-engineer non-public authentication flows.

### Review and export boundaries

- Identity, price, and condition must all be confirmed before an item can be exported.
- Facebook XLSX output uses `public/templates/Marketplace_Bulk_Upload_Template.xlsx` and splits after 50 items. Do not modify its hidden `VALIDATION` worksheet.
- Kijiji CSV and Xiaohongshu/WeChat Markdown files are drafts for manual publishing; DraftCrate does not promise a general bulk-upload endpoint.
- Photos are not copied into the ZIP. Use `manifest.csv` to select them from their original folders.
- Spreadsheet text is protected against formula injection, and output filenames and ZIP paths are sanitized.
- Platform fields and upload interfaces change. Always review the current rules shown in your account before uploading.

The workbook's source and redistribution rights remain a release caveat. See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). Public download access does not itself establish redistribution permission.

### Out of scope

- Automatic publishing, account operation, CAPTCHA bypass, or managed posting
- Project persistence or recovery of state from before a refresh
- Guaranteed complete or real-time marketplace search or sold prices
- Inferring guaranteed functionality, included accessories, or true condition from photos
- Changing a price or exporting without human confirmation
- Exposing the local development server as a production service

### Repository and publication metadata

The npm package identifier is `draftcrate`, and the verified source repository is [github.com/plutozhang99/draft-crate](https://github.com/plutozhang99/draft-crate). `package.json` publishes that canonical repository, homepage, and issue-tracker metadata while remaining `private: true`.

Before public release, maintainers must still confirm package-name availability, enable GitHub private vulnerability reporting, configure a real private security fallback, and resolve the workbook provenance and redistribution-rights caveat.

### Trademarks, community, and license

Facebook and Facebook Marketplace are trademarks of Meta Platforms, Inc. Kijiji, Xiaohongshu, and WeChat belong to their respective owners. DraftCrate is an independent open-source project and is not affiliated with, sponsored by, endorsed by, or officially integrated with those platforms.

Read [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and the [MIT License](LICENSE).

---

## 中文

DraftCrate 是一个仅在本机运行的实验性工作区，用于把按商品分组的照片和备注转换为经过人工审核的刊登草稿。它协助分析商品、确认事实、价格和成色、生成各平台文案版本，并导出供人工上传的文件。

DraftCrate **不会**登录销售平台、自动发布商品、持久化项目，也不保证平台提供批量导入入口。当前实现流程与边界见 [`docs/ai-workflow.md`](docs/ai-workflow.md)。

### 工作流与路由

界面包含五个路由步骤：

1. `/connection` — 连接 OpenAI/Codex 账户。
2. `/init` — 选择本地文件夹，分析照片和可选的 `item.md` 备注。
3. `/review` — 审核并确认商品身份、价格和成色。
4. `/copy` — 查看、选择或重新生成各平台文案版本。
5. `/export` — 生成 Facebook XLSX、Kijiji CSV、中文 Markdown 草稿、清单、上传指南和 ZIP。

工作流状态是 transient state，只存在于当前浏览器内存会话中。客户端在这些路由间导航时状态会保留，但刷新页面或重新直接访问受保护路由时不会保留。所需状态缺失时，界面会显示可操作的守卫提示，说明当前是新会话，并链接回正确的导入或审核步骤。DraftCrate 目前不会保存或恢复项目；会话状态丢失不会删除原始照片。

### 本地架构与安全边界

`npm run local` 在 `127.0.0.1` 启动 Next.js 服务，并按需启动实验性的 OpenAI Codex CLI `app-server` 进程。文件夹解析、OpenAI 请求代理、凭证桥接和 XLSX/ZIP 生成均由这些本地进程协调。它不是静态网页、托管服务或远程后端。

除非已经实现访问控制并完成安全审计，否则不要把服务改为监听局域网或公网地址。

账户连接使用 Codex app-server 提供的浏览器 OAuth 或 Device Code 流程。DraftCrate 前端和 API 不接收、解析或返回访问令牌与刷新令牌。App-server 使用操作系统凭证钥匙串并处理官方刷新流程；其配置文件不包含令牌。

### 模型与推理强度

DraftCrate 不固定或承诺任何特定模型。连接账户后，它动态读取该账户公布的可见模型目录，以及每个模型支持的 reasoning effort。

界面只提供当前模型声明支持的推理强度，服务端会再次验证每次选择。如果请求的模型或强度缺失、无效或不再公布，请求会安全回退到目录标记的默认模型及该模型的默认推理强度，而不是猜测一个固定模型。

### 要求、安装与验证

要求：

- Node.js `22.23.2`（`.nvmrc`、`package.json` 和 CI 固定使用此准确版本）
- npm `11.17.0`（`packageManager`、`package.json` 和 CI 固定使用此准确版本）
- 可使用 Codex app-server 的 OpenAI 账户

严格按照 lockfile 安装并启动本地服务：

```bash
npm ci
npm run local
```

只打开终端显示的 `http://127.0.0.1:...` 地址。

运行完整验证：

```bash
npm run check
```

该命令依次执行 lint、TypeScript 检查、测试和生产构建。

### 输入文件夹格式

每个一级子文件夹代表一件商品，可包含 JPEG、PNG 或 WebP 照片以及一个可选的 `item.md`：

```text
my-sale/
├── lamp/
│   ├── 01.jpg
│   ├── 02.jpg
│   └── item.md
└── headphones/
    ├── front.jpg
    ├── model-label.jpg
    └── item.md
```

请在 `item.md` 中补充照片无法可靠证明的事实，例如已经测试的功能、缺失配件、期望价格、购买年份和已知瑕疵。目前不支持视频、语音、云盘同步、商品链接导入，也不会自动拆分混在同一文件夹中的多件商品。

### 环境变量

| 变量 | 类型与默认值 | 用途 |
|---|---|---|
| `DRAFTCRATE_CODEX_HOME` | 可选路径；平台默认值见下方 | Codex 配置与凭证引用目录。相对路径按进程工作目录解析。 |
| `DRAFTCRATE_ITEM_CONCURRENCY` | 可选整数；默认 `2`，范围 `1`–`4` | 同时分析的商品数量。无效值回退到 `2`。 |
| `CODEX_BINARY` | 可选可执行文件路径；默认 `node_modules/.bin/codex` | 覆盖 Codex 可执行文件，主要用于开发。 |

`DRAFTCRATE_CODEX_HOME` 默认位置：

- macOS：`~/Library/Application Support/DraftCrate/codex`
- Linux 和其他 Unix 系统：`~/.draftcrate/codex`
- Windows：当前实现使用用户主目录下的 `.draftcrate/codex`

`BOX_TO_LIST_CODEX_HOME` 和 `BOX_TO_LIST_ITEM_CONCURRENCY` 仅为已弃用兼容别名，请迁移到 `DRAFTCRATE_*`。为避免现有登录丢失，DraftCrate 也可能发现并继续使用旧版默认 Codex 目录。规范示例见 [`.env.example`](.env.example)。

### 数据、AI 与隐私

- DraftCrate 没有项目数据库，工作流状态不会跨刷新持久化。
- 所选商品图片和相关备注会经本地 app-server 发送给 OpenAI 分析。不要选择包含身份证件、住址、面部、令牌或其他不希望发送的信息的文件。
- 请求仍受账户计费、数据控制、速率限制和 OpenAI 当前政策约束。
- 市场研究只使用可检索的公开证据，不是完整的已售商品数据库。结果可能缺失、过期、地区不符或只有挂牌价。证据不足时必须明确展示，建议价格始终需要人工确认。
- 不要复制 ChatGPT 浏览器 Cookie 或私有会话令牌，也不要逆向非公开认证流程。

### 审核与导出边界

- 商品身份、价格和成色必须全部确认后才能导出。
- Facebook XLSX 使用 `public/templates/Marketplace_Bulk_Upload_Template.xlsx`，超过 50 件会拆分；不要修改隐藏的 `VALIDATION` 工作表。
- Kijiji CSV 和小红书/微信 Markdown 都是人工发布草稿；DraftCrate 不承诺存在通用批量上传入口。
- 图片不会复制进 ZIP；请使用 `manifest.csv` 回到原始文件夹选择图片。
- 电子表格文本包含公式注入防护，输出文件名与 ZIP 路径会清理。
- 平台字段和上传入口可能变化；上传前请检查账号当前显示的规则。

工作簿的来源与再分发权利仍是发布 caveat，详见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。可以公开下载本身并不能证明允许再分发。

### 不在范围内

- 自动发布、账号代操作、绕过验证码或托管代发
- 项目持久化或恢复刷新前状态
- 保证完整、实时的市场搜索或真实成交价
- 仅凭照片保证功能、配件或实际成色
- 未经人工确认自动改价或导出
- 把本地开发服务器作为生产服务暴露

### 仓库与发布元数据

npm 包标识为 `draftcrate`，已验证的源码仓库是 [github.com/plutozhang99/draft-crate](https://github.com/plutozhang99/draft-crate)。`package.json` 已采用该仓库的规范 repository、homepage 和问题追踪元数据，同时继续保持 `private: true`。

公开发布前，维护者仍须确认包名可用、启用 GitHub 私密漏洞报告、配置真实的私密安全 fallback，并解决工作簿来源与再分发权利 caveat。

### 商标、社区与许可

Facebook 和 Facebook Marketplace 是 Meta Platforms, Inc. 的商标；Kijiji、小红书和微信属于各自权利人。DraftCrate 是独立开源项目，与这些平台不存在隶属、赞助、认可或官方集成关系。

请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)、[SECURITY.md](SECURITY.md)、[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)、[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 和 [MIT License](LICENSE)。
