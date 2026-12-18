# M3：SEO 基础能力完善——实施方案（修订版）

> 版本：REVISED（2026-12-15）
> 审查基线：GitHub 远端 `sumorang/medwish-nuxt-shop` 的 `develop` 分支 HEAD：**`ff983864fe7f777bc33d31e64b49ddf767f95bb5`**（已与本地 `hub-develop` 核对一致）
> 文档性质：根据项目负责人与 ChatGPT 审查意见修订的实施方案，**不包含任何代码、配置、测试或依赖修改，不创建开发 Commit**。
> 前序文档：`M3-SEO-IMPLEMENTATION-PLAN.md`（本文件为正式修订版）

---

## 修订说明（逐条对应 7 项审查意见）

1. **MX 语言与 SEO 语言声明**：
   - 已修正。主站与 MX 的 `<html lang>` 统一固定为 **`en`**，`og:locale` 统一固定为 **`en_US`**。
   - 删除了原方案中 MX 使用 `es-MX` 的表述。明确 MX 的西班牙语仅由客户端 Google Translate 翻译，不改变现有翻译方案；在真正实现西班牙语 SSR 之前，绝不将英文 SSR 内容声明为 `es-MX`。MX 使用独立英文 Title/Description（见第 6 条来源说明）。
2. **明确 Robots 的两层实现机制**：
   - **A. 全站级 Robots（服务端请求阶段可判定）**：未知 Host、staging 环境，由 `server/middleware/site.ts` 负责，同时输出 HTTP `X-Robots-Tag: noindex, nofollow` 和写入 `event.context.site.robotsDirective`，供全局 SEO 输出同名 HTML `<meta name="robots">`。
   - **B. 页面级 Robots（依赖路由/页面信息）**：测试页、404/500 错误页、私人/交易页、`meta.seo.noindex`，由页面 SEO 管理机制负责。明确指出 `server/middleware/site.ts` 执行时**没有** `route.meta`，不声称能直接读取 `definePageMeta`。
   - **HTTP 响应头边界**：页面级 noindex 默认仅保证 **HTML `<meta name="robots">`**。如需同步输出 HTTP `X-Robots-Tag`，只能由页面/错误页在 SSR `setup` 中通过 `useRequestEvent()` 显式调用 H3 `setHeader()`（Nuxt 默认非流式 SSR 在 `renderToString` 完成后才发送响应头，技术上可行），不作为中间件能力；本阶段 M3.1/M3.2 以 HTML robots meta 为验收标准，HTTP 响应头同步列为可选增强并需实测验证，不夸大同步范围。
3. **明确 `error.vue` 的 SEO 独立处理**：
   - 已通过 Nuxt 3.21.11 源码（`nuxt/dist/app/components/nuxt-root.vue`，编译于 `.nuxt/dist/server/server.mjs` L42264–L42274）证实：当 `useError()` 非空时，`NuxtRoot` 直接渲染 `error.vue`，**跳过 `app.vue`**。
   - 因此明确：`app.vue` 的 `useSiteSeo()` 只覆盖普通页面；`error.vue` 独立设置 `title`、`description`、`robots: 'noindex, nofollow'`，不输出 Canonical，并补充 `noindex` 的 HTTP 响应头边界说明与实测要求。
4. **F3（`//mx/` 路由告警）移出 M3**：
   - 已从 M3.3 及所有任务清单中删除 `//mx/` 修复任务，留待后续路由与部署整理阶段处理，M3 不触碰路由克隆与路径拼接逻辑。
5. **统一 Canonical 规则**：
   - 已改为唯一确定规则：正式主站可信 Host、正式 MX 子路径、正式 MX 独立域名**输出统一 Canonical**；**未知 Host 与 staging 一律不输出 Canonical**，且 `noindex, nofollow`。删除了原方案中 staging “输出或不输出”的模糊描述。
6. **默认 SEO 文案必须有真实来源**：
   - 已只读核实原 `shop` 项目：首页文案位于 `shop/src/views/index.vue` L722–L743（`useMeta` 默认值与 `fnGetSeoData()` 内硬编码对象），静态 HTML 标题位于 `shop/index.html` L28。
   - 原项目**没有** MX 独立的西班牙语 SEO 文案（MX 仅通过 `.env.site.mx` 设置站点 ID/Code 并复用同一套英文首页文案，客户端 Google Translate 翻译）。修订版如实列出英文原文、字段路径与语言，不编造西语文案。
7. **robots.txt 与 sitemap.xml**：
   - 本阶段实现动态 `/robots.txt`：未知 Host 与 staging 输出 `User-agent: *\nDisallow: /`；正式主站与 MX 使用一致、明确的正式抓取规则（允许公开页面抓取，禁止 `/api/`、`/dev-api/`、`/_nuxt/`、`/cart`、`/login` 等私人/接口路径）。
   - **不声明 `Sitemap:` 指令**，因为 `/sitemap.xml` 尚不存在，待业务页面与数据接口迁移后再单独规划。

---

## 目录

