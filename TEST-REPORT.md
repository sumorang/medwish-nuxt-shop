# Phase 1（统一环境配置与 API 请求规范）实际测试报告

> 测试时间：2026-12-14
> 测试环境：Windows / Node 20.20.0 / pnpm 9.15.0 / Nuxt 3.21.11 / Chrome 122（headless CDP）
> 测试方式：实际运行 `pnpm dev`、`pnpm build`、`node .output/server/index.mjs`，结合 HTTP 客户端、本地回显后端（`127.0.0.1:18080`）、Nginx 转发拓扑模拟器（`127.0.0.1:8088`）与 headless Chrome（CDP）验证。
> 所有结果均为实际执行结果，未伪造；临时测试探针页与临时脚本在测试完成后均已清理，未新增任何依赖。

---

## 一、必测 12 项结果汇总

| # | 测试项 | 结果 | 实际证据 |
|---|---|---|---|
| 1 | 开发模式启动 | ✅ 通过 | `pnpm dev` 启动 Nuxt 3.21.11（Vite client built / Nitro server built），`GET /api/health` 返回 200 `{"status":"ok",...}` |
| 2 | 生产模式构建 | ✅ 通过 | `pnpm build` 输出 `✨ Build complete!`，`scripts/postbuild.mjs` 输出 `[postbuild] OK: artifact verified` |
| 3 | 生产模式启动 | ✅ 通过 | `PORT=3001 node .output/server/index.mjs` 输出 `Listening on http://[::]:3001`，`/api/health` 与 `/ssr-test` 均返回 200 |
| 4 | SSR 请求后端 | ✅ 通过 | dev（3000）与 prod（3001）直接请求 `/ssr-test`，返回 HTML 源码均含 `成功：code=200 Medical Imaging (#44)`（真实后端 `http://43.130.53.83:8080/shop/pm/productType/44`） |
| 5 | CSR 请求后端 | ✅ 通过 | headless Chrome 打开 `/ssr-test`，点击 `[data-testid="csr-fetch-btn"]` 后发起 `GET /dev-api/shop/pm/productType/44`，页面渲染 `成功：code=200 Medical Imaging (#44)` |
| 6 | `/dev-api` 路径转发 | ✅ 通过 | dev 请求 `/dev-api/echo?x=1` 到达后端为 `/echo?x=1`（无重复/遗漏前缀）；dev 请求 `/prod-api/shop/pm/productType/44` 返回 404（不再代理）；prod Nuxt 直连 `/dev-api/...` 返回 404，经模拟 Nginx `/dev-api/` 转发真实后端返回 200 |
| 7 | Token 透传 | ✅ 通过 | SSR：入站 `Authorization: Bearer ssr-token-001` 原样透传至后端；`withToken: false` 时后端未收到 `authorization`。CSR：headless Chrome 预置 `sessionStorage['shop_Admin-Token']='"csr-session-token-xyz"'`，后端收到 `authorization: csr-session-token-xyz`（无多余 Bearer 前缀，与旧项目一致） |
| 8 | Cookie 透传 | ✅ 通过 | SSR：入站 `Cookie: sid=ssr-get-001; theme=dark` 原样到达后端；CSR：浏览器同源 `Cookie: csr_cookie=csr-val-1` 经 dev 代理 / 模拟 Nginx 原样到达后端 |
| 9 | FormData 上传 | ✅ 通过 | SSR（undici）与 CSR（Chrome）均生成合法 `multipart/form-data; boundary=...`，未手动覆盖 Content-Type；后端完整收到 `file`（`phase1.txt`，内容 `phase1-file-content`）与 `remark=upload-test` |
| 10 | 请求错误处理 | ✅ 通过 | 超时（500ms 请求 2.5s 延迟接口）抛 `ApiError(kind='timeout')`；HTTP 200 + `code:401` 抛 `ApiError(kind='business', status:200, code:401)`；HTTP 500 抛 `ApiError(kind='http', status:500)`；`checkBusinessCode:false` 原样返回 `{code:401,...}` |
| 11 | 并发请求隔离 | ✅ 通过 | 20 路并发 SSR 请求携带唯一 `Cookie: sid=user-{i}; idx={i}` 与 `Authorization: token-user-{i}`，后端日志逐条核对 20/20 完全匹配，串号 0 |
| 12 | 浏览器端不泄露服务端私有后端配置 | ✅ 通过 | `.output/public` 全量搜索 `43.130.53.83` / `apiInternalBase` / `prod-api` 均为 0 匹配；生产页面 `window.__NUXT__.config.public` 仅含 `apiBase, apiTimeout, siteOrigin, appVersion`；生产 4 个客户端 JS 与 HTML 中均无私有地址 |

---

## 二、环境变量与配置验证

| 项 | 验证结果 |
|---|---|
| 默认后端地址 | `nuxt.config.ts` 中 `DEFAULT_JAVA_API_ORIGIN = 'http://43.130.53.83:8080'`，无 `.env` 亦可运行 |
| 环境变量覆盖 | 以 `NUXT_API_INTERNAL_BASE=http://127.0.0.1:18080` 启动 dev，SSR 与开发代理均切换至本地回显后端，覆盖生效 |
| 公开前缀强校验 | `NUXT_PUBLIC_API_BASE` 非 `/dev-api` 时构建/启动直接抛错，防止前缀漂移 |
| 私有配置隔离 | `apiInternalBase` 位于 `runtimeConfig` 顶层（非 `public`），仅存在于 `.output/server` 与 `.nuxt` 服务端上下文 |
| 业务代码硬编码检查 | `plugins/api.ts`、`pages/ssr-test.vue` 等业务代码无任何后端 IP/域名硬编码 |

