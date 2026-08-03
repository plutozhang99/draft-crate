import type { ExportPlatform } from "./types";

const sections: Record<ExportPlatform, string> = {
  facebook: `## Facebook Marketplace

1. 打开你自己的 Facebook Marketplace 或 Meta Commerce 批量上传入口。
2. 每个 XLSX 最多包含 50 件商品；按文件名顺序上传。
3. 当前模板不包含图片、地址、配送或库存字段，请依据 manifest.csv 回到原商品文件夹添加图片并补齐平台要求。
4. 不同账号未必拥有相同的批量上传功能。若你的账号没有上传入口，请把表格当作审核清单，手动创建刊登。
`,
  kijiji: `## Kijiji

1. 打开 Kijiji 的 Post an Ad / 发布广告页面或你获授权的商业刊登工具。
2. kijiji-listing-drafts.csv 是结构化刊登草稿，不保证普通账号存在通用 CSV 导入入口。
3. 依据 manifest.csv 复制每件商品的文案并从原文件夹上传对应图片；发布前核对当前分类和必填字段。
`,
  xiaohongshu: `## 小红书

1. 打开小红书创作中心或 App 的发布入口。
2. 从 xiaohongshu-listing-drafts.md 复制对应草稿，并依据 manifest.csv 选择原文件夹图片。
3. 根据发布当天的平台规则检查敏感词、标签和二手交易要求；本工具不会代发。
`,
  wechat: `## 微信

1. 打开你实际使用的微信发布入口（朋友圈、群聊或获授权的小程序/商店后台）。
2. 从 wechat-listing-drafts.md 复制对应草稿，并依据 manifest.csv 选择原文件夹图片。
3. 不同微信发布入口没有统一批量导入格式；本文件是人工发布草稿，不会自动发送。
`,
};

export function createUploadGuide(
  platforms: ExportPlatform[],
  currency: string,
): string {
  return `# DraftCrate 上传指南

生成时间：${new Date().toISOString()}

本 ZIP 只包含经确认的刊登数据和图片映射，不包含自动发布能力。平台入口、字段和政策可能变化；发布前请以你账号中显示的当前要求为准。

本批次币种：${currency}。Facebook 模板的 PRICE 列只存整数、不另存币种；上传前请确认目标账号的市场币种与本批次一致。

## 文件说明

- manifest.csv：商品、平台、输出文件和本地图片名的对应关系。
- 平台子目录：各平台的 XLSX、CSV 或 Markdown 草稿。
- 图片仍保留在你选择的原始本地文件夹中，本 ZIP 不复制图片。

${platforms.map((platform) => sections[platform]).join("\n")}
## 安全提醒

- 不要上传含访问令牌、API Key、个人地址或其他秘密的文件。
- AI 可能识别错误。功能状态、配件、价格、成色和最终文案均由你负责确认。
- DraftCrate 与上述平台没有隶属、认可或合作关系。
`;
}