- [一、审查基线与已核实的关键事实](#一审查基线与已核实的关键事实)
- [二、A. 当前代码审查报告](#二a-当前代码审查报告)
- [三、B. 技术方案](#三b-技术方案)
  - [3.1 总体架构与 API 分工](#31-总体架构与-api-分工)
  - [3.2 语言与区域声明（统一 `en` / `en_US`）](#32-语言与区域声明统一-en--en_us)
  - [3.3 Canonical URL 唯一规则](#33-canonical-url-唯一规则)
  - [3.4 Title 与 Description 及真实文案来源](#34-title-与-description-及真实文案来源)
  - [3.5 Robots 双层实现机制与 HTTP 头边界](#35-robots-双层实现机制与-http-头边界)
  - [3.6 Open Graph 与 Twitter Card](#36-open-graph-与-twitter-card)
  - [3.7 `/robots.txt` 实现规则](#37-robotstxt-实现规则)
  - [3.8 普通页面与 `error.vue` 的边界](#38-普通页面与-errorvue-的边界)
  - [3.9 多站点 SEO 输出矩阵（目标态）](#39-多站点-seo-输出矩阵目标态)
  - [3.10 SSR 与客户端一致性、去重与并发隔离](#310-ssr-与客户端一致性去重与并发隔离)
- [四、C. 分阶段实施计划（M3.1 / M3.2 / M3.3）](#四c-分阶段实施计划m31--m32--m33)
- [五、D. 预计文件修改清单](#五d-预计文件修改清单)
- [六、E. 测试方案设计](#六e-测试方案设计)
- [七、风险和边界（非本次 M3 范围）](#七风险和边界非本次-m3-范围)

---

## 一、审查基线与已核实的关键事实

1. **代码基线**：GitHub `develop` 与本地 `hub-develop` 均为 `ff983864fe7f777bc33d31e64b49ddf767f95bb5`。
2. **Nuxt 错误页渲染机制（源码核实）**：
   - `nuxt/dist/app/components/nuxt-root.vue`（编译于 `.nuxt/dist/server/server.mjs` L42264–L42274）中：
     ```js
     if (unref(abortRender)) { /* 空 div */ }
     else if (unref(error)) { /* 直接渲染 error.vue (_sfc_main$1) */ }
     else { /* 渲染 app.vue (_sfc_main$2) */ }
     ```
   - 结论：**404/500 错误页不会执行 `app.vue` 的 `setup`**，因此 `app.vue` 中的全局 `useSiteSeo()` 不会作用于 `error.vue`，错误页必须独立实现 SEO。
3. **中间件与页面元信息的时序**：
   - `server/middleware/site.ts` 在 Nuxt Vue Router 解析与页面组件实例化之前执行，此时**不存在** `route.meta`，无法读取 `definePageMeta({ seo: { noindex: true } })`。
   - 页面级 `noindex` 必须由 Nuxt 应用层（`useSiteSeo` / `error.vue`）在渲染阶段输出 HTML `<meta name="robots">`。
4. **原项目 SEO 文案核实（只读 `d:\git\1medwish\shop`，未修改）**：
   - 原项目主站与 MX **共用同一份英文首页 SEO 文案**，无独立 MX 西语 SEO 配置（详见 §3.4）。

---

## 二、A. 当前代码审查报告

### 2.1 相关文件及代码位置

| 文件 | 行号/位置 | 当前职责 | 与 SEO 的关系 |
|---|---|---|---|
| `utils/site.ts` | L241–L298 | `pickCanonicalSearch()`、`buildCanonicalUrl()` | 已实现 Canonical 计算：固定使用 `siteOrigin`，主站前缀 `''`、MX 前缀 `'/mx'`，Query 白名单与追踪参数剔除 |
| `utils/site.ts` | L301–L451 | `resolveSiteContext()`、`resolveClientSiteContext()` | 计算 `canonicalUrl`、`robotsDirective`（staging / 未知 Host 为 `'noindex, nofollow'`） |
| `config/sites.ts` | L15–L66 | `SITE_DEFINITIONS`（main / mx） | `canonicalOrigin: 'https://www.medwish.com'`，`canonicalBasePath: '' | '/mx'`，`translate.originalLanguage: 'en'` |
| `server/middleware/site.ts` | L60–L87 | 每请求计算站点上下文，输出 `X-Robots-Tag` | 仅覆盖全站级 noindex（staging / 未知 Host），无法读取页面 `route.meta` |
| `types/index.ts` | L40–L78 | `RequestSiteContext`、`SiteConfig` | 已含 `canonicalUrl`、`robotsDirective?: 'noindex, nofollow'` |
| `composables/useSite.ts` | L37–L64 | 初始化 `site`、`request-site-context`、`site-env`、`mx-allowed-hosts` | 提供响应式 `requestContext`，作为全局 SEO 唯一事实源 |
| `app.vue` | L1–L14 | 根组件，`useSite()` + `<NuxtLayout><NuxtPage/></NuxtLayout>` | 普通页面全局 SEO 挂载点；**错误页不经过 `app.vue`** |
| `nuxt.config.ts` | L93–L102 | `app.head`：`htmlAttrs.lang='en'`、`charset`、`viewport` | 无全局 title/description/canonical/robots/OG |
| `pages/index.vue` | L7–L10 | `definePageMeta({ alias: ['/index'] })`，`useHead({ title: 'Medwish 主站 - Nuxt SSR' })` | 硬编码主站标题，MX 页面错误沿用 |
| `pages/ssr-test.vue` | L105–L113 | `definePageMeta({ title: 'SSR 测试页' })`，`useHead({ title: ... })` | 测试页未设置 `noindex` |
| `pages/site-only.vue` | L22 | `useHead({ title: '仅 useSite 测试页' })` | 测试页未设置 `noindex` |
| `error.vue` | L23–L39 | 404/500 错误页，`useHead({ title: ... })` | 独立渲染（不经过 `app.vue`），无 description、无 `noindex`、无 Canonical 抑制 |
| `plugins/site.client.ts` | L33–L56 | `router.afterEach`（`!failure`）+ `page:finish` 同步站点上下文 | 保证 SPA 切换时 `requestContext` 与目标路由一致 |
| `config/mx-routes.ts` | L86–L114 | `cloneMxRoutes` 克隆 MX 路由并写入 `meta.site = 'mx'` | 本阶段不修改 |

### 2.2 当前已经具备的能力

1. **可信 Canonical 计算**：`buildCanonicalUrl()` 不读取请求 Host 或 `X-Forwarded-Host`，统一使用 `runtimeConfig.public.siteOrigin` 与站点静态 `canonicalBasePath`；Query 白名单已覆盖 `/product`、`/product-detail`、文章/新闻/博客与分页列表，私人页与 UTM 参数自动剔除。
2. **全站级请求上下文与响应头**：中间件已对 staging 与未知 Host 输出 `X-Robots-Tag: noindex, nofollow`，并通过 `useState('request-site-context')` 序列化到客户端，SSR 与 CSR 同源，混合并发隔离。
3. **内置 Unhead 能力**：Nuxt 3.21.11 自带 `useHead` 与 `useSeoMeta`，无需新增依赖，不破坏 M2.5.3 的 `.output` 自包含产物。

### 2.3 尚未实现的能力与已有问题

1. **Canonical 未输出到 HTML**：实测生产产物 `/`、`/mx/`、MX 独立域名 `/` 均无 `<link rel="canonical">`，SPA 切换也不会更新 Head。
2. **Title / Description 缺失站点隔离与默认值**：`/mx/` 与 MX 独立域名 `/` 的 `<title>` 错误显示为 `Medwish 主站 - Nuxt SSR`；全站无 `<meta name="description">`。
3. **Robots 只有单层响应头**：测试页与 404/500 错误页缺少 HTML `noindex, nofollow`；`/robots.txt` 返回 404。
4. **Open Graph / Twitter Card 完全缺失**。
5. **语言声明需统一**：`htmlAttrs.lang` 已固定为 `'en'`，需补充 MX 与主站一致的 `og:locale = 'en_US'`，不声明 `es-MX`。

### 2.4 旧代码复用与调整边界

- **直接复用**：`utils/site.ts` 的 `buildCanonicalUrl()` / `pickCanonicalSearch()`、`config/sites.ts` 的 `canonicalOrigin` / `canonicalBasePath`、`server/middleware/site.ts` 的全站级 `robotsDirective` 计算与 `X-Robots-Tag` 输出、`useSite().requestContext`。
- **需要调整**：`pages/index.vue` 移除硬编码主站标题；`pages/ssr-test.vue`、`pages/site-only.vue` 声明页面级 `noindex`；`error.vue` 独立补齐错误页 SEO。
- **需要新增**：`composables/useSiteSeo.ts`、`server/routes/robots.txt.ts` 及对应生产产物测试。
- **明确不动**：路由克隆架构、`plugins/site.client.ts` 站点识别逻辑、`//mx/` 路由问题（F3）、旧 `site` state 合并（F5）。

---

## 三、B. 技术方案

### 3.1 总体架构与 API 分工

保留 **“服务端上下文唯一事实源 + 页面路由 `meta` 声明 + 单一 Composable 集中派生输出 + `error.vue` 独立兜底”** 的架构，仅使用 Nuxt 3.21.11 内置 Unhead（`useHead` + `useSeoMeta`），**不增加第三方 SEO 依赖**。

1. **`server/middleware/site.ts`（全站级请求层）**：
   - 仅处理请求阶段可判定的规则：Host 识别、路径解析、`canonicalUrl` 计算、staging / 未知 Host 的 `robotsDirective = 'noindex, nofollow'` 与 `X-Robots-Tag` 响应头。
   - 不尝试读取 `route.meta` 或页面 `definePageMeta`。
2. **`RouteMeta.seo`（页面声明层）**：
   - 页面通过 `definePageMeta({ seo: { title, description, noindex?, ogType? } })` 声明自身 SEO 数据；动态页面可通过响应式 `useSeoMeta` 覆盖同名字段。
3. **`composables/useSiteSeo.ts`（普通页面唯一全局派生层）**：
   - 仅在 `app.vue` 调用一次，依赖 `useSite().requestContext` 与当前 `useRoute().meta.seo`。
   - **`useHead`**：管理 `titleTemplate`、`htmlAttrs.lang = 'en'`、唯一 `<link rel="canonical">`（仅在满足正式可信条件时输出）。
   - **`useSeoMeta`**：管理 `title`、`description`、`robots`、`ogTitle`、`ogDescription`、`ogUrl`、`ogType`、`ogSiteName`、`ogLocale`、`twitterCard`、`twitterTitle`、`twitterDescription`。
4. **`error.vue`（错误页独立实现）**：
   - 因 Nuxt `NuxtRoot` 在错误状态下不渲染 `app.vue`，`error.vue` 自行调用 `useHead` / `useSeoMeta` 输出 404/500 的 `title`、`description`、`robots: 'noindex, nofollow'`，并确保不输出 Canonical。

### 3.2 语言与区域声明（统一 `en` / `en_US`）

| 项目 | 主站 | MX（子路径与独立域名） | 依据 |
|---|---|---|---|
| `<html lang>` | `en` | `en` | SSR 原始内容均为英文 |
| `og:locale` | `en_US` | `en_US` | SSR 原始内容均为英文，不声明 `es_MX` |
| 翻译方式 | 原文 `en` | 客户端 Google Translate 翻译为 `es` | 保持现有 Google Translate 方案不变 |
| 未来调整 | 待真正实现西班牙语 SSR 后，再单独评审并调整 MX 的 `lang` / `og:locale` / `hreflang` | 同左 | 不在 M3 提前声明 |

### 3.3 Canonical URL 唯一规则

Canonical 的数据来源始终是 `requestContext.value.canonicalUrl`（由 `buildCanonicalUrl()` 基于静态 `canonicalOrigin` 与 `canonicalBasePath` 计算），**绝不读取请求 `Host`、`window.location.host` 或 `X-Forwarded-Host`**。

| 环境 / 访问入口 | Canonical 输出规则 | Robots 规则 |
|---|---|---|
| 正式主站可信 Host（如 `www.medwish.com`） | **输出主站 Canonical**：`https://www.medwish.com<logicalPath>` | 正常收录（页面级 noindex 除外） |
| 正式 MX 子路径（`www.medwish.com/mx/...`） | **输出统一 MX Canonical**：`https://www.medwish.com/mx<logicalPath>` | 正常收录 |
| 正式 MX 独立域名（如 `mx.medwish.com/...`） | **输出统一 MX Canonical**：`https://www.medwish.com/mx<logicalPath>`（**绝不**指向独立域名自身） | 正常收录 |
| 未知 Host（`matchedBy === 'fallback'` / `!isTrustedHost`） | **不输出** `<link rel="canonical">` | `noindex, nofollow` |
| staging 环境（`siteEnv === 'staging'`） | **不输出** `<link rel="canonical">` | `noindex, nofollow` |
| 404 / 500 错误页 | **不输出** `<link rel="canonical">` | `noindex, nofollow` |

- 根路径保留尾斜杠（`https://www.medwish.com/`、`https://www.medwish.com/mx/`），内页去除尾斜杠。
- Query 参数严格沿用 `pickCanonicalSearch()` 白名单，`utm_*`、`gclid`、`fbclid` 及私人页参数一律不进入 Canonical。

### 3.4 Title 与 Description 及真实文案来源

#### 1. 原 `shop` 项目真实文案核实结果（只读）

经核查原项目 `d:\git\1medwish\shop`：

- **首页静态初始标题**：`shop/index.html` L28：`<title>Medwish.com</title>`（英文/品牌名）。
- **首页 `useMeta` 初始值**：`shop/src/views/index.vue` L722–L728（客户端挂载前默认值）：
  - Title：`Medwish.com`
  - Description：`MedWish is a leading global B2B supplier of medical devices, providing hospitals worldwide with one-stop solutions that include hospital furniture and medical equipment supply, logistics, payment, financing, hospital construction, and after-sales services. The company holds CE, ISO, and FDA certifications.`（英文）
- **首页正式 SEO 文案**：`shop/src/views/index.vue` L731–L743 `fnGetSeoData()` 内硬编码对象（在 `onMounted` 中调用，原项目为纯 CSR 渲染）：
  - 字段 `pageTittle`（原项目拼写）：`One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform`
  - 字段 `metaDescription`：`Medwish is a one-stop hospital project solutions provider connecting international healthcare buyers with medical equipment manufacturers and suppliers in China. Explore medical equipment, buy hospital furniture online, and source complete department packages through one platform. From equipment selection and procurement to international logistics, installation and after-sales support, Medwish helps simplify hospital projects worldwide. Submit your equipment list and request a quotation.`
  - 字段 `keyWords`：`one-stop hospital project solutions provider, buy medical equipment list online, buy hospital furniture platform`
- **MX 站点核实**：`shop/.env.site.mx` 仅定义 `VITE_SITE_ID = 1`、`VITE_SITE_CODE = 'mx'`、`VITE_SITE_NAME = '墨西哥站'`、`VITE_APP_CONTEXT_PATH = '/mx/'`，**没有任何 MX 独立的西班牙语 Title 或 Description**；`shop/src/views/index.vue` 未按 `site.id` 区分 SEO 文案，主站与 MX 复用同一套英文文案，西语仅靠客户端 Google Translate。

#### 2. 本阶段默认文案采用方案（不编造内容）

- **主站（main）默认 Title / Description**：
  - Title：采用原项目首页 `pageTittle` 原文：
    `One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform`
  - Description：采用原项目首页 `metaDescription` 原文（见上）。
- **MX（mx）默认 Title / Description**：
  - 原项目无 MX 独立西语文案，本阶段**不编造西语内容**。
  - MX 首页 Description 沿用原项目真实英文 `metaDescription`（与主站一致，内容真实且与 SSR 英文页面匹配）。
  - MX 首页 Title 在原项目真实 `pageTittle` 基础上做站点标识区分，避免与主站首页完全重名导致搜索引擎判重：`Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture`（仅添加站点标识 `Medwish Mexico`，核心关键词全部取自原文；`Medwish Mexico` 来自 `SITE_DEFINITIONS.mx.siteName` / `.env.site.mx` 的墨西哥站定位）。如项目负责人要求与主站逐字一致，也可直接复用原 `pageTittle` 原文，实施前以评审确认为准。
- **Title 模板**：默认 `titleTemplate: '%s | Medwish'`；首页因 `pageTittle` 已含完整品牌与长尾词，首页显式设置完整 Title（不再套模板追加 `| Medwish`），避免标题冗长重复。

### 3.5 Robots 双层实现机制与 HTTP 头边界

#### A. 全站级 Robots 规则（服务端中间件负责）

由 `server/middleware/site.ts` 在请求阶段判定（无需页面信息）：

| 场景 | HTTP `X-Robots-Tag` | HTML `<meta name="robots">` |
|---|---|---|
| 未知 Host / 未信任 Host | `noindex, nofollow` | `noindex, nofollow`（由全局 `useSiteSeo` 读取 `requestContext.robotsDirective` 输出） |
| staging 环境 | `noindex, nofollow` | `noindex, nofollow`（同上） |
| 正式环境可信 Host | 不输出 | 不输出 `noindex`（默认 `index, follow`，不额外输出限制性 meta） |

#### B. 页面级 Robots 规则（页面 SEO 管理机制负责）

由 `composables/useSiteSeo.ts` 与 `error.vue` 在 Nuxt 渲染阶段判定：

| 场景 | 判定依据 | HTML `<meta name="robots">` |
|---|---|---|
| 测试页（`/ssr-test`、`/site-only`） | `route.meta.seo.noindex === true` | `noindex, nofollow` |
| 404 / 500 错误页 | `error.vue` 独立设置 | `noindex, nofollow` |
| 私人及交易页面（`/cart`、`/login`、`/order` 等） | 复用 `utils/site.ts` 的私人路径段集合（导出只读判断函数）或页面 `meta.seo.noindex` | `noindex, nofollow` |
| 页面显式声明 `meta.seo.noindex` | `route.meta.seo.noindex === true` | `noindex, nofollow` |

#### HTTP `X-Robots-Tag` 与 HTML Meta 的同步边界（明确说明）

- **中间件无法读取 `route.meta`**：`server/middleware/site.ts` 执行时 Vue Router 尚未解析页面，**不能**声称中间件能让测试页、私人页的 `meta.seo.noindex` 自动变成 HTTP `X-Robots-Tag`。
- **本阶段验收边界**：
  - 全站级 noindex（staging / 未知 Host）：**同时输出 HTTP `X-Robots-Tag` 和 HTML `<meta name="robots">`**，两者同源同值，无冲突。
  - 页面级 noindex（测试页 / 404 / 500 / 私人页）：**本阶段保证输出 HTML `<meta name="robots" content="noindex, nofollow">`**。其中 404/500 本身已返回正确的 HTTP 状态码 `404`/`500`，搜索引擎不会将其作为正常页面收录。
  - **可选增强（非默认承诺）**：若要求测试页/私人页在 SSR 首屏也携带 HTTP `X-Robots-Tag`，可在页面 `setup` 中通过 `useRequestEvent()` 调用 H3 `setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')`（Nuxt 默认非流式 SSR 在 `renderToString` 结束后才提交响应头，SSR 首屏可行；但 SPA 客户端导航不会发新文档请求，无需也不可能有文档级 `X-Robots-Tag`）。该增强需在 M3.2 通过真实 HTTP 响应头测试验证后方可保留，否则仅保留 HTML meta 并在文档中注明。

### 3.6 Open Graph 与 Twitter Card

- **统一输出字段**：
  - `og:title`：等于最终页面 Title。
  - `og:description`：等于最终页面 Description。
  - `og:url`：等于当前 Canonical（仅正式可信页面输出；未知 Host / staging / 404 不输出）。
  - `og:type`：默认 `website`，文章/商品详情页可通过 `meta.seo.ogType` 声明为 `article` / `product`。
  - `og:site_name`：主站 `Medwish`，MX `Medwish Mexico`（与 `SITE_DEFINITIONS.siteName` 对齐）。
  - `og:locale`：主站与 MX 均为 **`en_US`**。
  - `twitter:card`：未配置真实分享图时使用 `summary`；配置了真实 `og:image` 时使用 `summary_large_image`。
  - `twitter:title` / `twitter:description`：与 `og:title` / `og:description` 一致。
- **图片约束**：本阶段**不编造任何 `og:image` 地址**；仅当页面 `meta.seo.ogImage` 提供真实存在的图片 URL 时才输出 `og:image`。

### 3.7 `/robots.txt` 实现规则

新增 `server/routes/robots.txt.ts`（动态 Nitro 路由，复用中间件已写入的 `event.context.site` 与 `siteEnv`）：

1. **未知 Host 或 staging 环境**（`!event.context.site?.isTrustedHost || siteEnv === 'staging'`）：
   ```text
   User-agent: *
   Disallow: /
   ```
   - 不输出任何 `Sitemap:` 行。
2. **正式主站与正式 MX（子路径 / 独立域名）**：
   - 使用一致、明确的正式抓取规则：
   ```text
   User-agent: *
   Allow: /
   Disallow: /api/
   Disallow: /dev-api/
   Disallow: /_nuxt/
   Disallow: /cart
   Disallow: /cartshare
   Disallow: /login
   Disallow: /register
   Disallow: /order
   Disallow: /orderconfirm
   Disallow: /confirm
   Disallow: /pay
   Disallow: /payres
   Disallow: /settlement
   Disallow: /after-sale
   Disallow: /my
   Disallow: /user
   Disallow: /user-center
   Disallow: /profile
   Disallow: /withdraw
   Disallow: /invite
   ```
   - 私人路径列表直接由 `utils/site.ts` 的 `PRIVATE_FIRST_SEGMENTS` 生成，与 Canonical 参数剥离、页面级 noindex 保持单一数据源。
   - **不声明 `Sitemap:`**，因为 `/sitemap.xml` 尚不存在；待业务页面和数据接口迁移后单独规划。
3. **MX 独立域名的 `/robots.txt`**：输出与主站一致的允许公开抓取规则；由于 MX 页面 Canonical 均指向 `https://www.medwish.com/mx/...`，权重会归并到统一规范地址。

### 3.8 普通页面与 `error.vue` 的边界

| 页面类型 | 是否经过 `app.vue` | SEO 实现位置 | 输出内容 |
|---|---|---|---|
| 普通页面（`/`、`/mx/`、测试页、后续业务页） | 是 | `app.vue` → `useSiteSeo()` | Canonical（符合规则时）、Title、Description、Robots、OG、Twitter |
| 404 页面（如 `/non-exist-page-test`） | **否**（`NuxtRoot` 直接渲染 `error.vue`） | `error.vue` 独立实现 | Title（如 `404 - Page Not Found | Medwish`）、Description、`robots: noindex, nofollow`；**不输出 Canonical** |
| 500 页面（SSR 异常） | **否** | `error.vue` 独立实现 | Title（如 `500 - Server Error | Medwish`）、Description、`robots: noindex, nofollow`；**不输出 Canonical** |

- `error.vue` 独立通过 `useSite()` 读取 `requestContext`（由 `app.vue` 之前或 Nuxt 插件/全局状态确保上下文可用；若 `error.vue` 渲染时 `requestContext` 尚未初始化，则调用一次 `useSite()` 触发 SSR 初始化），确保标题站点后缀与当前站点一致。
- 客户端 SPA 跳转不存在路由时，`error.vue` 同样在客户端渲染并更新 Title 与 `noindex` meta。

### 3.9 多站点 SEO 输出矩阵（目标态）

假设正式 MX 独立域名为 `mx.medwish.com`（通过 `NUXT_MX_HOSTS` 注入）：

| 访问方式 | 站点识别 (`siteCode` / `matchedBy`) | Canonical | `<html lang>` / `og:locale` | Title 默认值 | Robots Meta | `X-Robots-Tag` |
|---|---|---|---|---|---|---|
| `https://www.medwish.com/` | `main` / `main-host` | `https://www.medwish.com/` | `en` / `en_US` | 主站首页 Title（原 `pageTittle`） | 无限制（正常收录） | 无 |
| `https://www.medwish.com/mx/` | `mx` / `mx-path` | `https://www.medwish.com/mx/` | `en` / `en_US` | MX 首页 Title | 无限制（正常收录） | 无 |
| `https://mx.medwish.com/` | `mx` / `mx-host` | `https://www.medwish.com/mx/` | `en` / `en_US` | MX 首页 Title | 无限制（正常收录） | 无 |
| `https://mx.medwish.com/product-detail?id=1` | `mx` / `mx-host` | `https://www.medwish.com/mx/product-detail?id=1` | `en` / `en_US` | 页面 Title / MX 默认 | 无限制（正常收录） | 无 |
| `https://www.medwish.com/cart` | `main` / `main-host` | `https://www.medwish.com/cart`（无 Query） | `en` / `en_US` | 页面 Title / 主站默认 | `noindex, nofollow` | 无（可选增强） |
| `https://www.medwish.com/ssr-test` | `main` / `main-host` | `https://www.medwish.com/ssr-test` | `en` / `en_US` | 测试页 Title | `noindex, nofollow` | 无（可选增强） |
| `https://www.medwish.com/non-exist` | `main` / `main-host`（HTTP 404） | **不输出** | `en` / `en_US` | `404 - Page Not Found` | `noindex, nofollow` | 无 |
| `https://unknown.example.com/` | `main` / `fallback`（未信任） | **不输出** | `en` / `en_US` | 主站默认 Title | `noindex, nofollow` | `noindex, nofollow` |
| `https://www.medwish.com/` + 伪造 `X-Forwarded-Host: mx.medwish.com` | `main` / `main-host` | `https://www.medwish.com/` | `en` / `en_US` | 主站首页 Title | 无限制（正常收录） | 无 |
| `https://staging.medwish.com/` | `main` / `main-host` | **不输出** | `en` / `en_US` | 页面 Title / 主站默认 | `noindex, nofollow` | `noindex, nofollow` |

### 3.10 SSR 与客户端一致性、去重与并发隔离

1. **SSR 首屏直出**：普通页面在 `app.vue` 的 `useSiteSeo()` 中读取 `useState('request-site-context')` 与 `route.meta.seo`，由 Unhead 在 SSR 渲染时直接写入 HTML `<head>`，不依赖客户端 JS 执行。
2. **水合一致**：SSR 与客户端首屏使用同一份序列化 `requestContext` 与 `route.meta.seo`；语言、Title 模板、默认文案均为确定性纯函数，无水合差异。
3. **SPA 切换与前进/后退**：
   - `useSiteSeo()` 内的 `computed` 同时依赖 `route.meta` 与 `requestContext`。
   - `plugins/site.client.ts` 在 `router.afterEach`（`!failure`）提交 `requestContext`，`page:finish` 兜底；Unhead 在同一渲染周期内批量更新 DOM，不会残留上一页面的 Canonical 或 OG。
4. **导航取消不污染 SEO**：`router.beforeEach` 返回 `false` 时，目标组件不挂载，`route` 与 `requestContext` 均不变化，`<head>` 保持不变。
5. **标签唯一性**：
   - Canonical 仅在 `useSiteSeo()` 输出；普通页面不再单独写 `link[rel="canonical"]`。
   - `useSeoMeta` 按 `name` / `property` 自动去重；`error.vue` 独立输出时因 `app.vue` 未挂载，不会产生双份标签。
6. **并发隔离**：所有请求级数据均存于 `event.context` → `useState('request-site-context')`，无模块级可变状态，40 路混合并发不串站。

---

## 四、C. 分阶段实施计划（M3.1 / M3.2 / M3.3）

### 阶段 M3.1：全局 SEO 派生、语言统一与多站点 Canonical/Title 落地

- **修改目标**：
  1. 建立 `SiteSeoConfig` / `PageSeoMeta` 类型与站点默认 SEO 配置（语言统一 `en` / `en_US`）。
  2. 新增 `useSiteSeo()` 并在 `app.vue` 挂载一次，普通页面 SSR 直出 Canonical、Title、Description、OG、Twitter。
  3. 落地唯一 Canonical 规则（未知 Host 与 staging 不输出 Canonical），修正 `pages/index.vue` 硬编码主站标题。
- **预计修改文件**：
  - 修改：`types/index.ts`、`config/sites.ts`、`app.vue`、`pages/index.vue`
  - 新增：`composables/useSiteSeo.ts`
- **具体实现内容**：
  - `SiteDefinition` 增加只读 `seo`（默认 Title/Description 取自原 `shop` 真实英文文案、`ogSiteName`、`ogLocale: 'en_US'`、`htmlLang: 'en'`）。
  - `RouteMeta` 增加 `seo?: PageSeoMeta`（`title?`、`description?`、`noindex?`、`ogType?`、`ogImage?`）。
  - `useSiteSeo()` 使用 `useHead`（`htmlAttrs.lang='en'`、`titleTemplate`、条件 Canonical）与 `useSeoMeta`（description、全站级 robots、OG、Twitter）。
- **自动化测试内容**：
  - 新增 `tests/seo-head.test.mjs`：检查 `/`、`/mx/`、MX 独立域名 `/`、未知 Host、伪造 `X-Forwarded-Host`、staging 的原始 SSR HTML `<head>`、`<html lang>` 与 HTTP 状态码。
- **验收标准**：
  - `/`、`/mx/`、MX 独立域名 `/` 均输出正确的唯一 Canonical，且 MX 两种入口 Canonical 均为 `https://www.medwish.com/mx/`；`html lang="en"`、`og:locale="en_US"`；未知 Host 与 staging 无 Canonical 且有 `noindex, nofollow`。
- **可能的风险**：
  - Title 模板叠加导致品牌名重复：首页使用完整 Title（不套模板），其他页面按需使用 `titleTemplate`。

### 阶段 M3.2：页面级 Robots、`error.vue` 独立 SEO 与 `/robots.txt`

- **修改目标**：
  1. 测试页、私人/交易页输出页面级 HTML `noindex, nofollow`。
  2. `error.vue` 独立输出 404/500 的 Title、Description、`noindex, nofollow`，不输出 Canonical。
  3. 实现 `/robots.txt`（区分 staging/未知 Host 与正式主站/MX），不声明不存在的 `Sitemap:`。
- **预计修改文件**：
  - 修改：`pages/ssr-test.vue`、`pages/site-only.vue`、`error.vue`、`utils/site.ts`（导出私人路径判断/列表，不改变逻辑）、`composables/useSiteSeo.ts`（接入页面级 noindex）
  - 新增：`server/routes/robots.txt.ts`
- **具体实现内容**：
  - `ssr-test.vue`、`site-only.vue` 在 `definePageMeta` 中声明 `seo: { noindex: true }`。
  - `error.vue` 独立调用 `useSite()` + `useSeoMeta` / `useHead` 输出错误页 SEO。
  - `server/routes/robots.txt.ts` 根据 `event.context.site.isTrustedHost` 与 `siteEnv` 输出对应纯文本规则。
  - （可选验证）评估页面级 `noindex` 通过 `useRequestEvent()` + `setHeader` 输出 SSR `X-Robots-Tag` 的实际效果，验证通过则保留，否则明确仅输出 HTML meta。
- **自动化测试内容**：
  - 扩展 `tests/seo-head.test.mjs`：
    - `/ssr-test`、`/site-only`、`/cart` 含 HTML `noindex, nofollow`；
    - `/non-exist-page-test` 返回 HTTP 404，SSR HTML 含唯一 Title/Description、`noindex, nofollow` 且无 Canonical；
    - `/robots.txt` 在 prod 主站/MX 返回一致允许公开抓取规则（无 `Sitemap:`），在 staging/未知 Host 返回 `Disallow: /`。
- **验收标准**：
  - 测试页、私人页、404/500 均不被索引；正常主站与 MX 页面无 `noindex`；`robots.txt` 在各类 Host/环境下行为符合矩阵。
- **可能的风险**：
  - `/robots.txt` 带扩展名，需确认 Nitro 动态路由优先于 Nuxt 404 fallback 且不被 `isPageRequestPath` 误判影响响应头。

### 阶段 M3.3：SPA 切换一致性、动态页面覆盖范式与全量回归

- **修改目标**：
  1. 验证并确保 SPA 路由切换、浏览器前进/后退、导航取消时 Head 标签准确更新且唯一。
  2. 验证动态页面异步覆盖 SEO 的范式（不迁移真实业务页面）。
  3. 执行全量自动化回归、生产构建产物自包含检查与 Linux 运行验证。
  - **注**：本阶段**不包含** `//mx/`（F3）路由修复，F3 留待后续路由与部署整理阶段。
- **预计修改文件**：
  - 原则上不修改业务代码；如浏览器实测发现 `afterEach` 与 Unhead 更新存在时序问题，仅在 `composables/useSiteSeo.ts` 内做最小调整。
  - 新增测试：`tests/seo-spa.test.mjs`，更新 `tests/run-all.mjs`、`README.md`、`TEST-REPORT.md`。
- **自动化测试内容**：
  - Headless Chrome：主站 `/` → `/mx/` → `/` SPA 切换、取消导航、`history.back()`/`forward()`，断言 `document.head` 中标签数量与内容。
  - 40 路混合并发请求 SEO 隔离。
  - `pnpm typecheck`、`pnpm build`、`pnpm test:site`（原 49 项 + 新增 SEO 测试），WSL Linux Node 20 仅复制 `.output` 启动验证。
- **验收标准**：
  - 原有 49 项测试全部通过，新增 SEO 测试全部通过；无 Vue Router 新增告警、无水合告警；`.output` 无外部依赖与绝对路径残留。
- **可能的风险**：
  - SPA 离开设置了独立 `useSeoMeta` 的页面后残留旧 OG 标签：通过全局默认值与 Unhead 去重机制实测确保正确回退。

---

## 五、D. 预计文件修改清单

| 操作 | 文件路径 | 修改原因 | 所属阶段 |
|---|---|---|---|
| 修改 | `types/index.ts` | 新增 `PageSeoMeta`、`SiteSeoConfig`，扩展 `RouteMeta['seo']` 与 `SiteDefinition['seo']`（`htmlLang: 'en'`、`ogLocale: 'en_US'`） | M3.1 |
| 修改 | `config/sites.ts` | 补充主站/MX 默认 SEO 文案（源自原 `shop` 真实英文文案）与 `en` / `en_US` 声明 | M3.1 |
| 新增 | `composables/useSiteSeo.ts` | 全局唯一普通页面 SEO 派生：`useHead` + `useSeoMeta`，实现唯一 Canonical 规则与页面级 robots | M3.1 |
| 修改 | `app.vue` | 在 `useSite()` 后调用一次 `useSiteSeo()`（仅作用于普通页面） | M3.1 |
| 修改 | `pages/index.vue` | 移除硬编码 `useHead({ title: 'Medwish 主站 - Nuxt SSR' })`，改为 `definePageMeta({ seo: ... })` | M3.1 |
| 新增 | `tests/seo-head.test.mjs` | 生产产物原始 HTML `<head>`、HTTP 状态码/响应头、多站点隔离、未知 Host/staging、404、`robots.txt` 测试 | M3.1/M3.2 |
| 修改 | `pages/ssr-test.vue` | 声明 `meta.seo.noindex = true`，防止测试页被收录 | M3.2 |
| 修改 | `pages/site-only.vue` | 声明 `meta.seo.noindex = true`，防止测试页被收录 | M3.2 |
| 修改 | `error.vue` | 独立输出 404/500 的 Title、Description、`noindex, nofollow`，不输出 Canonical | M3.2 |
| 修改 | `utils/site.ts` | 导出只读私人路径段判断/列表供页面级 noindex 与 `robots.txt` 复用（不改变现有函数行为） | M3.2 |
| 新增 | `server/routes/robots.txt.ts` | 动态输出 `/robots.txt`：staging/未知 Host 全站禁止抓取，正式主站/MX 一致允许公开抓取且不声明 Sitemap | M3.2 |
| 新增 | `tests/seo-spa.test.mjs` | Headless Chrome 验证 SPA 切换、前进后退、取消导航与 40 路并发 SEO 隔离 | M3.3 |
| 修改 | `tests/run-all.mjs` | 接入 `seo-head.test.mjs` 与 `seo-spa.test.mjs` | M3.1–M3.3 |
| 修改 | `README.md` / `TEST-REPORT.md` | 记录页面 `meta.seo` 使用规范、Robots 双层边界与 M3 验证结果 | M3.3 |

**明确不修改**：
- `config/mx-routes.ts` 与 `composables/useSitePath.ts`（F3 `//mx/` 移出 M3）。
- `plugins/site.client.ts` 站点识别逻辑（除非仅做 SEO 时序微调，默认不动）。
- `plugins/api.ts`、`stores/`、登录/Token/购物车逻辑、原 `shop` 项目、任何依赖与 Nuxt 版本。

---

## 六、E. 测试方案设计

所有测试针对真实 `pnpm build` 后的 `.output` 生产产物，检查**原始 HTTP 响应 HTML、HTTP 状态码/响应头**与**真实 Chromium 行为**，不以 Vue 组件状态代替 HTML 断言。

| # | 测试项 | 测试方法 | 关键断言 |
|---|---|---|---|
| 1 | **SSR 原始 HTML Canonical** | `httpRequest` 请求 `/`、`/product-detail?id=8&utm_source=x`、`/mx/product-detail?id=8` | `<head>` 中恰好 1 个 `<link rel="canonical">`，`href` 为 `https://www.medwish.com/...`，剔除 `utm_source` |
| 2 | **语言与区域声明** | 请求 `/`、`/mx/`、MX 独立域名 `/` | `<html lang="en">`、`og:locale` 均为 `en_US`，**不出现** `es-MX` / `es_MX` |
| 3 | **Title 与 Description** | 请求 `/`、`/mx/`、MX 独立域名 `/` | 恰好 1 个 `<title>` 与 1 个 `<meta name="description">`，内容源自原项目真实文案，主站/MX 不混用主站硬编码标题 |
| 4 | **全站级 Robots（响应头 + Meta）** | 请求 staging Host、未知 Host | HTTP `X-Robots-Tag: noindex, nofollow` 与 HTML `<meta name="robots" content="noindex, nofollow">` 同时存在且不冲突 |
| 5 | **页面级 Robots（HTML Meta）** | 请求 `/ssr-test`、`/site-only`、`/cart` | HTML 含 `noindex, nofollow`；不声称中间件自动输出页面级 `X-Robots-Tag`（若实现可选增强则单独断言） |
| 6 | **Open Graph / Twitter** | 请求 `/`、`/mx/`、MX 独立域名 `/` | `og:title`、`og:description`、`og:type`、`og:site_name` 存在且唯一；`og:url` 等于 Canonical；无编造的 `og:image` |
| 7 | **MX 子路径与独立域名 Canonical 一致性** | 对比 `www.medwish.com/mx/...` 与 `mx.medwish.test/...` | 相同逻辑页面 Canonical 均为 `https://www.medwish.com/mx/...`，绝不指向 `mx.medwish.test` |
| 8 | **伪造 `X-Forwarded-Host` 安全** | `Host: www.medwish.com` + `X-Forwarded-Host: mx.medwish.test` | 仍识别为主站，Canonical 为 `https://www.medwish.com/`，不受伪造头影响 |
| 9 | **404/500 错误页独立 SEO** | 请求 `/non-exist-page-test` | HTTP 状态码 404；HTML 含唯一 Title、Description、`noindex, nofollow`，且无 Canonical |
| 10 | **`/robots.txt` 规则** | 分别请求 prod 主站、prod MX、staging、未知 Host 的 `/robots.txt` | 返回 200 `text/plain`；staging/未知 Host 为 `Disallow: /`；prod 主站/MX 规则一致；**不含 `Sitemap:`** |
| 11 | **SPA 切换、取消导航与前进后退** | Headless Chrome：`/` → `/mx/` → `/`，注册 `beforeEach` 取消导航，`history.back()`/`forward()` | 每次切换后 Canonical/Title/Description/OG 唯一且正确；取消导航时 URL 与 `<head>` 不变；无 Vue Router 新增告警与水合告警 |
| 12 | **并发 SEO 隔离与产物自包含回归** | 40 路混合并发请求 + `postbuild` + WSL Linux Node 20 仅 `.output` 启动 | 每份 HTML 的 Canonical/Title/Robots/OG 与请求完全匹配；`.output` 无外部依赖与构建机绝对路径残留 |

---

## 七、风险和边界（非本次 M3 范围）

1. **不实现 Sitemap**：`/sitemap.xml` 尚不存在，本阶段 `/robots.txt` 不输出 `Sitemap:` 指令，待业务页面与数据接口迁移后再规划。
2. **不实现西班牙语 SSR / `hreflang` / JSON-LD**：不改变现有 Google Translate 客户端翻译方案，不声明 `es-MX` / `es_MX` 或不存在的语言版本；商品/组织 JSON-LD 留待后续详情页改造。
3. **不修复 F3（`//mx/` 路由告警）**：留待后续路由与部署整理阶段，本阶段不触碰路由克隆与路径拼接逻辑。
4. **不合并旧 `site` state（F5）、不全局清理历史 `any`（F4）**：仅保证新增 SEO 代码严格类型化且不依赖旧 `site` state。
5. **不迁移业务页面、不改业务逻辑**：不修改商品/文章接口对接、登录、Token、购物车；不升级 Nuxt / Nitro / Vue；不修改原 `shop` 项目。
6. **不编造文案或图片**：默认 SEO 文案严格取自原 `shop` 项目真实英文内容（MX 仅增加真实站点标识区分），不编造西语 SEO 文案或 `og:image` 地址。