---

## 三、API 请求层（`plugins/api.ts` + `types/api.ts`）验证明细

| 能力 | 实测结果 |
|---|---|
| GET / POST / PUT / DELETE | ✅ 四种方法均实测到达后端，方法与路径正确 |
| JSON 请求 | ✅ POST/PUT 自动设置 `Content-Type: application/json;charset=utf-8`，请求体 `{"hello":"world","n":42}` / `{"updated":true}` 完整到达 |
| 查询参数 | ✅ `query`（及兼容旧项目的 `params`）正确序列化，如 `/echo?a=1&b=hello+world` |
| FormData 上传 | ✅ SSR/CSR 均自动携带 boundary，文件二进制与表单字段完整 |
| 请求头 | ✅ 每次请求新建 `Headers`，自动携带 `Accept: application/json`、`Content-Language: en_US`、`Db-Language: en` |
| 类型约束 | ✅ `types/api.ts` 定义 `ApiResponse<T>`、`ApiRequestConfig<T>`、`ApiClient`、`ApiError<T>` 等，未新增 `any` |

---

## 四、Nginx 配置（`nginx/staging.conf`）验证说明

- 本机未安装 `nginx` 二进制，未执行真实 `nginx -t`，**如实说明**：Nginx 语法未在真实 Nginx 进程中加载。
- 已按 `staging.conf` 中的 location 规则在本地启动等效转发模拟器（`127.0.0.1:8088`）验证拓扑：
  - `GET /dev-api/shop/pm/productType/44` → 剥离前缀转发 `http://43.130.53.83:8080/shop/pm/productType/44` → 200 `Medical Imaging`。
  - `GET /system/index` → 命中 `/system/` 独立规则，未被 Nuxt 接管。
  - `GET /ssr-test` → 转发 Nuxt 3001 → SSR 200，随后浏览器 CSR 经 `/dev-api/` 成功获取数据。

---

## 五、遇到的问题与限制（如实记录）

1. **真实后端部分接口响应慢**：`GET /shop/pm/productType/44` 实测约 0.5s 返回 200；`POST /shop/pm/user/getInfo` 无 Token 时返回 HTTP 200 + `{"code":401,"msg":"未能读取到有效 token"}`。分类树接口 `ProductTypeTree` 响应体超过 290KB 且 30s 未传完，本阶段未将其用于首屏联调。
2. **真实鉴权接口未做登录态端到端验证**：因无可用测试账号 Token，Token 透传使用本地回显后端校验请求头，未虚构“已登录业务接口调用成功”。
3. **Nuxt 3.21.11 `#app-manifest` 预转换警告**：在同一工作区先执行 `pnpm build` 再执行 `pnpm dev` 时，Vite 会打印 `Failed to resolve import "#app-manifest"`（Nuxt `EnvironmentsPlugin` 在 `.output` 已存在时解析 Nitro 上下文所致）。清理 `.output` 后重新 `pnpm dev` 即可消除；生产 `pnpm build` 与 `.output` 运行不受影响。
4. **临时测试工具已清理**：测试用 `pages/__phase1-probe.vue` 已删除；回显服务、CDP 脚本、Nginx 模拟器均放在系统临时目录（`%TEMP%`），测试结束后进程已全部停止，未污染仓库，未修改原项目 `shop`。

---

## 六、尚未解决的问题与风险清单

| # | 事项 | 风险 / 现状 | 后续建议 |
|---|---|---|---|
| 1 | **Nginx 未真实加载验证** | 本机无 Nginx，仅做等效转发模拟；`staging.conf` 中 `/system/` 静态目录、IP 白名单、Basic Auth 文件仍为占位 | 部署 staging 时由运维执行 `nginx -t` 并替换实际路径/IP |
| 2 | **Token 存储仍兼容 sessionStorage** | 当前 CSR 兼容旧站 `sessionStorage['shop_Admin-Token']`，SSR 首次进入时若 Cookie 无 Token 则无法透传登录态 | 后续用户模块迁移时将 Token 统一 Cookie 化（注意 HttpOnly 与安全属性） |
| 3 | **生产 `/dev-api` 强依赖 Nginx** | `node .output/server/index.mjs` 本身不代理 `/dev-api`（返回 404），若漏配 Nginx 会导致 CSR 全部失败 | 部署文档与发布检查单中必须包含 `/dev-api/` location 校验 |
| 4 | **慢接口与超时** | 默认超时 30s，个别后端接口（如分类树）响应极慢，SSR 直接 `await` 会阻塞首屏 TTFB | 后续业务迁移时对慢接口设置独立较短 `timeout` 或改为 CSR 按需加载 |
| 5 | **无自动化类型检查脚本** | 项目未安装 `vue-tsc`，`typescript.typeCheck: false`，本次未新增依赖 | 后续可评估引入 `vue-tsc --noEmit` 到 CI |
| 6 | **全内联构建约束** | `nitro.externals.trace: false` 保证 Windows 构建产物可移植，未来若引入原生模块需调整 | 引入原生依赖时改为按需外部化 |
