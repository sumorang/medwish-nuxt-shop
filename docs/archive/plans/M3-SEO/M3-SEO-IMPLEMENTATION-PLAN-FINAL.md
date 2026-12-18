# M3：SEO 基础能力完善——实施方案（最终版）

> 版本：FINAL（2026-12-15）
> 审查基线：GitHub 远端 `sumorang/medwish-nuxt-shop` 的 `develop` 分支 HEAD：**`ff983864fe7f777bc33d31e64b49ddf767f95bb5`**（已与本地 `hub-develop` 核对一致）
> 文档性质：在 `M3-SEO-IMPLEMENTATION-PLAN-REVISED.md` 基础上完成最后 4 项调整的正式批准稿。**不包含任何代码、配置、测试或依赖修改，不创建开发 Commit。**

---

## 本轮修订说明（对应批准前 4 项调整）

1. **调整 `robots.txt` 资源规则**：
   - 已从 `/robots.txt` 规则中删除 `Disallow: /_nuxt/`。
   - 保留 `/api/`、`/dev-api/` 等接口路径限制。
   - 明确说明原因：Google 等现代搜索引擎需要抓取 `/_nuxt/` 下的 JS 与 CSS 资源以完成页面渲染（WRS 二次渲染），禁止抓取会导致搜索引擎无法正确渲染页面、评估移动端友好性与内容，进而损害收录与排名。
2. **完善 MX 子路径的私人页面规则**：
   - 核对现有代码 `utils/site.ts` L236–L260：`PRIVATE_FIRST_SEGMENTS` 为只读一级路径段集合（如 `'/cart'`、`'/login'`、`'/order'`），`isPrivatePath(logicalPath)` 提取第一个非空路径段精确匹配（不会误判 `/cartoon`、`/order-history`）。
   - 在 `utils/site.ts` 中导出只读私人路径段配置与 `isPrivatePath()`，`useSiteSeo()`（页面级 noindex）、`buildCanonicalUrl()`（Query 剥离）与 `server/routes/robots.txt.ts` 共用**同一份配置**。
   - `/robots.txt` 对主站与 MX 子路径请求均输出 `/cart` 与 `/mx/cart` 两组 `Disallow` 前缀规则（由同一数组映射生成，不维护两份清单）；MX 独立域名下额外覆盖根路径规则。
3. **补充真实 500 错误测试**：
   - 新增可控 SSR 500 测试场景：新增测试专用路由 `/ssr-error-test`（与 `/ssr-test` 一致，不克隆 MX 路由，仅在 `?boom=1` 时于 SSR 抛出测试异常）。
   - 针对生产构建产物发起真实 HTTP 请求，断言 HTTP 状态码 `500`、原始 HTML 中 Title 与 Description 唯一且正确、Robots 为 `noindex, nofollow`、无 Canonical，且不泄露内部异常堆栈或服务器敏感路径（404 与 500 均检查真实 HTTP 响应与原始 HTML）。
4. **固定 MX 首页 SEO 文案**：
   - 删除二次选择分支，固定为：
     - 主站 Title：原项目真实 `pageTittle`。
     - MX Title：`Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture`。
     - 主站与 MX Description：共用原项目真实英文 `metaDescription`。
     - 不新增虚构的西班牙语 SEO 文案。

---

## 目录

