# Security Policy

## Supported versions

DraftCrate 处于 `0.x` 实验阶段。安全修复仅面向默认分支最新版本，不承诺旧版本维护。

## Private vulnerability reporting

首选 GitHub 仓库的 **Security → Report a vulnerability** 私密报告入口。仓库 owner 必须在 **Settings → Security → Private vulnerability reporting** 中启用该功能；仅提交本文件不会自动启用。

如果私密入口不可见，请创建一个普通 issue，内容只能请求维护者提供私密沟通渠道；不要写漏洞细节、复现步骤、利用代码、令牌、照片、路径或其他敏感信息。由于当前仓库没有已验证的安全邮箱或其他私密联系地址，发布前维护者还应配置一个真实的非公开 fallback 渠道。不要通过公开 issue 讨论漏洞本身。

私密报告可包含影响、复现条件、受影响版本和最小化证明。维护者会尽力在 7 天内确认，但志愿者项目不提供 SLA。

## Security boundaries

- 默认仅监听 `127.0.0.1`；不要向局域网或公网暴露 Next.js 服务或 app-server。
- 项目无数据库，但浏览器 transient state、临时文件、日志和凭证存储仍可能敏感。
- 商品图片和备注会发送给 OpenAI；搜索查询可能包含商品关键词、地区和平台名。
- 不要使用 ChatGPT 浏览器 Cookie、复制私有会话令牌或逆向非公开 OAuth。
- CSV/XLSX 导出会转义公式前缀；绕过后可能重新引入公式注入。
- ZIP 路径必须阻止 `../`、绝对路径和同名覆盖。

依赖报告可附 `npm audit` 结果，但应说明漏洞是否能从 DraftCrate 的本地执行路径触发。
