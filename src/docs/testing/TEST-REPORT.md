# M3.3.1：MX 独立域名逻辑路径归一化修复实测报告（2026-12-16）

> 基线：分支 `hub-develop`，基线 Commit `c7328e2e923a61784d4ff680c87697074f4a9e76`。
> 批准依据：`M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md`（ChatGPT 审查通过，`useSiteSeo` 兜底逻辑已按审查意见使用当前实际站点 `siteCode`）。
> 范围约束：未升级 Nuxt（`3.21.11`）、未修改原始 `shop`、未新增依赖；**未修改 `.nvmrc`、`package.json`、`pnpm-lock.yaml`**；MX 独立域名 `requestBasePath === ''` 语义保持不变；未修改原 M3.3 测试的正确预期值，未跳过或屏蔽 M33-D1。

---

## 1. 根因与修复方式

- **根因**：`resolveSiteContext()`（`utils/site.ts`）原先使用请求入口前缀 `requestBasePath` 剥离 `rawPath`。MX 独立域名下 `requestBasePath === ''`，访问 `/mx/` 时 `logicalPath` 被错误算为 `'/mx'`，导致 Canonical 拼接出 `https://www.medwish.com/mx/mx`，`useSiteSeo` 再次用 `requestBasePath` 剥离 `route.path` 使首页 Title 回退为 `Medwish Mexico`。
- **修复原则**：将 **入口前缀 `requestBasePath`** 与 **物理路由前缀 `site.routePrefix`** 彻底解耦；逻辑路径只按站点物理路由前缀计算，消费端统一复用 `requestContext.logicalPath`。
- **修改文件**：
  1. `utils/site.ts`：新增 `resolveSiteLogicalPath(pathname, siteCode, definitions)`；`resolveSiteContext()` 改用 `resolveSiteLogicalPath(rawPath, site.siteCode, definitions)`；同步更新 `resolveClientSiteContext` 注释。
  2. `composables/useSiteSeo.ts`：`logicalPath` 直接读取 `requestContext.logicalPath`；兜底使用当前实际站点 `currentSiteCode`（`requestContext.siteCode ?? site.siteCode`），不再硬编码 `'main'`；`resolvedTitle` 统一使用 `currentSiteCode`。
  3. `error.vue`：`resolvedTitle` 改用 `requestContext.logicalPath ?? resolveSiteLogicalPath(route.path, currentSiteCode)`。
  4. `types/index.ts`：修正 `RequestSiteContext.logicalPath` 注释语义（不改类型结构）。

---

## 2. 指定场景核验结果（Windows + WSL2 双端一致）

| Host | 路径 | `requestBasePath` | `logicalPath` | Title / Canonical 结果 |
|---|---|---|---|---|
| 主站 `www.medwish.com` | `/` | `''` | `/` | 主站首页长标题；`https://www.medwish.com/` |
| 主站 `www.medwish.com` | `/mx/` | `/mx` | `/` | MX 首页长标题；`https://www.medwish.com/mx/` |
| MX 独立域名 `mx.medwish.test` | `/` | `''` | `/` | MX 首页长标题；`https://www.medwish.com/mx/` |
| MX 独立域名 `mx.medwish.test` | `/mx/` | `''` | `/` | **已修复**：MX 首页长标题恢复；Canonical/`og:url` 为 `https://www.medwish.com/mx/`（无 `/mx/mx`） |
| MX 独立域名 `mx.medwish.test` | `/ssr-test` | `''` | `/ssr-test` | `SSR 测试页 \| Medwish Mexico`；无 Canonical，`noindex, nofollow` |
| MX 独立域名 `mx.medwish.test` | `/mx/non-exist` | `''` | `/non-exist` | HTTP 404；`404 - Page Not Found \| Medwish Mexico`；无 Canonical，`noindex, nofollow` |
| MX 独立域名 SPA | `/ssr-test` → `/mx/` → `/` → `/site-only` → `/mx/non-exist` | 全程 `''` | 依次为 `/ssr-test` → `/` → `/` → `/site-only` → `/non-exist` | 全程 `siteCode='mx'`，无 `/mx/mx`，12 类 Head 与 SSR 一致；错误页点击首页链接正常恢复 |

---

## 3. 修改文件清单

| 文件 | 变更类型 | 说明 |
|---|---|---|
| `utils/site.ts` | 修改 | 新增 `resolveSiteLogicalPath`，`resolveSiteContext` 按物理路由前缀计算 `logicalPath` |
| `composables/useSiteSeo.ts` | 修改 | 复用 `requestContext.logicalPath`，兜底使用当前实际站点 `siteCode` |
| `error.vue` | 修改 | 复用 `requestContext.logicalPath` 与 `resolveSiteLogicalPath` |
| `types/index.ts` | 修改 | 更新 `logicalPath` 字段注释 |
| `tests/site-utils.test.mjs` | 修改 | 新增 `resolveSiteLogicalPath`、MX 独立域名 `/mx/*` 上下文、SPA 切换矩阵共 3 个单元测试 |
| `tests/seo-spa.test.mjs` | 修改 | M33-D1 转为回归测试并补充 `/ssr-test ↔ /mx/ ↔ / ↔ /site-only ↔ /mx/non-exist` 客户端上下文断言（原正确预期不变） |
| `tests/seo-concurrency.test.mjs` | 修改 | M33-D1 并发补充测试标题更新为回归（断言不变） |
| `tests/output-isolation.test.mjs` | 修改 | MX 独立域名 `/mx/` 升级为完整 12 类 Head 契约断言，新增 `/mx/non-exist` 404 上下文与 Head 断言 |
| `tests/helpers/cdp-browser.mjs` | 修改 | `waitOrThrow` 兼容整页导航销毁旧执行上下文时的瞬态 `Promise was collected` 错误（仅测试基建稳健性，不改业务断言） |
| `M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md` | 新增 | 按 ChatGPT 审查意见更新后的批准方案 |
| `README.md` | 修改 | 更新 M33-D1 状态为已修复及逻辑路径解耦说明 |
| `TEST-REPORT.md` | 修改 | 追加本报告 |

---

## 4. 验证结果（Windows Node v24.24.0）

| 命令 | 退出码 | 结果 |
|---|---|---|
| `pnpm typecheck` | `0` | 通过，0 错误 |
| `pnpm build` | `0` | 通过（总产物 3.25 MB / gzip 733 kB），`[postbuild] artifact verified` |
| `pnpm test:site` | `0` | **80 项测试全部通过，0 失败，0 跳过**（较 M3.3 新增 3 个纯函数/客户端上下文单元测试；M33-D1 SSR、SPA、40 路并发回归全部通过；40 路并发三轮客户端在途请求重叠数量峰值均为 40） |

## 5. WSL2 Node 24 `.output` 隔离部署验证

- 环境：Ubuntu `22.04.5 LTS`，Node `v24.24.0`（`/home/medwish/tools/node-v24/bin/node`，`/proc/<pid>/exe` 核实）。
- 产物：Windows 与 Linux `.output` 均为 **43 个文件、5,737,938 字节**；无 `node_modules`、无 `package.json`、无符号链接。
- 结果：第 2 节全部 SSR 场景（含 `/mx/non-exist` 404 的序列化 `request-site-context`、Title、12 类标签、无 `/mx/mx`、无路径泄露）及 `/api/health` 全部通过（`ALL_WSL2_M331_ASSERTIONS_PASSED`）；进程、端口 `3101` 与 `/tmp/medwish-m331-verify` 已全部清理。

