# HYBRID-02 · 混合路由与本地网关

2026-12-31｜开发与独立验收合同，**不是生产上线配置或发布授权**。首页 B2-02 已签收；本批起点 `cb966fa72d2028d4a004502961d3dd3edf7a02c0`，旧站 `develop` 固定 `2d94c81a39933a8fc205543e9913c9303e16430f`。项目进度以 [迁移清单](../../MIGRATION.md) 为准。

## 1. 本批范围

在同一公开 Host/URL 下，以明确已签收的 SSR 路径作为正向白名单，未迁移页面仍属于旧 CSR。主站和 MX 子路径各 13 个精确路径（根与 `/index`、11 个 B1 页面）；强制同一份可测试的路由合同。不修改 Nuxt 页面、既有 `navigateOrDefer`、旧站代码、API 业务或 `nginx/staging.conf`。因此完成本批**不表示**首页旧业务入口已从 Deferred 切换、登录态已共享或支付已联调。HYBRID-03 才处理跨应用交接。

| 路径 | 本地计划归属 |
|---|---|
| `/`、`/index`、11 个已签收公开页；对应 `/mx/` 路径 | Nuxt SSR；以 `config/hybrid-routing.mjs` 的精确列表为准 |
| `/mx`（主站 Host） | 308 到 `/mx/`，保留查询串 |
| `/registration-promotion`、`/returns`、商品分类/详情、文章及历史别名、登录注册、用户、购物车、订单支付、售后、表单、其他旧动态路由 | 原 Main/MX CSR，绝不按 `/blog/*`、`/mx/*` 整段接管。未知旧动态 URL 仍由旧应用处理，不将旧 CSR 的 HTTP 200 shell 宣称为真实 404 |
| `/_nuxt/` | Nitro；缺失资源返回上游状态，不走 CSR |
| `/assets/`、`/mx/assets/`、`index.html`、现有 favicon/icon/manifest/icons/screenshots/sw 等 | 对应旧站构建静态资源；资产缺失 404，不返回 SPA shell。保留原构建资源至回滚窗口结束 |
| `/dev-api/` | 单次转发，剥离 `/dev-api`，保留原 query/body/method |
| `/prod-api/`、`/system/`、`/gys/` | 分别交给原有处理器；本地使用独立 loopback adapter，而非假定相同 Java 地址或 rewrite。未确认的其他服务/支付回调必须在真实配置中原样保留 |
| `/robots.txt` | 已有 Nitro route；`/sitemap.xml` 未定，不假造 sitemap |
| `/api/health` | 仅本地验收入口；生产暴露策略待核实。未知 `/api/*` 保留失败，不判为页面 |
| `/site-only`、`/ssr-test`、`/ssr-error-test`、外部 `__nuxt_error`/`__nuxt_island` | 不公开，内部 Nitro 请求不经过此网页网关 |

精确路径不使用 `normalizeLogicalPath` 的过宽归一化（例如 `/contact-us/index` 并非已注册页面）。尾斜线、大小写、编码别名仍按旧合同另行确认，未批准不新增 301。样例会拒绝编码导致归属变化、含路径穿越及重复斜线的请求；未归属静态扩展名返回 404。此保守策略须对照现网路径/回调清单再定生产行为，不可直接用作生产拒绝规则。API/受保护服务优先，拒绝非读文档方法；SSR 失效不会自动将写请求或 404/500 静默重放到旧站。

独立 MX Host 仅在本地显式启用 `mx.medwish.test` 以核验 SSR；其旧 CSR 的部署 base/域名未获确认，暂返回 503（不借主站 shell 冒充）。主站与 MX 子路径正式构建分别使用旧站 `production` 和 `production.mx`，旧站源码不写入、不推送。

## 2. 实现与启动

