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