## 6. 失败、阻塞与未覆盖项

- 无未解决失败或阻塞项；未启动下一阶段，等待 ChatGPT 代码审查。

---

# M3.3：SPA SEO 专项测试开发实测报告（2026-12-16）

> 基线：分支 `hub-develop`，基线 Commit `477dc28742f55e1b90c6a559e510d0b366bfb8dc`。
> 批准依据：`M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md`。
> 范围约束：未升级 Nuxt（`3.21.11`）、未修改原始 `shop`、未迁移真实业务页面、未新增 npm 依赖；**未修改任何业务源码、业务配置、`package.json`、`pnpm-lock.yaml`、`.nvmrc`**。所有测试均针对本次新构建的 `.output` 产物执行。

---

## 1. 修改文件清单（仅测试与文档）

| 文件 | 变更类型 | 说明 |
|---|---|---|
| `tests/helpers/head-fixtures.mjs` | 新增 | 12 类 SEO 标签键、页面类型数量契约（`indexable` / `noindex` / `global-noindex` / `404` / `500`）与统一期望值生成器 `buildExpectedHead()` |
| `tests/helpers/head-contract.mjs` | 新增 | SSR HTML `<head>` 解析、浏览器快照归一化、12 类标签值/计数/三元组一致性断言、堆栈/服务器路径泄露扫描、MutationObserver 时间线断言 |
| `tests/helpers/cdp-browser.mjs` | 新增 | 零新增依赖的真实浏览器 CDP 会话封装（复用传递依赖 `ws@8.23.1`）、早期注入 Head 观察器（以 `document` 为根等待 `<head>` 创建）、本地 80 端口 Host 透传代理、`timeOrigin`/`loaderId`/主 Frame 导航与加载计数/HTML 文档请求数防刷新证据采集、CDP `Browser.getVersion` 浏览器版本读取 |
| `tests/helpers/concurrency-barrier.mjs` | 新增 | Node 24 40 路并发屏障：预建 `net.createConnection` Socket + `agent: null` + `createConnection: () => socket`，校验 `req.agent === null` 与 `req.socket === socket`，40/40 绑定后释放 Gate；扫描线统计客户端在途请求重叠数量峰值、客户端在途重叠窗口与响应头到达重叠窗口（`response` 事件口径） |
| `tests/helpers/http.mjs` | 修改 | `parseSiteContext` 的 `devalue/unflatten` 补充 `NuxtError` 类型还原器（解析 500 错误页序列化 payload 所需，不改变既有断言） |
| `tests/seo-spa.test.mjs` | 新增 | 浏览器 SPA SEO 专项：A、B、C1–C6、C4、C5-a、C5-b-1、C5-b-2、C5-c、D、E 及独立缺陷复现 `M33-D1` |
| `tests/seo-concurrency.test.mjs` | 新增 | 36 路 prod + 4 路 staging 共 40 路真实重叠并发 SSR（连续 3 轮，覆盖 G1–G10 与 X-Robots-Tag）、`F-XFH-1/2` 伪造 Host 头、独立 `M33-D1` 并发补充复现 |
| `tests/output-isolation.test.mjs` | 修改 | 临时目录隔离启动补充 12 类 Head 契约断言（主站 `/`、`/mx/`、`/ssr-test`、MX 独立域名 `/`/`/site-only`、404；MX 独立域名 `/mx/` 仅校验状态与站点归属，缺陷由 `M33-D1` 暴露） |
| `tests/site-runtime.test.mjs` | 修改 | 删除文件内重复的 Chrome/CDP/Host 代理实现，改为复用 `tests/helpers/cdp-browser.mjs`，原有业务断言完全不变 |
| `tests/run-all.mjs` | 修改 | 串行接入 `seo-concurrency.test.mjs` 与 `seo-spa.test.mjs` |
| `README.md` | 修改 | 补充 M3.3 测试目录、测试说明与 Node 24 验证环境说明（保留 `.nvmrc` 现状说明，注明后续统一评估） |
| `TEST-REPORT.md` | 修改 | 追加本报告 |

---

## 2. 执行环境精确记录

### 2.1 Windows 构建与测试环境

| 项 | 实际值 |
|---|---|
| 操作系统 | Microsoft Windows 11 家庭版 中文版（`10.0.26300`，Build `26300`，64-bit） |
| M3.3 实际使用 Node | `v24.24.0`，路径 `C:\Users\18352\.local\tools\node-v24.24.0-win-x64\node.exe`（官方压缩包 SHA256 校验通过） |
| pnpm | `9.15.0`，路径 `C:\Program Files\nodejs\pnpm.ps1`（通过将 Node 24 目录置于 `PATH` 最前调用，未修改全局安装） |
| 系统默认 Node（未覆盖、未使用） | `v20.20.0`，路径 `C:\Program Files\nodejs\node.exe` |
| 浏览器 | Google Chrome `122.0.6261.129`（headless=new，CDP `Browser.getVersion` 实测），路径 `C:\Users\18352\AppData\Local\Google\Chrome\Application\chrome.exe` |
| 传递依赖复用 | `ws@8.23.1`（通过 `createRequire(import.meta.url)` 引用，未写入 `package.json`） |

### 2.2 WSL2 部署回归环境

| 项 | 实际值 |
|---|---|
| 操作系统 | Ubuntu `22.04.5 LTS`（WSL2，内核 `6.18.58.1-microsoft-standard-WSL2` x86_64），用户 `medwish` |
| M3.3 实际使用 Node | `v24.24.0`，路径 `/home/medwish/tools/node-v24/bin/node`（Linux 二进制 SHA256 校验通过；`/proc/<pid>/exe` 实测指向该路径） |
| 系统默认 Node（未覆盖、未使用） | `v18.20.8`，路径 `/usr/bin/node` |
| 验证目录 | Linux 原生 `/tmp/medwish-m33-verify`（仅复制 `.output`，无 `node_modules`、无 `package.json`、无符号链接；验证后进程与目录均已清理） |

---

## 3. 三条门禁命令真实执行结果（Windows Node v24.24.0）

| 命令 | 退出码 | 真实结果 |
|---|---|---|
| `pnpm typecheck` | `0` | 通过，`tsc --noEmit` 0 错误 |
| `pnpm build` | `0` | Nuxt Client + Nitro Server 构建成功（总产物 3.23 MB / gzip 727 kB），`[postbuild] artifact verified`（静态扫描 0 残留裸包/绝对路径，隔离目录启动验证通过） |
| `pnpm test:site` | `1` | **共 77 项测试：75 通过、2 失败、0 跳过**。既有全部回归（含 40 路并发 G1–G10、C5-a/b-1/b-2/c、SPA A–E、C1–C6、D/E 及产物隔离）全部通过；2 项失败均为同一已证实业务缺陷 **M33-D1** 的 SSR/SPA 复现与并发补充复现（见第 7 节） |

---

## 4. 浏览器 SPA SEO 测试证据（Chrome 122 / CDP）

### 4.1 无刷新判定证据

- 所有 SPA 内导航断言以下控制器侧证据同时成立：`performance.timeOrigin` 严格不变、主 Frame `frameId` 与 `loaderId` 不变、主 Frame `Page.frameNavigated` 与 `Page.loadEventFired` 次数不变、本地代理收到的 HTML 文档请求数不变。
- 实测发现：同源 SPA 触发异步 chunk 加载或 History 导航时，Chrome 会对主 Frame 触发 `Page.frameStartedLoading`（不伴随新 `loaderId` 或文档请求）。因此不将 `frameStartedLoading` 作为刷新判据，避免误判。
- Head 变更由 `Page.addScriptToEvaluateOnNewDocument` 早期注入的 `MutationObserver`（先观察 `document` 等待 `<head>` 创建，再挂载 `headObserver`）记录。