- `config/hybrid-routing.mjs`：单一精确路由规则源。
- `scripts/hybrid-local-gateway.mjs`：Node 本地验证网关，绑定回环高端口；直接读取两套旧 `dist`，SSR/API 仅转发到已配置的 `http://127.0.0.1:PORT`。禁止远端 origin，未知 Host 421，过滤伪造转发头。`ssrEnabled:false` 显式回滚页面归属，不改变已打开标签页所需的 Nuxt 资源归属。所有响应 `noindex, nofollow`、`no-store`。不是生产代理。
- `scripts/render-hybrid-nginx.mjs`：同一合同生成 `nginx/hybrid-local.conf`，用于真正的 Nginx 隔离实验。默认仅主站与 MX 子路径，`--test-mx` 才启用模拟独立域名，`--rollback` 显式回滚。生成配置只绑定 `127.0.0.1:14200`；各 upstream 均为不同本地高端口。与现有 `nginx/staging.conf` 分开，不触碰生产服务。按 Nginx 官方 [map](https://nginx.org/en/docs/http/ngx_http_map_module.html) 与 [proxy_pass](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass) 指令设计，区分原始/规范化路径和转发 URI，禁用自动上游重试。待真实 Nginx 执行验证。

默认测试（须先隔离构建 Nitro，`NUXT_API_INTERNAL_BASE=http://127.0.0.1:1`，不访问真实 Java）：

```powershell
node --test --test-concurrency=1 tests/hybrid-routing.test.mjs
```

上述 4 个用例纳入 `pnpm test:site`；默认旧产物为明确标注的合成静态夹具，Nitro 是真实构建产物。真实旧站产物另以固定 SHA 的两个隔离构建提供，绝不在旧工作区覆盖 `dist`：

```powershell
# 在独立旧站构建目录，使用已安装的旧站依赖。旧站未跟踪锁文件，记录实际依赖来源。
node node_modules/vite/bin/vite.js build --mode production --outDir dist-main
node node_modules/vite/bin/vite.js build --mode production.mx --outDir dist-mx
# 在 Nuxt 候选副本（路径按独立 QA 目录填写）
$env:HYBRID_LEGACY_MAIN_DIST='D:\qa-old-isolated\dist-main'
$env:HYBRID_LEGACY_MX_DIST='D:\qa-old-isolated\dist-mx'
node --test --test-concurrency=1 tests/hybrid-routing.test.mjs
```

两个变量必须成对指定，否则用例拒绝。真实产物专项核验 39 个 SSR 入口（3 入口 × 13 路径）的状态、正文、canonical、站点上下文和 noindex，以及旧 Main/MX 实际 `index.html`、模块 JS 字节与缺失资源、原有 CSR 路由，合计 51 个实际 HTTP 检查。模拟上游专项另核验 query、POST 单次传输、安全边界、404/500/502 与显式回滚。未执行真实支付、登录或与生产 Java 通信。

如需人工预览，在本地保存 JSON（不入库、不放凭据）并启动：

```json
{
  "port": 14200,
  "ssrEnabled": true,
  "testMxHost": false,
  "mainDist": "D:/qa-old-isolated/dist-main",
  "mxDist": "D:/qa-old-isolated/dist-mx",
  "nuxtOrigin": "http://127.0.0.1:14201",
  "devApiOrigin": "http://127.0.0.1:14204",
  "prodApiOrigin": "http://127.0.0.1:14205"
}
```

```powershell
node scripts/hybrid-local-gateway.mjs path-to-local-config.json
curl.exe -H 'Host: www.medwish.com' http://127.0.0.1:14200/
curl.exe -H 'Host: www.medwish.com' http://127.0.0.1:14200/mx/cart
```

必须先独立启动隔离 Nitro（`HOST=127.0.0.1`、`PORT=14201`、`NUXT_API_INTERNAL_BASE=http://127.0.0.1:1`）及本地 Mock；无配置的受保护服务返回 503，不联系真实 API。只访问回环；不修改 hosts、不占 80、不启动旧 Vite 生产进程、不复用任何用户浏览器登录资料。Node gateway 的真实浏览器使用应配置专用浏览器 profile + Host resolver 并拦截外网，避免旧站硬编码外链/PWA 触碰生产。仅 HTTP 网关通过不表示应用完整交互通过。

## 3. 真 Nginx 验收与发布门禁

本地 `nginx/hybrid-local.conf` 由脚本生成，无真实证书/IP。若已有受权的 Nginx 环境，用脚本输出配置至一个新临时 prefix，并 `nginx -p <该专用目录> -c nginx.conf -t`，仅启动该实验实例；各本地 upstream 应真实运行（14201 Nitro、14202/14203 两个旧静态 adapter、14204/14205 分离的 API Mock、14206/14207 管理/供应商 Mock）。可使用 Node gateway 的 `ssrEnabled:false` 运行两个本地 CSR adapter，各自配置正确的旧构建目录；不得改写现网配置或启动 80/443。执行与 Node gateway 相同的逐地址及实际状态/资源/query/body 验收，包括未知 Host、编码边界、真实 404/500/502 不转 CSR、显式回滚。生成文本对照测试不替代 `nginx -t` 或真实 Nginx 行为测试。在实际 Nginx 可用之前如实标为未验证，不签发生产配置。

生产联调必须以真实脱敏 Nginx 现网配置为输入，明确既有 API 路由、管理/供应商/支付回调、TLS、静态目录、Host 和超时规则、版本/回退，不能直接复制 local profile。对保留的 CSR 业务不改变原 Java 合同，不把 `/prod-api` 假定等同 `/dev-api`。

HYBRID-03 的待办：旧站 `index.html` 注册 `/sw.js`（根 scope），旧 worker 缓存导航与同源静态资源并离线回退 `/index.html`，必须验证已安装及新 profile、切换、离线、重连、回滚；不直接清除用户缓存。旧 Vue Router SPA 与新站 `navigateOrDefer` 仍需最小双向文档交接，保留 query/hash、站点及登录回跳；旧站 token 与 Pinia 的存储合同需独立验证，旧站修改须另获授权。HYBRID-04/05 才接管商品/文章动态 URL。负责人签收、真实预发布和回滚演练前不公开部署。
