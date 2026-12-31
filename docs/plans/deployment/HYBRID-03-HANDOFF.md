# HYBRID-03 · SSR / CSR 双向交接（本地候选）

## 固定范围

- Nuxt 起点 `ce2a23c080b6ed8a55df0b515f4566ae3c55d3f8`，仅在 GitHub `gemini` 交付。HYBRID-02 独立本地验收已签收，真实 Nginx 仍是预发布门禁。
- 旧站固定 `sumorang/medwish-shop@2d94c81a39933a8fc205543e9913c9303e16430f`。负责人仅授权本任务在隔离副本适配，不向旧站仓库推送或修改原工作区。
- 仍为首页和 11 个已签收公开静态页 SSR；商品、资讯、账户、购物车、订单等继续由旧 CSR 处理，支付不迁移。不启用独立 MX Host 的 CSR 交接。

## 实施合同

1. `GET /__hybrid/manifest` 由网关同源提供，版本 1、明确开关、13 条 SSR 路径；始终 `no-store`。新站同时要求 `NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED=true`，旧站以 manifest 为准。任一缺失、拒绝、超时、回滚时均不启用新交接。Nuxt 恢复原 Deferred；已加载旧 CSR 继续旧路由。禁止任意 URL、协议外链、编码路径穿越、管理/供应商/支付/API、带凭据查询键；仅配对已知路由或业务生成的商品/分类/资讯 slug。站内目标保留重复 query 和 hash，跨应用使用整页文档导航；SSR 内部仍 SPA。
2. 登录/购物车等保护页使用旧 `__legacy-handoff` 挂载原 PC 登录窗或 H5 登录页，沿用旧站鉴权和接口，用户登录成功后取单次、同站、15 分钟过期的 return；无 token 传入 URL。共享旧 `localStorage['shop_Admin-Token']` 原始字符串，仅客户端 token 请求读取；匿名调用与公开 SSR 不转发 Cookie/Authorization、不把身份放入 SSR payload。实际账号权限、登录、注册、退出、支付均以旧站和后端为准；Nuxt 不伪造登录状态或角标。已知无对应明确路由的 Live、图片搜索、第三方登录等入口仍保留 Deferred，待真实业务确认。
3. 根 Service Worker 只网络读取文档；离线明确 503，不缓存/回显旧 shell 于 SSR 或私有 URL。不读删历史 CacheStorage，不缓存 API、Nuxt chunks、身份响应。仅同源旧静态资源可在网络失败时回退新命名空间缓存，且不存 no-store/private、HTML、错误响应、重定向或携带 query/auth/range 的请求。Nuxt 只尝试更新同源原 `/sw.js` 根注册，无强制刷新或注销其他 worker。必须在灰度启用前部署/验证 worker 更新，确认既有活跃标签和旧控制器已过渡；离线旧版本无法立即更新。此批不承诺原离线首页功能。

## 本地构建及验收方法

1. 在新站候选版本独立 detached worktree 安装 `pnpm install --frozen-lockfile`，设置 `NUXT_API_INTERNAL_BASE=http://127.0.0.1:1`、`NUXT_TELEMETRY_DISABLED=1`，清空 `LEGACY_SHOP_DIR`/`LEGACY_BUNDLED_DIR_OVERRIDE`，执行 `pnpm typecheck`、`pnpm build`、`pnpm test:site`。预期在具备 80 端口和 Chrome 的环境中原 190 项加 5 项 HYBRID-03 测试全部通过。
2. 在仓库外独立旧站副本检出上述固定 SHA，确认干净，执行 `git apply --check <新站>/integrations/legacy/hybrid-03-2d94c81.patch`，再 `git apply <补丁>`；使用旧站原锁定依赖，分别执行 `node node_modules/vite/bin/vite.js build --mode production --outDir dist-hybrid03-main` 与 `node node_modules/vite/bin/vite.js build --mode production.mx --outDir dist-hybrid03-mx`，不能共用产物。补丁是逐字节交付，别通过编辑器转换换行。
3. 设置 `HYBRID_LEGACY_MAIN_DIST` / `HYBRID_LEGACY_MX_DIST` 为两个独立产物绝对路径，执行 `node --test --test-concurrency=1 tests/hybrid-routing.test.mjs tests/hybrid-handoff.test.mjs`。前者验证真实旧产物和 Nitro，后者验证 manifest/回滚、共享协议、worker 逻辑、当前凭据与匿名 SSR。
4. 依据 [HYBRID-02 网关合同](HYBRID-02-LOCAL-GATEWAY.md) 启动隔离 Java Mock 和生产 Nitro，通过 `NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED=true` 启动 Nitro，Node 网关 JSON 增加 `handoffEnabled: true`（同时 `ssrEnabled:true`）。Nginx 样板可用 `node scripts/render-hybrid-nginx.mjs --handoff` 生成，仅实验端口，不是生产配置。回滚将 `ssrEnabled:false`、`handoffEnabled:false` 并停用 Nuxt handoff flag；Nuxt 静态资源保留归属，禁止错误自动回落 CSR 或重发写请求。旧 CSR 回滚仍使用原路径，旧 worker 保持安全版本（不得恢复缓存私有文档的策略）。若回退候选代码，追加 `git revert`，不要改写分支历史。

## Kimi QA 独立门禁

- Main `/` 与 `/mx/` × PC/H5：真实用户点击从首页商品/分类/资讯到旧站、Logo/静态公开页回新站；记录地址含 query/hash、实际 document 请求与 owner、站点隔离、无无限重定向和无新旧页面资源串站。旧站进入 `/contact-us` 和 Logo 回首页须真实整页导航；同属一站的应用内路径保持原 SPA。
- 匿名购物车/账号/订单、已有旧 token、登录/注册成功正确返回、关闭/失败/退出后无旧 token 复活、MX 与 Main 账户行为；仅用隔离 Mock 或获准预发布测试账号，不向在线 Java 发写请求。真实 VueUse 原始 storage 值、客户端请求头及 SSR HTML 同时取证（凭据脱敏）；拒绝外部/编码/带 token 的 return，失败 fallback 不产生假成功。已有用户资料、计数不应串到另一用户。真实支付、退款待沙箱验收。
- Worker 真实浏览器使用获准隔离安全上下文：先注册旧 worker 并构造旧缓存，再升级；检查 SSR、CSR、API、旧静态文件在线/离线/回滚，不将旧 shell 缓存为 SSR，不缓存用户或订单响应，不强制刷新活动页面，不误删其它缓存。无安全上下文、无旧注册或无 Nginx 均标明未验证。
- 双开关分别关闭、回滚及 manifest 不可用时原行为保留；完整回归 195/195，无叶子失败或跳过。真实 Nginx `nginx -t`、真实转发/Host、安全头、后端认证、正式域名与支付环境均为预发布硬门禁。独立验收前仅候选，不得发布。下一批 HYBRID-04 商品列表/详情 SSR 仍待授权。