### 4.2 各子测试实测结果（全部 PASS）

| 子测试 | 覆盖范围与关键证据 | 结果 |
|---|---|---|
| A. SPA 页面切换 | 主站 Host 8 步（`/` → `/ssr-test` → `/site-only` → `/mx/` → `/` → `/mx/ssr-test` 404 → `/mx/site-only` 404 → `/site-only` → `/`）+ MX 独立域名 4 步（`/ssr-test` ↔ `/site-only` → `/`），12 类标签唯一且符合契约，`siteCode`/`requestBasePath` 不串站，无 Vue 告警 | PASS |
| B. Canonical 与站点隔离 | 主站 ↔ MX 双向切换、`/mx/?utm_source=spa&gclid=abc` query 剥离、跨源真实导航至 `mx.medwish.test/site-only`（新 `loaderId` 与新 `timeOrigin`） | PASS |
| C1 / C2 | 同步守卫取消与异步守卫延迟后取消进入 `/mx/`，URL、`timeOrigin` 与 12 类 Head 保持原页面状态 | PASS |
| C3 | 快速连续点击 `/mx/` → `/` → `/site-only` + CDP `Fetch` 延迟 `/mx/` chunk 2000ms 制造竞态；最终停留在最后目标 `/site-only`，无过期 Head 覆盖 | PASS |
| C6 | CDP `Fetch.failRequest` 拦截 `site-only` 异步 chunk：`router.push('/site-only')` rejection 瞬间 URL 仍为 `/`、`timeOrigin` 不变、12 类 Head 与首页完全一致（无半更新）。**框架行为说明**：Nuxt 3.21.11 默认 `experimental.emitRouteChunkError: 'automatic'`（`nuxt/dist/app/plugins/chunk-reload.client.js`），`router.push` rejection 后约 60ms 自动执行 `window.location.href = '/site-only'` 整页重载；解除拦截后重载成功，目标页 12 类 Head 正确 | PASS（含框架默认行为差异说明） |
| C4 | SPA 进入不存在路由触发 Nuxt 404 错误页（`robots=noindex, nofollow`、无 canonical/og:url、标题带站点品牌后缀），点击错误页现有首页链接恢复首页 12 类 Head | PASS |
| C5-a | 验证生产 entry chunk（`BsrE-A6_.js`）仅导出 `createError`（键 `D`），未直接导出 `showError`/`useError`/`clearError`（已按要求如实记录）；SPA 访问 `/ssr-error-test?boom=1` 因页面 `import.meta.server` 守卫不抛错，正常渲染 200 测试页 | PASS |
| C5-b-1 | 从 `/site-only` 注册一次性 `nuxtApp._middleware.global`，抛 `createError({ statusCode: 500, fatal: true })` 触发 Nuxt 自身中间件执行链；捕获预期的 `router.push()` rejection 后立即验证错误页 12 类 Head（500 + `noindex, nofollow` + 无 canonical）；所有 `useError()` 均经 `nuxtApp.runWithContext()` 读取；点击错误页首页链接恢复，`useError()` 为 `null`，`nuxtApp._middleware.global` 数组长度恢复原值 | PASS |
| C5-b-2 | 在 `nuxtApp.runWithContext()` 内直接调用 Nuxt 3.21.11 `showError()` 等价内部链（`await app.hooks.callHook('app:error', nuxtError); app.payload.error \|\|= nuxtError`）；不导航虚构路由，立即验证错误页与 `useError()`，点击现有首页链接清除错误状态并恢复 12 类 Head | PASS |
| C5-c | 直接请求 `/ssr-error-test?boom=1` 返回真实 HTTP 500，浏览器加载后错误页与 Hydration 后 12 类 Head 一致，无 Head 水合告警 | PASS |
| D | 连续 `history.back()`/`forward()` 及混合 `go(-2)`/`go(1)` 穿过 `/`、`/mx/`、`/site-only`，每次 `location` 与 `currentRoute` 同步完成后 12 类 Head 均匹配 | PASS |
| E | 9 个入口（主站 `/`、`/ssr-test`、`/site-only`、`/mx/`、404、500；MX Host `/`、`/ssr-test`、`/site-only`）SSR 初始 HTML 与 Hydration 后 12 类 Head 深度一致；Head/SEO 相关 hydration 告警为 0 | PASS |

---

## 5. Node 24 下 40 路并发 SSR 实测数据（连续 3 轮）

每轮 40 个 ClientRequest 全部满足 `req.agent === null` 且 `req.socket === socket`（40/40 绑定成功后才释放 Barrier，未提前发送 HTTP 请求），覆盖 G1–G10（36 路 prod：28×200、4×404、4×500；4 路 staging：4×200，均带 `X-Robots-Tag: noindex, nofollow`），逐请求校验 12 类 Head、序列化 `request-site-context` 与请求标识无串站、无路径/堆栈泄露。

| 轮次 | 绑定 Socket 数 | 客户端在途请求重叠数量峰值 | `max(startTime) < min(endTime)` 客户端在途重叠窗口 | 响应头到达重叠窗口 | 分发时间差 | 批次总耗时 `batchMs` | 单请求耗时之和 `serialSumMs` | 加速比（批次/串行和） |
|---|---|---|---|---|---|---|---|---|
| Round 1 | 40 / 40 | **40** | 1.46 ms | 1.21 ms | 2.63 ms | **97.76 ms** | 3181.00 ms | **3.07%** |
| Round 2 | 40 / 40 | **40** | 1.42 ms | 1.32 ms | 2.25 ms | **84.84 ms** | 2887.99 ms | **2.94%** |
| Round 3 | 40 / 40 | **40** | 0.32 ms | 0.25 ms | 2.93 ms | **73.37 ms** | 2258.66 ms | **3.25%** |

- **指标口径说明**：
  - `firstByteTime` 实际采集自 Node `ClientRequest` 的 `'response'` 事件回调（收到响应状态行与响应头，尚未读取响应体），因此对应指标准确名称为**响应头到达重叠窗口**（40 路响应头均已到达、且最早一路响应体尚未接收完成的公共时间窗），并非网络层 TCP 首字节（TTFB）到达时间。
  - `peakConcurrency` 与 `max(startTime) < min(endTime)` 统计的是**客户端在途请求重叠数量与窗口**（请求已发出且响应体尚未接收完成）。三轮均满足客户端在途重叠峰值 `40`、`maxStart < minEnd` 及 `batchMs < 0.5 × serialSumMs`；该数据证明 40 路请求在客户端同批并发在途且响应无串站，**不直接等同于服务端 Nitro SSR 渲染函数的执行并发数**。
- `F-XFH-1`（`Host: www.medwish.com` + 伪造 `X-Forwarded-Host: mx.medwish.test`）与 `F-XFH-2`（`Host: mx.medwish.test` + 伪造 `X-Forwarded-Host: www.medwish.com`）均按真实 `Host` 输出，伪造头被忽略。

---

## 6. WSL2 Ubuntu Node 24 `.output` 部署回归结果