- [一、审查基线与已核实的关键事实](#一审查基线与已核实的关键事实)
- [二、A. 当前代码审查报告](#二a-当前代码审查报告)
- [三、B. 技术方案](#三b-技术方案)
  - [3.1 总体架构与 API 分工](#31-总体架构与-api-分工)
  - [3.2 语言与区域声明（统一 `en` / `en_US`）](#32-语言与区域声明统一-en--en_us)
  - [3.3 Canonical URL 唯一规则](#33-canonical-url-唯一规则)
  - [3.4 Title 与 Description 及真实文案来源（固定版）](#34-title-与-description-及真实文案来源固定版)
  - [3.5 Robots 双层实现机制与 HTTP 头边界](#35-robots-双层实现机制与-http-头边界)
  - [3.6 Open Graph 与 Twitter Card](#36-open-graph-与-twitter-card)
  - [3.7 `/robots.txt` 实现规则（含静态资源与 MX 子路径）](#37-robotstxt-实现规则含静态资源与-mx-子路径)
  - [3.8 普通页面与 `error.vue` 的边界](#38-普通页面与-errorvue-的边界)
  - [3.9 多站点 SEO 输出矩阵（目标态）](#39-多站点-seo-输出矩阵目标态)
  - [3.10 SSR 与客户端一致性、去重与并发隔离](#310-ssr-与客户端一致性去重与并发隔离)
- [四、C. 分阶段实施计划（M3.1 / M3.2 / M3.3）](#四c-分阶段实施计划m31--m32--m33)
- [五、D. 预计文件修改清单](#五d-预计文件修改清单)
- [六、E. 测试方案设计（含真实 404 / 500）](#六e-测试方案设计含真实-404--500)
- [七、风险和边界（非本次 M3 范围）](#七风险和边界非本次-m3-范围)

---

## 一、审查基线与已核实的关键事实

1. **代码基线**：GitHub `develop` 与本地 `hub-develop` 均为 `ff983864fe7f777bc33d31e64b49ddf767f95bb5`。
2. **Nuxt 错误页渲染机制（源码核实）**：
   - `nuxt/dist/app/components/nuxt-root.vue`（编译于 `.nuxt/dist/server/server.mjs` L42264–L42274）：当 `useError()` 非空（404/500）时，`NuxtRoot` 直接渲染 `error.vue`，**跳过 `app.vue`**。因此 `app.vue` 中的全局 `useSiteSeo()` 不会作用于错误页，`error.vue` 必须独立实现 SEO。
3. **中间件与页面元信息的时序**：
   - `server/middleware/site.ts` 在 Vue Router 解析与页面组件实例化之前执行，此时**不存在** `route.meta`，无法读取 `definePageMeta({ seo: { noindex: true } })`。页面级 `noindex` 必须由 Nuxt 应用层在渲染阶段输出 HTML `<meta name="robots">`。
4. **现有私人路径匹配逻辑（代码核实）**：
   - `utils/site.ts` L236–L239：
     ```ts
     const isPrivatePath = (logicalPath: string): boolean => {
       const firstSegment = `/${logicalPath.split('/').filter(Boolean)[0] || ''}`.toLowerCase()
       return PRIVATE_FIRST_SEGMENTS.has(firstSegment)
     }
     ```
   - L242–L260：`PRIVATE_FIRST_SEGMENTS` 包含 `/cart`、`/cartshare`、`/login`、`/register`、`/order`、`/orderconfirm`、`/confirm`、`/pay`、`/payres`、`/settlement`、`/after-sale`、`/my`、`/user`、`/user-center`、`/profile`、`/withdraw`、`/invite`。
   - `resolveSiteContext()` 在调用 `buildCanonicalUrl()` 前已剥离 `requestBasePath`（如 `/mx`），传入 `isPrivatePath` 的始终是**逻辑路径**（如 `/cart`），因此主站 `/cart` 与 MX `/mx/cart` 天然命中同一集合。
5. **原项目 SEO 文案核实（只读 `d:\git\1medwish\shop`，未修改）**：
   - 主站与 MX 共用同一份英文首页 SEO 文案，原项目无独立 MX 西语 SEO 配置（详见 §3.4）。

---

## 二、A. 当前代码审查报告

### 2.1 相关文件及代码位置

| 文件 | 行号/位置 | 当前职责 | 与 SEO 的关系 |
|---|---|---|---|
| `utils/site.ts` | L236–L260 | `isPrivatePath()`、`PRIVATE_FIRST_SEGMENTS` | 私人/交易一级路径段唯一配置，供 Canonical 参数剥离复用 |
| `utils/site.ts` | L262–L298 | `pickCanonicalSearch()`、`buildCanonicalUrl()` | 已实现 Canonical 计算：固定 `siteOrigin`，主站 `''`、MX `'/mx'`，Query 白名单与追踪参数剔除 |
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
| `error.vue` | L23–L39 | 404/500 错误页，`useHead({ title: ... })` | 独立渲染（不经过 `app.vue`），无 description、无 `noindex` |
| `config/mx-routes.ts` | L64、L86–L114 | 克隆 MX 路由并写入 `meta.site = 'mx'`；排除 `/ssr-test`、`/site-only` | 本阶段不修改克隆架构；新增测试路由需同步加入排除列表 |

### 2.2 当前已经具备的能力

1. **可信 Canonical 计算**：`buildCanonicalUrl()` 不读取请求 Host 或 `X-Forwarded-Host`，统一使用 `runtimeConfig.public.siteOrigin` 与站点静态 `canonicalBasePath`；Query 白名单覆盖公开列表/详情，私人页与 UTM 参数自动剔除。
2. **全站级请求上下文与响应头**：中间件已对 staging 与未知 Host 输出 `X-Robots-Tag: noindex, nofollow`，并通过 `useState('request-site-context')` 序列化到客户端，SSR 与 CSR 同源，混合并发隔离。
3. **内置 Unhead 能力**：Nuxt 3.21.11 自带 `useHead` 与 `useSeoMeta`，无需新增依赖，不破坏 M2.5.3 的 `.output` 自包含产物。

### 2.3 尚未实现的能力与已有问题

1. **Canonical 未输出到 HTML**：实测生产产物 `/`、`/mx/`、MX 独立域名 `/` 均无 `<link rel="canonical">`，SPA 切换也不会更新 Head。
2. **Title / Description 缺失站点隔离与默认值**：`/mx/` 与 MX 独立域名 `/` 的 `<title>` 错误显示为 `Medwish 主站 - Nuxt SSR`；全站无 `<meta name="description">`。
3. **Robots 只有单层响应头**：测试页与 404/500 错误页缺少 HTML `noindex, nofollow`；`/robots.txt` 返回 404。
4. **Open Graph / Twitter Card 完全缺失**。
5. **语言声明需统一**：`htmlAttrs.lang` 已固定为 `'en'`，需补充 MX 与主站一致的 `og:locale = 'en_US'`，不声明 `es-MX`。

### 2.4 旧代码复用与调整边界

- **直接复用**：`utils/site.ts` 的 `buildCanonicalUrl()` / `pickCanonicalSearch()` / `PRIVATE_FIRST_SEGMENTS`、`config/sites.ts` 的 `canonicalOrigin` / `canonicalBasePath`、`server/middleware/site.ts` 的全站级 `robotsDirective` 计算与 `X-Robots-Tag` 输出、`useSite().requestContext`。
- **需要调整**：`utils/site.ts` 导出只读 `isPrivatePath()` 与私人路径段列表（不改变匹配逻辑）；`pages/index.vue` 移除硬编码主站标题；`pages/ssr-test.vue`、`pages/site-only.vue` 声明页面级 `noindex`；`error.vue` 独立补齐错误页 SEO；`config/mx-routes.ts` 的测试页排除列表加入新增的可控 500 测试路由。
- **需要新增**：`composables/useSiteSeo.ts`、`server/routes/robots.txt.ts`、`pages/ssr-error-test.vue`（仅测试用途）及对应生产产物测试。
- **明确不动**：路由克隆架构、`plugins/site.client.ts` 站点识别逻辑、`//mx/` 路由问题（F3）、旧 `site` state 合并（F5）。

---

## 三、B. 技术方案

### 3.1 总体架构与 API 分工

保留 **“服务端上下文唯一事实源 + 页面路由 `meta` 声明 + 单一 Composable 集中派生输出 + `error.vue` 独立兜底”** 的架构，仅使用 Nuxt 3.21.11 内置 Unhead（`useHead` + `useSeoMeta`），**不增加第三方 SEO 依赖**。

1. **`server/middleware/site.ts`（全站级请求层）**：
   - 仅处理请求阶段可判定的规则：Host 识别、路径解析、`canonicalUrl` 计算、staging / 未知 Host 的 `robotsDirective = 'noindex, nofollow'` 与 `X-Robots-Tag` 响应头。不读取 `route.meta`。
2. **`RouteMeta.seo`（页面声明层）**：
   - 页面通过 `definePageMeta({ seo: { title, description, noindex?, ogType? } })` 声明自身 SEO 数据；动态页面可通过响应式 `useSeoMeta` 覆盖同名字段。
3. **`composables/useSiteSeo.ts`（普通页面唯一全局派生层）**：
   - 仅在 `app.vue` 调用一次，依赖 `useSite().requestContext` 与当前 `useRoute().meta.seo`。
   - **`useHead`**：管理 `titleTemplate`、`htmlAttrs.lang = 'en'`、唯一 `<link rel="canonical">`（仅在满足正式可信条件时输出）。
   - **`useSeoMeta`**：管理 `title`、`description`、`robots`、`ogTitle`、`ogDescription`、`ogUrl`、`ogType`、`ogSiteName`、`ogLocale`、`twitterCard`、`twitterTitle`、`twitterDescription`。
4. **`error.vue`（错误页独立实现）**：
   - 因 Nuxt `NuxtRoot` 在错误状态下不渲染 `app.vue`，`error.vue` 自行调用 `useHead` / `useSeoMeta` 输出 404/500 的 `title`、`description`、`robots: 'noindex, nofollow'`，且不输出 Canonical。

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
| 正式 MX 子路径（`www.medwish.com/mx/...`） | **输出统一 MX Canonical**：`https://www.medwish.com/mx<logicalPath>` | 正常收录（页面级 noindex 除外） |
| 正式 MX 独立域名（如 `mx.medwish.com/...`） | **输出统一 MX Canonical**：`https://www.medwish.com/mx<logicalPath>`（**绝不**指向独立域名自身） | 正常收录（页面级 noindex 除外） |
| 未知 Host（`matchedBy === 'fallback'` / `!isTrustedHost`） | **不输出** `<link rel="canonical">` | `noindex, nofollow` |
| staging 环境（`siteEnv === 'staging'`） | **不输出** `<link rel="canonical">` | `noindex, nofollow` |
| 404 / 500 错误页 | **不输出** `<link rel="canonical">` | `noindex, nofollow` |

- 根路径保留尾斜杠（`https://www.medwish.com/`、`https://www.medwish.com/mx/`），内页去除尾斜杠。
- Query 参数严格沿用 `pickCanonicalSearch()` 白名单，`utm_*`、`gclid`、`fbclid` 及私人页参数一律不进入 Canonical。

### 3.4 Title 与 Description 及真实文案来源（固定版）

#### 1. 原 `shop` 项目真实文案核实结果（只读）

经核查原项目 `d:\git\1medwish\shop`：

- **首页静态初始标题**：`shop/index.html` L28：`<title>Medwish.com</title>`。
- **首页 `useMeta` 初始值**：`shop/src/views/index.vue` L722–L728：
  - Title：`Medwish.com`
  - Description：`MedWish is a leading global B2B supplier of medical devices, providing hospitals worldwide with one-stop solutions that include hospital furniture and medical equipment supply, logistics, payment, financing, hospital construction, and after-sales services. The company holds CE, ISO, and FDA certifications.`（英文）
- **首页正式 SEO 文案**：`shop/src/views/index.vue` L731–L743 `fnGetSeoData()` 内硬编码对象（原项目在 `onMounted` 客户端调用）：
  - 字段 `pageTittle`（原项目拼写）：`One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform`
  - 字段 `metaDescription`：`Medwish is a one-stop hospital project solutions provider connecting international healthcare buyers with medical equipment manufacturers and suppliers in China. Explore medical equipment, buy hospital furniture online, and source complete department packages through one platform. From equipment selection and procurement to international logistics, installation and after-sales support, Medwish helps simplify hospital projects worldwide. Submit your equipment list and request a quotation.`
  - 字段 `keyWords`：`one-stop hospital project solutions provider, buy medical equipment list online, buy hospital furniture platform`
- **MX 站点核实**：`shop/.env.site.mx` 仅定义 `VITE_SITE_ID = 1`、`VITE_SITE_CODE = 'mx'`、`VITE_SITE_NAME = '墨西哥站'`、`VITE_APP_CONTEXT_PATH = '/mx/'`，**没有任何 MX 独立的西班牙语 Title 或 Description**；原项目主站与 MX 复用同一套英文文案，西语仅靠客户端 Google Translate。

#### 2. 本阶段固定默认文案（无二次选择分支）

- **主站（main）首页 Title**：
  `One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform`（原项目 `pageTittle` 原文）。
- **MX（mx）首页 Title**（固定）：
  `Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture`。
  （基于原项目真实 `pageTittle` 精简并加上真实站点标识 `Medwish Mexico`，区分主站与 MX 首页，避免完全重名；语言为英文，与实际 SSR 内容一致。）
- **主站与 MX 首页 Description**：
  共用原项目真实英文 `metaDescription` 原文（见上），不新增虚构的西班牙语 SEO 文案。
- **Title 模板**：非首页默认 `titleTemplate: '%s | Medwish'`；主站与 MX 首页使用上述完整 Title（`titleTemplate: false`），不再追加 `| Medwish`。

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
| 测试页（`/ssr-test`、`/site-only`、`/ssr-error-test`） | `route.meta.seo.noindex === true` | `noindex, nofollow` |
| 404 / 500 错误页 | `error.vue` 独立设置 | `noindex, nofollow` |
| 私人及交易页面（如 `/cart`、`/mx/cart`、`/login`、`/order`） | 复用 `utils/site.ts` 导出的 `isPrivatePath(route.path)`（`route.path` 含 `/mx` 前缀时先按当前站点 `requestBasePath` 剥离为逻辑路径，或直接对 `/mx/cart` 首段归一化后匹配同一 `PRIVATE_FIRST_SEGMENTS`）或 `meta.seo.noindex` | `noindex, nofollow` |
| 页面显式声明 `meta.seo.noindex` | `route.meta.seo.noindex === true` | `noindex, nofollow` |

#### HTTP `X-Robots-Tag` 与 HTML Meta 的同步边界（明确说明）

- **中间件无法读取 `route.meta`**：`server/middleware/site.ts` 执行时 Vue Router 尚未解析页面，**不能**声称中间件能让测试页、私人页的 `meta.seo.noindex` 自动变成 HTTP `X-Robots-Tag`。
- **本阶段验收边界**：
  - 全站级 noindex（staging / 未知 Host）：**同时输出 HTTP `X-Robots-Tag` 和 HTML `<meta name="robots">`**，两者同源同值，无冲突。
  - 页面级 noindex（测试页 / 404 / 500 / 私人页）：**本阶段保证输出 HTML `<meta name="robots" content="noindex, nofollow">`**。其中 404/500 本身已返回正确的 HTTP 状态码 `404`/`500`。
  - **可选增强（非默认承诺）**：若要求测试页/私人页在 SSR 首屏也携带 HTTP `X-Robots-Tag`，可在页面 `setup` 中通过 `useRequestEvent()` 调用 H3 `setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')`（Nuxt 默认非流式 SSR 在 `renderToString` 结束后才提交响应头，SSR 首屏可行；SPA 客户端导航为同文档内更新，无新文档响应头）。该增强需在 M3.2 通过真实 HTTP 响应头测试验证后方可保留，否则仅保留 HTML meta 并在文档中注明。

### 3.6 Open Graph 与 Twitter Card

- **统一输出字段**：
  - `og:title`：等于最终页面 Title。
  - `og:description`：等于最终页面 Description。
  - `og:url`：等于当前 Canonical（仅正式可信页面输出；未知 Host / staging / 404 / 500 不输出）。
  - `og:type`：默认 `website`，文章/商品详情页可通过 `meta.seo.ogType` 声明为 `article` / `product`。
  - `og:site_name`：主站 `Medwish`，MX `Medwish Mexico`（与 `SITE_DEFINITIONS.siteName` 对齐）。
  - `og:locale`：主站与 MX 均为 **`en_US`**。
  - `twitter:card`：未配置真实分享图时使用 `summary`；配置了真实 `og:image` 时使用 `summary_large_image`。
  - `twitter:title` / `twitter:description`：与 `og:title` / `og:description` 一致。
- **图片约束**：本阶段**不编造任何 `og:image` 地址**；仅当页面 `meta.seo.ogImage` 提供真实存在的图片 URL 时才输出 `og:image`。

### 3.7 `/robots.txt` 实现规则（含静态资源与 MX 子路径）

新增 `server/routes/robots.txt.ts`（动态 Nitro 路由，复用中间件已写入的 `event.context.site` 与 `siteEnv`）：

1. **未知 Host 或 staging 环境**（`!event.context.site?.isTrustedHost || siteEnv === 'staging'`）：
   ```text
   User-agent: *
   Disallow: /
   ```
   - 不输出任何 `Sitemap:` 行。
2. **正式主站与正式 MX（子路径 / 独立域名）**：
   - **允许抓取 `/_nuxt/` 静态资源**：规则中**不包含** `Disallow: /_nuxt/`。
     - **原因**：`/_nuxt/` 存放页面运行所需的 JS bundle、CSS 与字体等静态资源。Googlebot 等现代搜索引擎采用“抓取 HTML → 抓取 JS/CSS 渲染页面（WRS）→ 索引渲染后内容”的两阶段机制。若禁止抓取 `/_nuxt/`，搜索引擎将无法加载页面脚本与样式，导致页面渲染空白、无法识别真实内容与移动端适配，进而造成收录下降或排名受损。
   - **保留接口路径限制**：`Disallow: /api/`、`Disallow: /dev-api/`，避免爬虫抓取无意义的接口响应或触发后端请求。
   - **私人页面规则（单一配置源生成）**：
     - 直接从 `utils/site.ts` 导出的 `PRIVATE_FIRST_SEGMENTS`（一级路径段数组）生成，不维护两份独立清单。
     - 对**主站 Host 与主站 MX 子路径请求**，同时输出主站前缀与 `/mx` 前缀两组规则：
       ```text
       User-agent: *
       Allow: /
       Disallow: /api/
       Disallow: /dev-api/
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
       Disallow: /mx/cart
       Disallow: /mx/cartshare
       Disallow: /mx/login
       Disallow: /mx/register
       Disallow: /mx/order
       Disallow: /mx/orderconfirm
       Disallow: /mx/confirm
       Disallow: /mx/pay
       Disallow: /mx/payres
       Disallow: /mx/settlement
       Disallow: /mx/after-sale
       Disallow: /mx/my
       Disallow: /mx/user
       Disallow: /mx/user-center
       Disallow: /mx/profile
       Disallow: /mx/withdraw
       Disallow: /mx/invite
       ```
     - 对**MX 独立域名请求**（如 `mx.medwish.com/robots.txt`），按根路径规则输出（即仅输出无前缀的 `/cart`、`/login`、`/order` 等规则；若同时输出 `/mx/...` 亦无害，但保持根路径规则简洁明确）。
     - 说明：Google 对 `Disallow: /cart` 采用前缀匹配，可同时覆盖 `/cart`、`/cart/confirm` 等子路径，与 `isPrivatePath()` 按一级段匹配的语义一致；`/cartoon`、`/order-history` 不属于私人段，不会被 `isPrivatePath()` 误判。
   - **不声明 `Sitemap:`**，因为 `/sitemap.xml` 尚不存在；待业务页面和数据接口迁移后单独规划。

### 3.8 普通页面与 `error.vue` 的边界

| 页面类型 | 是否经过 `app.vue` | SEO 实现位置 | 输出内容 |
|---|---|---|---|
| 普通页面（`/`、`/mx/`、测试页、后续业务页） | 是 | `app.vue` → `useSiteSeo()` | Canonical（符合规则时）、Title、Description、Robots、OG、Twitter |
| 404 页面（如 `/non-exist-page-test`） | **否**（`NuxtRoot` 直接渲染 `error.vue`） | `error.vue` 独立实现 | Title（如 `404 - Page Not Found | Medwish`）、Description、`robots: noindex, nofollow`；**不输出 Canonical** |
| 500 页面（SSR 异常） | **否** | `error.vue` 独立实现 | Title（如 `500 - Server Error | Medwish`）、Description、`robots: noindex, nofollow`；**不输出 Canonical**；不渲染堆栈 |

- `error.vue` 独立通过 `useSite()` 确保读取到当前请求的 `requestContext`，标题站点后缀与当前站点一致。
- **敏感信息边界**：`error.vue` 模板当前仅展示 `statusCode` 与通用提示文案（或 `statusMessage`），**禁止**在模板或 Head 中输出 `error.stack`、`error.cause` 或服务器文件路径；测试需验证 SSR 500 响应 HTML 与 `__NUXT_DATA__` 中不含内部堆栈与 `D:/` 等服务器路径。

### 3.9 多站点 SEO 输出矩阵（目标态）

假设正式 MX 独立域名为 `mx.medwish.com`（通过 `NUXT_MX_HOSTS` 注入）：

| 访问方式 | 站点识别 (`siteCode` / `matchedBy`) | Canonical | `<html lang>` / `og:locale` | Title 默认值 | Robots Meta | `X-Robots-Tag` |
|---|---|---|---|---|---|---|
| `https://www.medwish.com/` | `main` / `main-host` | `https://www.medwish.com/` | `en` / `en_US` | 主站首页 Title（固定原文） | 无限制（正常收录） | 无 |
| `https://www.medwish.com/mx/` | `mx` / `mx-path` | `https://www.medwish.com/mx/` | `en` / `en_US` | MX 首页 Title（固定 `Medwish Mexico: ...`） | 无限制（正常收录） | 无 |
| `https://mx.medwish.com/` | `mx` / `mx-host` | `https://www.medwish.com/mx/` | `en` / `en_US` | MX 首页 Title（固定 `Medwish Mexico: ...`） | 无限制（正常收录） | 无 |
| `https://mx.medwish.com/product-detail?id=1` | `mx` / `mx-host` | `https://www.medwish.com/mx/product-detail?id=1` | `en` / `en_US` | 页面 Title / MX 默认 | 无限制（正常收录） | 无 |
| `https://www.medwish.com/cart` 或 `/mx/cart` | `main` / `mx` | `https://www.medwish.com[/mx]/cart`（无 Query） | `en` / `en_US` | 页面 Title / 站点默认 | `noindex, nofollow` | 无（可选增强） |
| `https://www.medwish.com/ssr-test` | `main` / `main-host` | `https://www.medwish.com/ssr-test` | `en` / `en_US` | 测试页 Title | `noindex, nofollow` | 无（可选增强） |
| `https://www.medwish.com/non-exist` | `main` / `main-host`（HTTP 404） | **不输出** | `en` / `en_US` | `404 - Page Not Found` | `noindex, nofollow` | 无 |
| `https://www.medwish.com/ssr-error-test?boom=1` | `main` / `main-host`（HTTP 500） | **不输出** | `en` / `en_US` | `500 - Server Error` | `noindex, nofollow` | 无 |
| `https://unknown.example.com/` | `main` / `fallback`（未信任） | **不输出** | `en` / `en_US` | 主站默认 Title | `noindex, nofollow` | `noindex, nofollow` |
| `https://www.medwish.com/` + 伪造 `X-Forwarded-Host: mx.medwish.com` | `main` / `main-host` | `https://www.medwish.com/` | `en` / `en_US` | 主站首页 Title | 无限制（正常收录） | 无 |
| `https://staging.medwish.com/` | `main` / `main-host` | **不输出** | `en` / `en_US` | 页面 Title / 主站默认 | `noindex, nofollow` | `noindex, nofollow` |

### 3.10 SSR 与客户端一致性、去重与并发隔离

1. **SSR 首屏直出**：普通页面在 `app.vue` 的 `useSiteSeo()` 中读取 `useState('request-site-context')` 与 `route.meta.seo`，由 Unhead 在 SSR 渲染时直接写入 HTML `<head>`，不依赖客户端 JS 执行。
2. **水合一致**：SSR 与客户端首屏使用同一份序列化 `requestContext` 与 `route.meta.seo`；语言、Title 模板、默认文案均为确定性纯函数，无水合差异。
3. **SPA 切换与前进/后退**：`useSiteSeo()` 内的 `computed` 同时依赖 `route.meta` 与 `requestContext`；`plugins/site.client.ts` 在 `router.afterEach`（`!failure`）提交 `requestContext`，`page:finish` 兜底，Unhead 在同一渲染周期内批量更新 DOM。
4. **导航取消不污染 SEO**：`router.beforeEach` 返回 `false` 时，目标组件不挂载，`route` 与 `requestContext` 均不变化，`<head>` 保持不变。
5. **标签唯一性**：Canonical 仅在 `useSiteSeo()` 输出；`useSeoMeta` 按 `name` / `property` 自动去重；`error.vue` 独立输出时因 `app.vue` 未挂载，不会产生双份标签。
6. **并发隔离**：所有请求级数据均存于 `event.context` → `useState('request-site-context')`，无模块级可变状态，40 路混合并发不串站。

---

## 四、C. 分阶段实施计划（M3.1 / M3.2 / M3.3）

### 阶段 M3.1：全局 SEO 派生、语言统一与多站点 Canonical/Title 落地

- **修改目标**：
  1. 建立 `SiteSeoConfig` / `PageSeoMeta` 类型与站点默认 SEO 配置（语言统一 `en` / `en_US`，文案按 §3.4 固定）。
  2. 新增 `useSiteSeo()` 并在 `app.vue` 挂载一次，普通页面 SSR 直出 Canonical、Title、Description、OG、Twitter。
  3. 落地唯一 Canonical 规则（未知 Host 与 staging 不输出 Canonical），修正 `pages/index.vue` 硬编码主站标题。
- **预计修改文件**：
  - 修改：`types/index.ts`、`config/sites.ts`、`app.vue`、`pages/index.vue`
  - 新增：`composables/useSiteSeo.ts`
- **具体实现内容**：
  - `SiteDefinition` 增加只读 `seo`（主站/MX 固定 Title、共用英文 Description、`ogSiteName`、`ogLocale: 'en_US'`、`htmlLang: 'en'`）。
  - `RouteMeta` 增加 `seo?: PageSeoMeta`（`title?`、`description?`、`noindex?`、`ogType?`、`ogImage?`）。
  - `useSiteSeo()` 使用 `useHead`（`htmlAttrs.lang='en'`、`titleTemplate`、条件 Canonical）与 `useSeoMeta`（description、全站级 robots、OG、Twitter）。
- **自动化测试内容**：
  - 新增 `tests/seo-head.test.mjs`：检查 `/`、`/mx/`、MX 独立域名 `/`、未知 Host、伪造 `X-Forwarded-Host`、staging 的原始 SSR HTML `<head>`、`<html lang>` 与 HTTP 状态码。
- **验收标准**：
  - `/`、`/mx/`、MX 独立域名 `/` 输出正确的唯一 Canonical 与固定 Title/Description；`html lang="en"`、`og:locale="en_US"`；未知 Host 与 staging 无 Canonical 且有 `noindex, nofollow`。
- **可能的风险**：
  - Title 模板叠加导致品牌名重复：首页使用完整 Title（不套模板），其他页面按需使用 `titleTemplate`。

### 阶段 M3.2：页面级 Robots、`error.vue` 独立 SEO 与 `/robots.txt`

- **修改目标**：
  1. 测试页、私人/交易页（含 `/mx/cart` 等 MX 子路径）输出页面级 HTML `noindex, nofollow`。
  2. `error.vue` 独立输出 404/500 的 Title、Description、`noindex, nofollow`，不输出 Canonical、不泄露堆栈。
  3. 实现 `/robots.txt`：允许抓取 `/_nuxt/` 静态资源，保留接口限制，主站与 MX 子路径私人规则由同一 `PRIVATE_FIRST_SEGMENTS` 配置生成，不声明不存在的 `Sitemap:`。
  4. 新增可控 SSR 500 测试路由 `/ssr-error-test`（仅测试用途，排除 MX 克隆）。
- **预计修改文件**：
  - 修改：`pages/ssr-test.vue`、`pages/site-only.vue`、`error.vue`、`utils/site.ts`（导出只读 `isPrivatePath` 与私人段列表）、`composables/useSiteSeo.ts`、`config/mx-routes.ts`（仅将测试路由加入现有排除列表）
  - 新增：`server/routes/robots.txt.ts`、`pages/ssr-error-test.vue`
- **具体实现内容**：
  - `ssr-test.vue`、`site-only.vue`、`ssr-error-test.vue` 声明 `seo: { noindex: true }`；`ssr-error-test.vue` 仅在 SSR 且 `query.boom === '1'` 时抛出测试异常（内部堆栈置于非序列化字段，验证不泄露）。
  - `error.vue` 独立调用 `useSite()` + `useSeoMeta` / `useHead` 输出 404/500 SEO。
  - `server/routes/robots.txt.ts` 由 `PRIVATE_FIRST_SEGMENTS` 生成主站与 `/mx` 前缀规则，不含 `/_nuxt/` 与 `Sitemap:`。
  - （可选验证）评估页面级 `noindex` 通过 `useRequestEvent()` + `setHeader` 输出 SSR `X-Robots-Tag` 的实际效果。
- **自动化测试内容**：
  - 扩展 `tests/seo-head.test.mjs`：
    - `/ssr-test`、`/site-only`、`/cart`、`/mx/cart` 含 HTML `noindex, nofollow`；
    - `/non-exist-page-test` 返回 HTTP 404，原始 HTML 含唯一 Title/Description、`noindex, nofollow` 且无 Canonical；
    - `/ssr-error-test?boom=1` 返回 HTTP 500，原始 HTML 含唯一 Title/Description、`noindex, nofollow`、无 Canonical，且不包含异常堆栈与服务器路径；
    - `/robots.txt` 在 prod 主站/MX 返回包含 `/cart` 与 `/mx/cart` 规则（无 `/_nuxt/`、无 `Sitemap:`），在 staging/未知 Host 返回 `Disallow: /`。
- **验收标准**：
  - 测试页、私人页、404/500 均不被索引；正常主站与 MX 页面无 `noindex`；`robots.txt` 符合资源抓取与多站点私人路径要求。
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
| 修改 | `config/sites.ts` | 写入主站/MX 固定 Title 与共用英文 Description、`en` / `en_US` 声明 | M3.1 |
| 新增 | `composables/useSiteSeo.ts` | 全局唯一普通页面 SEO 派生：`useHead` + `useSeoMeta`，实现唯一 Canonical 规则与页面级 robots | M3.1 |
| 修改 | `app.vue` | 在 `useSite()` 后调用一次 `useSiteSeo()`（仅作用于普通页面） | M3.1 |
| 修改 | `pages/index.vue` | 移除硬编码 `useHead({ title: 'Medwish 主站 - Nuxt SSR' })`，改为 `definePageMeta({ seo: ... })` | M3.1 |
| 新增 | `tests/seo-head.test.mjs` | 生产产物原始 HTML `<head>`、HTTP 状态码/响应头、多站点隔离、未知 Host/staging、真实 404/500、`robots.txt` 测试 | M3.1/M3.2 |
| 修改 | `pages/ssr-test.vue` | 声明 `meta.seo.noindex = true` | M3.2 |
| 修改 | `pages/site-only.vue` | 声明 `meta.seo.noindex = true` | M3.2 |
| 新增 | `pages/ssr-error-test.vue` | 可控 SSR 500 测试页（`?boom=1` 触发，声明 `noindex`） | M3.2 |
| 修改 | `config/mx-routes.ts` | 仅将 `/ssr-error-test` 加入现有测试路由排除列表（不改克隆架构） | M3.2 |
| 修改 | `error.vue` | 独立输出 404/500 的 Title、Description、`noindex, nofollow`，不输出 Canonical、不泄露堆栈 | M3.2 |
| 修改 | `utils/site.ts` | 导出只读 `isPrivatePath` 与 `PRIVATE_FIRST_SEGMENTS` 列表供页面级 noindex 与 `robots.txt` 单一数据源复用 | M3.2 |
| 新增 | `server/routes/robots.txt.ts` | 动态输出 `/robots.txt`：允许 `/_nuxt/`，保留接口限制，同一配置生成主站与 `/mx` 私人路径规则，无 `Sitemap:` | M3.2 |
| 新增 | `tests/seo-spa.test.mjs` | Headless Chrome 验证 SPA 切换、前进后退、取消导航与 40 路并发 SEO 隔离 | M3.3 |
| 修改 | `tests/run-all.mjs` | 接入 `seo-head.test.mjs` 与 `seo-spa.test.mjs` | M3.1–M3.3 |
| 修改 | `README.md` / `TEST-REPORT.md` | 记录页面 `meta.seo` 使用规范、Robots 双层边界与 M3 验证结果 | M3.3 |

**明确不修改**：
- `composables/useSitePath.ts` 与路由克隆核心逻辑（F3 `//mx/` 移出 M3）。
- `plugins/site.client.ts` 站点识别逻辑（默认不动）。
- `plugins/api.ts`、`stores/`、登录/Token/购物车逻辑、原 `shop` 项目、任何依赖与 Nuxt 版本。

---

## 六、E. 测试方案设计（含真实 404 / 500）

所有测试针对真实 `pnpm build` 后的 `.output` 生产产物，检查**原始 HTTP 响应 HTML、HTTP 状态码/响应头**与**真实 Chromium 行为**，不以 Vue 组件状态代替 HTML 断言。

| # | 测试项 | 测试方法 | 关键断言 |
|---|---|---|---|
| 1 | **SSR 原始 HTML Canonical** | `httpRequest` 请求 `/`、`/product-detail?id=8&utm_source=x`、`/mx/product-detail?id=8` | `<head>` 中恰好 1 个 `<link rel="canonical">`，`href` 为 `https://www.medwish.com/...`，剔除 `utm_source` |
| 2 | **语言与区域声明** | 请求 `/`、`/mx/`、MX 独立域名 `/` | `<html lang="en">`、`og:locale` 均为 `en_US`，**不出现** `es-MX` / `es_MX` |
| 3 | **Title 与 Description** | 请求 `/`、`/mx/`、MX 独立域名 `/` | 恰好 1 个 `<title>` 与 1 个 `<meta name="description">`；Title 分别为固定主站/MX 文案，Description 为共用英文原文 |
| 4 | **全站级 Robots（响应头 + Meta）** | 请求 staging Host、未知 Host | HTTP `X-Robots-Tag: noindex, nofollow` 与 HTML `<meta name="robots" content="noindex, nofollow">` 同时存在且不冲突 |
| 5 | **页面级 Robots（含 MX 子路径）** | 请求 `/ssr-test`、`/site-only`、`/cart`、`/mx/cart` | HTML 均含 `noindex, nofollow`；不声称中间件自动输出页面级 `X-Robots-Tag`（可选增强单独验证） |
| 6 | **Open Graph / Twitter** | 请求 `/`、`/mx/`、MX 独立域名 `/` | `og:title`、`og:description`、`og:type`、`og:site_name` 唯一；`og:url` 等于 Canonical；无编造的 `og:image` |
| 7 | **MX 子路径与独立域名 Canonical 一致性** | 对比 `www.medwish.com/mx/...` 与 `mx.medwish.test/...` | 相同逻辑页面 Canonical 均为 `https://www.medwish.com/mx/...`，绝不指向 `mx.medwish.test` |
| 8 | **伪造 `X-Forwarded-Host` 安全** | `Host: www.medwish.com` + `X-Forwarded-Host: mx.medwish.test` | 仍识别为主站，Canonical 为 `https://www.medwish.com/`，不受伪造头影响 |
| 9 | **真实 404 错误页** | 请求 `/non-exist-page-test`（生产产物） | HTTP 状态码 `404`；原始 HTML 含唯一 Title、Description、`noindex, nofollow`，且无 Canonical |
| 10 | **可控真实 500 错误页** | 新增 `/ssr-error-test?boom=1` 测试路由在 SSR `setup` 抛出测试异常，请求生产产物 | HTTP 状态码 `500`；原始 HTML 含唯一 Title、Description、`noindex, nofollow`；**无 Canonical**；HTML 与 `__NUXT_DATA__` 均不含内部异常堆栈、`D:/` 等服务器路径或敏感标记 |
| 11 | **`/robots.txt` 规则** | 分别请求 prod 主站、prod MX 子路径、MX 独立域名、staging、未知 Host 的 `/robots.txt` | 返回 200 `text/plain`；staging/未知 Host 为 `Disallow: /`；prod 主站包含 `/cart` 与 `/mx/cart` 等规则，MX 独立域名包含 `/cart`；**不含 `Disallow: /_nuxt/`**，保留 `/api/`、`/dev-api/`，**不含 `Sitemap:`** |
| 12 | **SPA 切换、取消导航与前进后退** | Headless Chrome：`/` → `/mx/` → `/`，注册 `beforeEach` 取消导航，`history.back()`/`forward()` | 每次切换后 Canonical/Title/Description/OG 唯一且正确；取消导航时 URL 与 `<head>` 不变；无 Vue Router 新增告警与水合告警 |
| 13 | **并发 SEO 隔离与产物自包含回归** | 40 路混合并发请求 + `postbuild` + WSL Linux Node 20 仅 `.output` 启动 | 每份 HTML 的 Canonical/Title/Robots/OG 与请求完全匹配；`.output` 无外部依赖与构建机绝对路径残留 |

---

## 七、风险和边界（非本次 M3 范围）

1. **不实现 Sitemap**：`/sitemap.xml` 尚不存在，本阶段 `/robots.txt` 不输出 `Sitemap:` 指令，待业务页面与数据接口迁移后再规划。
2. **不实现西班牙语 SSR / `hreflang` / JSON-LD**：不改变现有 Google Translate 客户端翻译方案，不声明 `es-MX` / `es_MX` 或不存在的语言版本；商品/组织 JSON-LD 留待后续详情页改造。
3. **不修复 F3（`//mx/` 路由告警）**：留待后续路由与部署整理阶段，本阶段不触碰路由克隆与路径拼接逻辑。
4. **不合并旧 `site` state（F5）、不全局清理历史 `any`（F4）**：仅保证新增 SEO 代码严格类型化且不依赖旧 `site` state。
5. **不迁移业务页面、不改业务逻辑**：`/ssr-error-test` 仅为验证生产 500 行为的测试路由，不涉及任何业务页面；不修改登录、Token、购物车；不升级 Nuxt / Nitro / Vue；不修改原 `shop` 项目。
6. **不编造文案或图片**：默认 SEO 文案严格按 §3.4 固定方案取自原 `shop` 项目真实英文内容，不编造西语 SEO 文案或 `og:image` 地址。
