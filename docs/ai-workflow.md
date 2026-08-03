# DraftCrate AI workflow

本文描述当前实现，而不是产品设想。下方文件树和文本仅用于说明输入格式，不对应真实用户、商品或市场数据。

## 1. 文件夹与照片

在 `/init` 选择一个本地文件夹；每个一级子文件夹是一件商品，支持 JPEG、PNG、WebP 图片和可选 `item.md`。DraftCrate 不支持视频、语音、Google Drive/其他云盘、网页链接或自动拆分混在同一目录的商品。

```text
example-sale/
└── desk-lamp/
    ├── front.jpg
    ├── label.jpg
    └── item.md
```

格式说明用备注：

```text
黑色桌灯，开关已测试。灯罩边缘有划痕，目标价 20 CAD。
```

## 2. 分析

本地服务把所选图片与备注经 Codex app-server 发送给 OpenAI，提取可见身份线索、品牌/型号、已知与未知事实、成色线索，并生成带限制说明的价格研究。模型不能从照片证明功能正常、内部无损或配件完整；用户备注也必须经过人工确认。

模型不是固定值。连接账户后，UI 读取该账户当前公布的可见模型，以及每个模型支持的 reasoning effort。服务端再次验证选择；缺失或无效选择安全回退到目录中唯一的默认模型与该模型默认强度，而不会猜测一个固定模型。

市场研究只能引用可公开检索的证据。样本可能是挂牌价而非成交价；缺少足够可用样本时，状态应为“证据不足”，不得伪造来源或确定价格。

## 3. 人工确认

在 `/review` 逐件确认：

- 商品身份和描述事实；
- 最终价格；
- 平台允许的成色值；
- 模型指出的瑕疵、未知信息和警告。

身份、价格或成色任一未确认时，该商品不能导出。照片分析是建议，不替代实物检查。

## 4. 文案版本

在 `/copy` 为 Facebook Marketplace、Kijiji、小红书和微信生成平台化草稿。每次重新生成保留版本，用户选择当前版本。文案是供人工检查和粘贴/上传的草稿，不代表平台认可，也不会触发发布。

格式说明用输出可能类似：

```text
标题：Black Adjustable Desk Lamp
正文：Working black desk lamp with power cable. Visible scratch on shade edge.
价格：20 CAD（用户已确认）
```

## 5. 导出

在 `/export` 生成：

- Facebook Marketplace XLSX（每 50 件拆分）；
- Kijiji CSV 草稿；
- 小红书和微信 Markdown 草稿；
- `manifest.csv`、`UPLOAD_GUIDE.md` 与 ZIP。

图片不复制进 ZIP；manifest 记录原商品与图片文件名的对应关系。电子表格文本防公式注入，输出文件名和 ZIP 路径经过清理。所有文件仍需用户按平台当前入口人工上传；DraftCrate 不登录平台或自动发布。

Facebook 工作簿的列、枚举和分类白名单由捆绑模板决定。模板的来源及再分发权利尚待发布前核验，见 [`../THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md)。

## 会话与路由

路由顺序为 `/connection` → `/init` → `/review` → `/copy` → `/export`。状态是浏览器当前内存会话中的 transient state，只在客户端导航间存活。刷新或直接进入需要商品状态的路由不会恢复项目，而会显示说明和返回正确步骤的操作按钮。DraftCrate 当前没有数据库或项目持久化。