1. **产物一致性**：Windows `.output` 与 Linux `/tmp/medwish-m33-verify/.output` 文件数均为 **43**，总字节数均为 **5,735,948**；目录内无 `node_modules`、无 `package.json`、符号链接数为 **0**。
2. **进程隔离**：使用 `env -i PATH=/usr/bin:/bin HOME=$HOME PORT=3100 HOST=127.0.0.1 NODE_ENV=production NUXT_PUBLIC_SITE_ENV=prod NUXT_MX_HOSTS=mx.medwish.test NUXT_API_INTERNAL_BASE=http://127.0.0.1:1 /home/medwish/tools/node-v24/bin/node server/index.mjs` 启动，`/proc/<pid>/exe` 确认为 `/home/medwish/tools/node-v24/bin/node`。
3. **HTTP/SEO 断言（全部通过）**：
   - 主站 `/`、`/mx/`，MX 独立域名 `/`，主站与 MX 的 `/ssr-test`、`/site-only`（均 200），主站与 MX 404（均 404）：HTTP 状态码、`<title>`、`description`/`og:description`/`twitter:description`、`robots`、Canonical/`og:url`（可索引页恰 1 个，`noindex` 页为 0）全部符合契约；响应头无多余 `X-Robots-Tag`；无 `/mnt/`、`/home/`、`node_modules` 或堆栈泄露。
   - `/robots.txt`：`200`，`Content-Type: text/plain`，含 `User-agent: *`、`Allow: /`，无 `Sitemap:` 或 `Disallow: /_nuxt/`。
   - `/api/health`：`200`，`Content-Type: application/json`，JSON 含 `status: "ok"`、`service: "medwish-nuxt-shop"`、`version: "1.0.0"`、`timestamp`（既有接口完整字段，与方案简写 `{"status":"ok"}` 字段子集一致）。
4. **清理确认**：验证结束后 Nitro 进程已终止，端口 `3100` 已释放，`/tmp/medwish-m33-verify` 已删除。

---

## 7. 发现的缺陷、复现证据与最小修复建议（未修改业务源码）

### 7.1 M33-D1（真实业务缺陷）：MX 独立域名访问 `/mx/` 输出双 `/mx` Canonical 与默认 Title

- **复现路径**：`Host: mx.medwish.test`（MX 独立域名，`requestBasePath === ''`）请求 `/mx/`（HTTP 200）。
- **实际输出（Windows SSR/SPA、40 路并发探针、WSL2 Linux 三处一致）**：
  - `<title>`：`Medwish Mexico`（预期：`Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture`）
  - `<link rel="canonical">`：`https://www.medwish.com/mx/mx`（预期：`https://www.medwish.com/mx/`）
  - `<meta property="og:url">`：`https://www.medwish.com/mx/mx`（预期：`https://www.medwish.com/mx/`）
- **根因**：`composables/useSiteSeo.ts` 第 29–32 行使用 `ctx.requestBasePath` 剥离 `route.path`：
  ```ts
  const logicalPath = computed(() => {
    const ctx = requestContext.value
    return ctx ? stripBasePath(route.path, ctx.requestBasePath) : route.path
  })
  ```
  MX 独立域名下 `requestBasePath` 为 `''`，而路由表仍保留 `/mx` 前缀（`route.path === '/mx/'`），导致 `logicalPath` 被算成 `'/mx'` 而非 `'/'`。`utils/site.ts` 中的 `resolvePageSeoTitle` 据此未命中首页固定标题；同时 MX 站 `canonicalBasePath` 为 `'/mx'`，`buildCanonicalUrl` 基于错误的 `logicalPath='/mx'` 拼接出 `/mx/mx`。
- **最小修复建议（仅建议，待项目负责人和 ChatGPT 裁决后实施）**：在 `composables/useSiteSeo.ts` 计算 `logicalPath` 时改用站点路由基准 `ctx.routeBasePath`（MX 路由在独立域名与主站子路径下均为 `'/mx'`，主站为 `''`）替代 `ctx.requestBasePath`，或在 `ctx.requestBasePath === '' && ctx.siteCode === 'mx'` 时按 `'/mx'` 剥离。修复后 `tests/seo-spa.test.mjs` 与 `tests/seo-concurrency.test.mjs` 中的 `M33-D1` 应直接转为通过。

### 7.2 既有非 Head 现象（记录，不属于本次修改范围）

- `/ssr-test`（主站与 MX）及 404 页面初始加载存在 M2 阶段已有的 body 级 Hydration mismatch（`pages/ssr-test.vue` 中 `siteContextText` 与 `ssrDone` 在 SSR 与客户端首帧取值不同）。E 测试已单独断言 12 类 Head 在 SSR 与 Hydration 后完全一致，Head/SEO 相关 hydration 告警为 0。

---

## 8. 失败、阻塞、未覆盖项与框架差异说明

| 项 | 状态 | 说明 |
|---|---|---|
| M33-D1（`pnpm test:site` 中 2 项失败） | **未修复（业务缺陷，等待裁决）** | 已提交三端复现证据与最小修复建议；未修改业务源码，未修改正确预期值 |
| Entry chunk 导出限制 | 已如实记录，未阻塞 | 当前构建 entry chunk 未导出 `showError`/`useError`/`clearError`；C5-b 通过 Nuxt 运行时 `nuxtApp.runWithContext()`、`_middleware.global` 与 `app:error` + `payload.error` 内部链完成真实浏览器验证 |
| C6 框架默认行为差异 | 已如实记录，断言通过 | Nuxt 3.21.11 默认 `experimental.emitRouteChunkError: 'automatic'`，异步路由 chunk 失败时先 reject 再由框架自动整页重载目标路径；与方案中“loaderId 始终不变”的理想假设存在框架级差异，非业务代码缺陷 |
| `package.json` `engines.node` | 未修改（按约束） | 当前为 `>=20.19.0 <21.0.0`，与 `.nvmrc` 的 `20.20.0` 一致；M3.3 在 Node 24 下实测无兼容性问题，后续版本统一调整另行评估 |
| 未覆盖边界 | 明确说明 | 未接入真实生产 MX 域名（`mx.medwish.com`）与真实 Nginx 进程（本机无 Nginx）；真实后端接口在测试中统一指向 `127.0.0.1:1` 不可达地址以隔离外部依赖，未验证登录态业务页面 SEO（业务页面尚未迁移） |

---

# M2.5.3：生产构建产物自包含与 Linux 部署可移植性修复（2026-12-15）

> 基线：`24f4665e000b46e270c210a9df537a22b4cbc39c`（M2.5.2.1）。修复 Kimi 3 验收发现的 Critical 问题 F1：单独复制 `.output` 到无 `node_modules` 环境时 SSR 页面 500。

## 1. 根因分析

1. **`vue-bundle-renderer` 未进入 `.output`**：
   - Nuxt SSR HTML 渲染器（`server/chunks/routes/renderer.mjs`）由 Nitro Rollup 打包。Nitro 2.14.0 默认把 `nodeModulesDirs`（构建机 `node_modules` 绝对路径）加入 `external` 规则（`score = 1000 + 路径长度`）。
   - 原配置 `inline: [/./]` 中字符串/正则 matcher 的优先级（`score <= 1000`）**低于** `nodeModulesDirs` 外部规则，因此 `vue-bundle-renderer/runtime`、`unhead/*`、`vue/server-renderer`、`devalue`、`@vue/shared` 被判定为外部依赖。
   - 同时 `externals.trace: false` 跳过了 `@vercel/nft`（`nodeFileTrace`）依赖追踪与复制，导致这些裸包导入被原样保留在产物中，干净目录下找不到包而 500。
2. **`perfect-debounce` 出现构建机绝对路径 `file://D:/...`**：
   - Vite 7.3.8 的 SSR 外部化判断读取 `environments.ssr.resolve.noExternal`（兼容旧版 `ssr.noExternal`），而非顶层 `resolve.noExternal`。异步页面 chunk（如 `ssr-test-*.mjs`）中 Nuxt `asyncData.js` 引入的 `perfect-debounce` 被 Vite SSR 外部化，生成指向构建机 `node_modules/.pnpm/...` 的绝对路径导入。
   - 进入 Nitro Rollup 后，`file://D:/...` 被 `pathe.normalize` 转为 `file:/D:/...`，同样因 `nodeModulesDirs` 外部规则优先级更高且 `trace: false` 而保留为外部绝对路径。
3. **Nuxt Vite SSR 与 Nitro 构建边界**：
   - 第一阶段 `@nuxt/vite-builder`（Vite SSR）产出 `.nuxt/dist/server/**`，需通过 `environments.ssr.resolve.noExternal = true` 禁止 Vite 外部化第三方包。
   - 第二阶段 Nitro Rollup 将 `.nuxt/dist/server` 与 `server/` 中间件/API 打包为 `.output/server/**`，需使用高优先级函数 matcher（`score = 10000`，高于 `nodeModulesDirs` 的字符串外部规则）配合 `trace: false`，将所有非 `node:*` 模块内联。

## 2. 修复与增强验证

- `nuxt.config.ts`：
  - `vite:extendConfig` 在 `isServer` 时设置 `environments.ssr.resolve.noExternal = true`（兼容设置 `ssr.noExternal = true`）。
  - `nitro.externals` 保持 `trace: false`，`inline` 改为 `[(id) => !id.startsWith('node:')]`（函数 matcher 默认 score=10000，覆盖所有 `nodeModulesDirs` 外部规则）。
- `scripts/postbuild.mjs`：
  - 静态扫描：去除注释后检查所有 `.mjs/.js/.cjs` 的真实 `import` / `export ... from` / `import()`，禁止残留非 `node:` 裸包导入与 `file://D:/`、`D:/git`、`C:/Users` 等构建机路径。
  - 隔离运行：将 `.output` 复制到系统临时目录（无 `node_modules`），启动 Nitro 并实测 `/`、`/mx/`、MX 独立域名 `/`、`/ssr-test`、`/non-exist-page-test`（404）、`/api/health`（200 JSON），出现 500 或模块解析错误立即失败。
- 新增 `tests/output-isolation.test.mjs`（3 项子测试，含扫描器负向样本验证），接入 `pnpm test:site`。

## 3. 构建与运行验证结果

- **Windows 构建**：`pnpm typecheck` 0 错误；`pnpm build` 通过（总产物 3.23 MB / gzip 726 kB），postbuild 静态扫描与隔离目录 6 组 HTTP 请求全部通过。
- **全量回归**：`pnpm test:site` **49/49 通过，0 失败，0 跳过**（原有 45 项全部通过 + 新增 4 项产物自包含/隔离运行测试）。
- **Linux 实际验证**：
  - 环境：WSL2 `Ubuntu 22.04.5 LTS`（Linux kernel `6.18.58.1-microsoft-standard-WSL2` x86_64，systemd），Node `v20.20.0`（另用系统 Node `v18.20.8` 验证同样通过）。
  - 方式：仅将 Windows 构建的 `.output` 复制到 Linux 原生 `/tmp/medwish-linux-verify/.output`，不挂载项目根目录、无 `node_modules`，执行 `node server/index.mjs`。
  - 结果：`/`（主站）200、`/mx/`（MX 子路径）200、`/`（MX 独立域名 `mx.medwish.test`）200、`/ssr-test` 200、`/non-exist-page-test` 404、`/api/health` 200 JSON；日志无任何模块解析错误。
- **产物目录结构**：
  ```
  .output/
  ├── nitro.json
  ├── public/                  # 客户端静态资源（_nuxt/*.js、builds/meta）
  └── server/
      ├── index.mjs            # Nitro Node 入口（唯一启动文件）
      └── chunks/
          ├── _/               # nitro.mjs、error-500.mjs、shared.cjs.prod.mjs
          ├── build/           # server.mjs（Vue/Nuxt SSR bundle）、页面 chunk、client.precomputed.mjs、styles.mjs
          ├── routes/          # renderer.mjs（含 vue-bundle-renderer/unhead/devalue）、api/health.get.mjs
          └── virtual/         # _virtual_spa-template.mjs
  ```

---

# M2.5.2.1：运行时 dev MX Host 白名单校验修复（2026-12-15）

> 基线：`66945c87ed3f3a2ae329340b842d3fb3bc6623a2`（M2.5.2）。修复仅设置 `NUXT_PUBLIC_SITE_ENV=dev` 时 `assertDevMxHosts()` 未在启动阶段执行的问题。

## 1. 修改内容

1. **启动时统一校验完整 MX 白名单**：`server/middleware/site.ts` 在 Nitro 模块初始化时通过无参 `useRuntimeConfig()`（Nitro 2.14.0 在模块加载时已完成 `applyEnv` 并 `_deepFreeze`）解析最终 `STARTUP_SITE_ENV`（`NUXT_PUBLIC_SITE_ENV` > `NUXT_SITE_ENV` > `runtimeConfig.public.siteEnv`），合并 `runtimeConfig.public.mxAllowedHosts` 与 `NUXT_PUBLIC_MX_ALLOWED_HOSTS` / `NUXT_MX_HOSTS` / `NUXT_MX_ALLOWED_HOSTS` 为 `STARTUP_MX_HOSTS`，统一执行 `assertDevMxHosts(STARTUP_MX_HOSTS, STARTUP_SITE_ENV)`。dev 环境注入非本地 MX Host 时进程非零退出（fail-fast）。
2. **RuntimeConfig 只读**：移除 `config.public.siteEnv = siteEnv` 写操作，改为 `event.context.siteEnv` → `useSite()` 写入 `useState('site-env')`，客户端 `plugins/site.client.ts`、`SiteInfoCard.vue`、`pages/site-only.vue` 统一读取 `useSite().siteEnv` 与 `useSite().mxAllowedHosts`，SSR 与 SPA 环境判断同源。

## 2. 验证结果

- `pnpm typecheck`：通过，0 错误。
- `pnpm build`：通过（`[postbuild] artifact verified`）。
- `pnpm test:site`：**45/45 通过，0 失败，0 跳过**（原有 37 项全部通过 + 新增 8 项 M2.5.2.1 真实生产构建产物启动测试）。
- 真实构建产物启动注入验证：
  - `NUXT_PUBLIC_SITE_ENV=dev` + `NUXT_MX_HOSTS=mx.medwish.com` / `NUXT_PUBLIC_MX_ALLOWED_HOSTS=mx.medwish.com` / `NUXT_MX_ALLOWED_HOSTS=mx.medwish.com`：均拒绝启动（非零退出）。
  - `NUXT_SITE_ENV=prod` 无法绕过 `NUXT_PUBLIC_SITE_ENV=dev` 校验；仅设 `NUXT_SITE_ENV=dev` 时也按 dev 拒绝正式 MX Host。
  - `NUXT_PUBLIC_SITE_ENV=dev` + `mx.medwish.test`、`NUXT_PUBLIC_SITE_ENV=prod` + `mx.medwish.com`、`NUXT_PUBLIC_SITE_ENV=staging` + 合法 MX Host：均正常启动，SSR 序列化 `site-env` 正确，浏览器 SPA 切换前后环境一致。

---

# M2.5.2：多站点上下文初始化与运行时配置收尾（2026-12-15）

> 基线：`68222a6c0520d27cdf0380d15d15b224a7313f62`（M2.5.1）。不推翻 M2.5 路由架构、不升级 Nuxt、不迁移业务页面、不使用 ClientOnly 或关闭 SSR、不新增依赖。

## 1. 修改内容

1. **全局站点上下文初始化**：`useSite()` 作为唯一初始化入口，SSR 从 `event.context.site` / `event.context.mxAllowedHosts` 同步写入 `useState('request-site-context')`、`useState('site')`、`useState('mx-allowed-hosts')`；`app.vue` 首行调用 `useSite()`，不依赖页面是否调用 `useSitePath()`。新增仅调用 `useSite()` 的测试页 `pages/site-only.vue`。
2. **统一 `siteEnv` 运行时环境变量**（M2.5.2.1 起改为只读 runtimeConfig + `useState('site-env')` 下发）：首选 `NUXT_PUBLIC_SITE_ENV`，保留 `NUXT_SITE_ENV` 兼容别名（启动时解析，且仅在显式设置时生效，避免构建期默认值覆盖启动时 `NUXT_PUBLIC_SITE_ENV`）。保证服务端 `X-Robots-Tag` 与客户端 SPA 判断一致。
3. **H3 类型与可执行 TS 检查**：`types/index.ts` 的 `H3EventContext` 增加 `mxAllowedHosts?: string[]`，并补充 `vue-router` `RouteMeta.site` 类型；新增 `types/node-shims.d.ts`（最小 Node 声明，无 `any` 绕过）与 `pnpm typecheck`（`tsc --noEmit`）；顺带修复 `nuxt.config.ts`（Vite readonly `server` 与 `rewrite` 类型）、`config/mx-routes.ts`（`readdirSync` entry 类型）和 `types/api.ts`（`FetchOptions` 泛型与 Nitro `$fetch.raw` 的 `retryDelay` 类型冲突）。
4. **客户端同步时机**：`plugins/site.client.ts` 改为 `router.afterEach((to, _from, failure) => { if (failure) return ... })`，仅在导航成功时提交上下文，保留 `page:finish` 兜底。

## 2. 验证结果

- `pnpm typecheck`（`tsc --noEmit`）：**通过，0 错误**。
- `pnpm build`：**通过**（Nuxt 3.21.11 / Nitro 2.14.0，`[postbuild] artifact verified`）。
- `pnpm test:site`：**37/37 通过，0 失败，0 跳过**（原有 29 项全部通过 + 新增 `tests/site-runtime.test.mjs` 1 项 `normalizeSiteEnvironment` 单测、3 项真实 Nitro 启动环境测试、3 项真实 headless Chrome 场景；浏览器测试需独占 `127.0.0.1:80` 本地 Host 代理，`tests/run-all.mjs` 已设置 `--test-concurrency=1` 串行执行测试文件）。
- 新增真实生产构建产物验证：
  1. 构建默认 prod 后，启动时设 `NUXT_PUBLIC_SITE_ENV=staging`：`staging.medwish.com/site-only` 返回 `X-Robots-Tag: noindex, nofollow`，且 `window.__NUXT__.config.public.siteEnv === 'staging'`；浏览器中 `/` ↔ `/mx/` SPA 切换 `siteEnv` 始终为 `staging`，无水合告警。
  2. 同一产物启动时设 `NUXT_PUBLIC_SITE_ENV=prod`：`www.medwish.com` 与 `mx.medwish.test` 无 `noindex`，未知 Host 仍输出 `noindex, nofollow`。
  3. 兼容别名 `NUXT_SITE_ENV=staging` 启动时同样生效并同步客户端；两者同时设置时 `NUXT_PUBLIC_SITE_ENV` 优先。
  4. 仅调用 `useSite()` 的 `/site-only`：主站 `/` ↔ `/mx/` SPA 双向切换无整页刷新；注册 `beforeEach` 取消进入 `/mx/` 的导航后，URL 与 `request-site-context` / `site` 均保持主站不变；MX 独立域名 `mx.medwish.test` 保持 `siteId=1, requestBasePath=''`。

---

# M2.5.1：客户端多站点上下文切换修复（2026-12-15）

> 基线：`5f0d475`（M2.5）。不推翻 M2.5 路由架构、不升级 Nuxt、不迁移业务页面、不使用 ClientOnly 或关闭 SSR。

## 1. 问题根因

`useSite()` 与 `useSitePath()` 依赖首次 SSR 写入的 `useState('site')` / `useState('request-site-context')`。客户端通过 `NuxtLink` / `router.push()` 无刷新切换路由时不会重新执行 `server/middleware/site.ts`，导致从主站 `/` 进入 `/mx/`（或反向返回）后 `siteId`、`requestBasePath` 与站内链接前缀滞留。此外 `resolveSitePath('/mx', '/mx')` 原先返回 `/mx`，未统一为 `/mx/`。

## 2. 修复方案

1. **路由元信息标记**：`config/mx-routes.ts` 在 `pages:extend` 克隆 MX 路由（含全部子路由）时写入 `meta.site = 'mx'`，主站路由无此标记，业务页面源码零改动。
2. **客户端上下文同步插件**：新增 `plugins/site.client.ts`，在 `router.beforeResolve`（导航确认前、页面渲染前）与 `page:finish`（前进/后退与异步 chunk 兜底）调用纯函数 `resolveClientSiteContext`，同步更新同一个 `useState('request-site-context')` 与 `useState('site')`。
3. **独立域名防误切与运行时配置统一**：
   - `siteEnv` / `mxAllowedHosts` 统一放入 `runtimeConfig.public`（兼容 `NUXT_PUBLIC_SITE_ENV` / `NUXT_SITE_ENV`、`NUXT_PUBLIC_MX_ALLOWED_HOSTS` / `NUXT_MX_HOSTS`），服务端与客户端读取同一来源。
   - 由于 Nuxt 对 `runtimeConfig.public` 中的数组会保留构建期内联值，SSR 首屏额外通过 `useState('mx-allowed-hosts')` 下发 Nitro 运行时实际生效的白名单，客户端据此准确识别 MX 独立域名（`mx-host`），即使访问主站路由 `/` 也保持 `siteId=1, requestBasePath=''`。
4. **尾斜杠规范**：`resolveSitePath('/mx', '/mx')` 与 `resolveSitePath('/mx', '/mx/')` 均返回 `'/mx/'`。

## 3. 修改文件清单

| 文件 | 变更 |
|---|---|
| `plugins/site.client.ts`（新增） | 监听 `beforeResolve` / `page:finish`，同步 SPA 路由切换后的站点上下文 |
| `utils/site.ts` | 新增 `resolveClientSiteContext` 纯函数；`parseMxHosts` 支持数组与字符串双输入 |
| `composables/useSite.ts` | SSR 首屏将 `event.context.mxAllowedHosts` 写入 `useState('mx-allowed-hosts')` |
| `composables/useSitePath.ts` | `resolveSitePath('/mx', '/mx')` / `'/mx/'` 统一返回 `'/mx/'` |
| `config/mx-routes.ts` | 克隆的 MX 路由及子路由写入 `meta.site = 'mx'` |
| `nuxt.config.ts`、`server/middleware/site.ts`、`.env.example` | `siteEnv` / `mxAllowedHosts` 统一至 `runtimeConfig.public`，运行时白名单挂载到 `event.context.mxAllowedHosts` |
| `components/SiteInfoCard.vue` | 基础测试组件输出 `data-testid="site-state"` 与 `router.push('/mx/')` 测试按钮，供浏览器自动化断言 |
| `tests/site-path.test.mjs`、`tests/site-utils.test.mjs`、`tests/nitro-lifecycle.test.mjs` | 新增 `/mx/` 尾斜杠、`resolveClientSiteContext` 单测与真实 Chrome SPA 双向切换测试 |

## 4. 实际测试报告

- `pnpm build`：通过（Nuxt 3.21.11 / Nitro 2.14.0，`[postbuild] artifact verified`）。
- `pnpm test:site`：**29/29 通过，0 失败，0 跳过**。
- 真实 headless Chrome SPA 验证项（全部 PASS）：
  1. 主站 `www.medwish.com/`：`siteId=0`、`siteCode=main`、`requestBasePath=''`、`homeLink='/'`。
  2. 点击按钮触发 `router.push('/mx/')`：`window.__spaMarker` 保留（无整页刷新），上下文变为 `siteId=1`、`siteCode=mx`、`requestBasePath='/mx'`、`language=es`、`currency=MXN`、`homeLink='/mx/'`。
  3. SPA `router.push('/')` 返回主站：无整页刷新，恢复 `siteId=0`、`requestBasePath=''`、`homeLink='/'`。
  4. 主站 `/` ↔ `/ssr-test` NuxtLink 双向 SPA 跳转、`/mx/` SSR 首屏后 SPA 返回 `/`：上下文与链接一致，`window.__vueWarnings` 为空，无水合告警。
  5. MX 独立域名 `mx.medwish.test/`：首屏与 SPA 跳转 `/ssr-test` → `/` 后均保持 `siteId=1`、`siteCode=mx`、`requestBasePath=''`、`homeLink='/'`，未误切主站。

---

# M2.5 自动化测试与构建报告（2026-12-14）

> 测试环境：Windows / Node 20.20.0 / pnpm 9.15.0 / Nuxt 3.21.11 / Nitro 2.14.0 / Vue 3.5.47 / headless Chrome（CDP）
> 测试方式：真实 `pnpm build` 生成 `.output` 后，启动 `.output/server/index.mjs` 子进程时才注入 `NUXT_MX_HOSTS=mx.medwish.test`、`NUXT_SITE_ENV=prod`；使用 `node:http`（透传真实 Host 头）、headless Chrome（CDP）与 `node:test` 实际执行。
> 持久化测试位于 `tests/`，可通过 `pnpm test:site` 重复执行；未新增任何 npm 依赖，未修改原始 `shop` 目录、登录/Token/购物车逻辑，未迁移业务页面。

## 一、分步实施记录（按修订版第 11 节顺序）

| 步骤 | 修改文件 | 具体变更 | 验证结果 |
|---|---|---|---|
| Step 1 | `utils/site.ts`、`config/sites.ts`、`composables/useSitePath.ts`（新增）、`nuxt.config.ts` | 补齐 `/api`、`/dev-api`、`/_nuxt` 裸根路径边界；新增 `parseMxHosts`（兼容逗号与 JSON 数组）与 `assertDevMxHosts`（dev 仅允许 `localhost` / `*.localhost` / `*.test`）；新增 `resolveSitePath` 纯函数与 `useSitePath()`（query-only 定位站点根，外部 URL / 纯 hash 不加 `/mx`，防重复 `/mx`） | 单元测试全部通过；dev 注入正式域名启动产物退出码 1 |
| Step 2 | `config/mx-routes.ts`（新增）、`nuxt.config.ts`、`pages/mx/index.vue`（删除） | 注册 `pages:extend`：校验 `pages/mx/` 无残留文件（有则列出清单并 throw），克隆主站路由为 MX 路由（排除 `/ssr-test`）；注册 `pages:resolved` 强断言（首页同文件、alias 唯一归属、主站不继承 MX 路径/alias、path/name 唯一、无 `mx-mx-`） | 残留 `pages/mx/_probe.vue` 时 `pnpm build` 在 `pages:extend` 报错中断（exit 1）；正常构建通过 |
| Step 3 | `server/middleware/site.ts`、`components/SiteInfoCard.vue`、`pages/ssr-test.vue`、`error.vue` | `NUXT_MX_HOSTS` 在 Nitro 进程启动加载模块时解析一次（无常量外可变状态）；`/mx` → `/mx/` 308 收紧为 `matchedBy === 'mx-path'`；基础导航统一使用 `sitePath()`；修复 `SiteInfoCard` 既有 `ssrStatus` 首帧水合不一致 | 真实产物启动后注入 `NUXT_MX_HOSTS` 生效，无需重新 build；headless Chrome 水合零告警 |
| Step 4 | `tests/`（新增 6 个文件）、`package.json`、`.env.example` | 新增持久化测试 `test:site`（esbuild 编译纯 TS + `node:test` + 真实 `.output/server/index.mjs` 子进程 + headless Chrome CDP） | `pnpm build` 通过；`pnpm test:site` **28/28 通过，0 失败，0 跳过** |

## 二、构建产物验证（`pnpm build`）

- 构建命令：`$env:NODE_OPTIONS='--max-old-space-size=4096'; pnpm build`（构建前未设置 `NUXT_MX_HOSTS` / `NUXT_SITE_ENV`）。
- 结果：成功（Client built + Server built + `[postbuild] artifact verified`）。
- 源码复用验证：`.output/server/chunks/build/pages-Ce3isC2E.mjs` 中仅包含 `components/SiteInfoCard.vue` 与 `pages/index.vue` 各一份；`/`、`/index`、`/mx`、`/mx/index` 均指向该 chunk，未生成任何 `pages/mx/*` 副本或 `mx-mx-*` 路由。
- chunk 说明（按修订版验收口径）：同一页面源码复用为必须保证项（已通过 `pages:resolved` 断言 `file` 一致保证）；本次构建主站首页与 MX 首页恰好被打包进同一 chunk `pages-Ce3isC2E.mjs`，chunk 文件名与数量不作为核心功能验收标准。

## 三、持久化自动化测试实际执行结果（`pnpm test:site`）

纯 TS 模块由项目已有 `esbuild` 编译到 `node_modules/.cache/medwish-tests/`；Nitro 生命周期测试真实 `spawn` `.output/server/index.mjs`。HTTP 请求使用 `node:http`（Node 20 全局 `fetch`/undici 会忽略自定义 `Host` 头）。

### A. 路由克隆与构建断言（`tests/mx-routes.test.mjs`）

| # | 测试项 | 实际结果 | 耗时 |
|---|---|---|---|
| 1 | 静态页、动态参数、多级嵌套、catch-all 复用同一 file，name 加 `mx-` 前缀，子路由保持相对 path | PASS | 3.77 ms |
| 2 | `pages:resolved` 断言：缺 MX 首页、重复 name/path、主站继承 MX alias、主站抢注 `/mx/index`、`mx-mx-` 双重前缀均抛错 | PASS | 1.66 ms |
| 3 | `pages/mx/` 目录强校验：残留 `index.vue` 或任意其他页面文件均列出清单并抛错，清理后通过 | PASS | 45.50 ms |

### B. 真实生产构建产物 Nitro 生命周期 + CSR（`tests/nitro-lifecycle.test.mjs`）

| # | 测试项 | 实际结果 | 耗时 |
|---|---|---|---|
| 4 | 未注入 `NUXT_MX_HOSTS` 的进程访问 `mx.medwish.test/` 不识别为 MX（`fallback` + `noindex`） | PASS | 831.54 ms |
| 5 | 启动后注入 `NUXT_MX_HOSTS`：主站 Host + `/` 返回主站首页（200，`siteId=0`，无 `noindex`） | PASS | 511.92 ms |
| 6 | 主站 Host + `/mx/` 命中同一首页源码（200，`siteId=1`，`basePath=/mx`，`es`/`MXN`） | PASS | 12.69 ms |
| 7 | MX 独立域名 Host + `/` 直接命中 MX 首页（200，不跳转，`requestBasePath=""`，链接无 `/mx` 前缀） | PASS | 7.33 ms |
| 8 | 主站 `/mx?utm_source=test` 308 重定向到 `/mx/?utm_source=test` 且保留 query | PASS | 2.26 ms |
| 9 | 主站 `/mx/index` 命中 MX 首页 alias（200，`siteCode=mx`） | PASS | 7.01 ms |
| 10 | 主站 `/index` 命中主站首页 alias（200，`siteCode=main`） | PASS | 6.30 ms |
| 11 | 未知 Host / staging Host 输出 `noindex, nofollow`，伪造 `X-Forwarded-Host` 被忽略 | PASS | 32.71 ms |
| 12 | `/api/health`、`/api`、`/dev-api`、`/_nuxt`、`/favicon.ico`、`/robots.txt` 无 `noindex`；`/mxshop` 404 不误判为 MX | PASS | 49.49 ms |
| 13 | 404 页面：主站与 MX 独立域名均保留各自站点上下文与正确 Canonical | PASS | 12.89 ms |
| 14 | `/ssr-test`（未克隆）在 MX 独立域名下仍按请求识别 MX 上下文 | PASS | 34.93 ms |
| 15 | 40 路主站 / MX 子路径 / MX 独立域名 / 未知 Host 混合并发请求零串站 | PASS | 103.20 ms |
| 16 | headless Chrome CSR：主站 `/` ↔ `/ssr-test` SPA 跳转无整页刷新（`window` 标记保留）、无水合告警；`/mx/` 生成 `/mx/` 链接，独立域名生成 `/` 链接 | PASS | 5376.03 ms |

注：CSR 测试使用本机 Chrome（`--host-resolver-rules` 将 `www.medwish.com` / `mx.medwish.test` 映射到 `127.0.0.1:80`，再由本地临时 HTTP 代理原样透传 `Host` 头到随机端口 Nitro），浏览器地址栏保留真实测试域名。

### C. 站内路径生成（`tests/site-path.test.mjs`）

| # | 测试项 | 实际结果 | 耗时 |
|---|---|---|---|
| 17 | 根路径与空路径（`''` / `'/'` → `'/'` 或 `'/mx/'`） | PASS | 1.98 ms |
| 18 | 内页自动补 `/mx`、去尾斜杠、保留 query 与 hash | PASS | 0.26 ms |
| 19 | 防重复添加 `/mx`，且 `/mxshop` 相似前缀不误判 | PASS | 0.29 ms |
| 20 | query-only（`'?id=8'` / `'?id=8#spec'`）定位到站点根路径（`'/?id=8'` / `'/mx/?id=8'`） | PASS | 0.17 ms |
| 21 | 纯 hash（`'#spec'`）原样保留当前页锚点 | PASS | 0.14 ms |
| 22 | 外部 URL（`https://`、`http://`、`//`、`mailto:`、`tel:`、`javascript:`）不添加 `/mx` | PASS | 0.18 ms |

### D. 站点识别与环境边界（`tests/site-utils.test.mjs`）

| # | 测试项 | 实际结果 | 耗时 |
|---|---|---|---|
| 23 | `isPageRequestPath`：`/api`、`/dev-api`、`/_nuxt` 裸根路径及子路径、静态资源、内部路径均非页面请求 | PASS | 1.07 ms |
| 24 | `normalizeHost`：端口、大写、尾部点与 IPv6 规范化 | PASS | 0.18 ms |
| 25 | `parseMxHosts` + `assertDevMxHosts`：JSON/逗号解析；dev 拒绝正式域名，staging/prod 放行 | PASS | 1.14 ms |
| 26 | 站点识别：主站、MX 子路径、MX 独立域名、未知 Host、staging Host、`/mxshop`、`/cartoon` 边界 | PASS | 0.98 ms |
| 27 | 生产环境未进入白名单的 MX Host 仍按 `fallback` 处理并 `noindex`（防串站） | PASS | 0.17 ms |

### E. 真实命令行负向验证

| # | 验证项 | 实际结果 |
|---|---|---|
| 28 | `NUXT_SITE_ENV=dev NUXT_MX_HOSTS=mx.medwish.com node .output/server/index.mjs` | 进程拒绝启动，exit code = 1，抛出 `only allows localhost, *.localhost or *.test` |
| 29 | 创建 `pages/mx/_probe.vue` 后执行 `pnpm build` | 构建中断，exit code = 1，输出 `[pages:extend] Legacy pages/mx/ directory still contains files...` |

**汇总：`node --test` 统计 `# tests 28` / `# pass 28` / `# fail 0` / `# skipped 0`。**

## 四、未解决风险与使用约束

1. **`useSitePath()` 的 query-only 语义**：`sitePath('?id=8')` 按方案定义定位到站点根路径（`/?id=8` 或 `/mx/?id=8`），不会保留当前页面路径。后续业务页面若需在保留当前路径的前提下修改 query，必须使用 `useRoute()` + `useRouter().replace({ path: route.path, query: ... })`。
2. **测试辅助页 `/ssr-test` 不参与克隆**：`cloneMxRoutes` 显式排除 `/ssr-test`，因此主站 `/mx/ssr-test` 不在路由表中（匹配 404）；独立域名 `/ssr-test` 可正常访问（与主站共用 `/ssr-test`）。M3 迁移真实业务页面时不得排除业务页面。
3. **`pages/mx/` 目录强约束**：后续若误建 `pages/mx/` 并放入任何文件，构建会直接失败并列出文件清单，需人工删除后构建。
4. **动态 / 嵌套 / catch-all 路由验证范围**：当前仓库仅有 `/`、`/ssr-test` 两个页面（无商品、动态、嵌套、catch-all 实体页面），本阶段通过路由表克隆单测（含 `:id()`、多级 children、`:pathMatch(.*)*`）+ 首页源码复用验证覆盖；未在 `pages/` 残留临时业务探针页面。M3 接入真实业务页面后需补充对应的真实 HTTP 路由回归。
5. **本地 CSR 测试端口依赖**：headless Chrome 验证需要本地 `127.0.0.1:80` 可临时绑定（当前环境已实测通过）；若运行机器 80 端口被占用或缺少 Chrome/Edge，CSR 子测试会明确报错或跳过（本次为实际执行通过）。
6. **生产 Nginx 配置未改动**：真实 MX 域名尚未确定，`config/sites.ts` 中 `prod` MX 白名单仍为空；上线前需审批域名并同步配置 Nginx `server_name` 与 `NUXT_MX_HOSTS`。

---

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
