# M3：SEO 基础能力完善——实施方案（修订版 3）

> 版本：REVISED-3（2026-12-15）
> 审查基线：GitHub 远端 `sumorang/medwish-nuxt-shop` 的 `develop` 分支 HEAD：**`ff983864fe7f777bc33d31e64b49ddf767f95bb5`**（已与本地 `hub-develop` 核对一致）
> 文档性质：在 `M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md` 基础上明确 M3.1/M3.2 页面标题迁移顺序、测试脚本分阶段接入方式与站点静态 SEO 配置读取方式。**不包含任何代码、配置、测试或依赖修改，不创建开发 Commit。**

---

## 本轮修订说明

### 1. 修正 M3.1 与 M3.2 的页面标题迁移顺序

- **M3.1**：
  - 修改 `pages/ssr-test.vue`：将原有 `definePageMeta({ title: 'SSR 测试页' })` 与 `useHead({ title: 'SSR 测试页 - Medwish' })` 迁移为 `definePageMeta({ seo: { title: 'SSR 测试页' } })`，**移除重复的旧标题设置方式**，统一由全局 `useSiteSeo()` 输出 `<title>`、`og:title`、`twitter:title`。
  - 将 `pages/ssr-test.vue` 列入 **M3.1** 修改文件清单。
  - M3.1 完成后，`/ssr-test` 即作为真实存在的 HTTP 200 内页，验证内页三处标题一致性与 ` | Medwish` 后缀。
- **M3.2**：
  - 在 `pages/ssr-test.vue` 已有的 `definePageMeta({ seo: ... })` 基础上**仅补充 `noindex: true`**（`seo: { title: 'SSR 测试页', noindex: true }`），不再重复安排标题迁移。
  - 同步调整 M3.1/M3.2 的实施内容、文件清单与验收标准。

### 2. 明确测试脚本接入阶段（`tests/run-all.mjs` 显式清单）

`tests/run-all.mjs` 使用显式测试文件列表，按阶段同步接入，确保每阶段完成后执行 `pnpm test:site` 均覆盖该阶段新增测试：

| 阶段 | 测试变更 | `tests/run-all.mjs` 操作 | `pnpm test:site` 覆盖范围 |
|---|---|---|---|
| **M3.1** | 扩展 `tests/site-utils.test.mjs`；新增 `tests/seo-head.test.mjs`（首页/内页三处标题、Canonical、语言、伪造头、全站级 Robots） | **同步将 `tests/seo-head.test.mjs` 加入显式测试文件列表** | 原有测试 + `site-utils` 新增用例 + `seo-head` 首屏 SSR 测试 |
| **M3.2** | 扩展 `tests/site-utils.test.mjs`（`isPrivatePath`、Canonical 白名单）；扩展 `tests/seo-head.test.mjs`（`/ssr-test`、`/site-only` 页面级 `noindex`、真实 404/500、`/robots.txt`） | 无需新增文件名（复用已接入的 `seo-head.test.mjs`），核对新用例已包含在文件内 | M3.1 全部 + M3.2 新增单元与 HTTP 集成用例 |
| **M3.3** | 新增 `tests/seo-spa.test.mjs`（真实页面 SPA 切换、取消导航、前进后退、40 路并发隔离） | **同步将 `tests/seo-spa.test.mjs` 加入显式测试文件列表** | 全部单元 + 生产 HTTP + 浏览器 SPA + 并发隔离测试 |

### 3. 明确站点 SEO 静态配置的读取方式

- **不在 `RequestSiteContext` 或 `SiteConfig` 中增加 `seo` 字段**：`SiteDefinition.seo`（默认标题、描述、品牌后缀、`ogSiteName`、`ogLocale`、`htmlLang`）是**构建期/模块级只读静态配置**，不随请求 Host 或路径变化，无需复制进每请求计算的 `RequestSiteContext`，避免冗余序列化与状态膨胀。
- **唯一读取路径**：
  - `useSiteSeo()`（以及 `error.vue`）通过 `const { requestContext } = useSite()` 获取当前请求上下文；
  - 计算属性读取 `const siteDefinition = computed(() => SITE_DEFINITIONS[requestContext.value?.siteCode ?? 'main'])`；
  - 直接读取 `siteDefinition.value.seo` 获取当前站点静态 SEO 配置。
- **无第三套站点状态**：`requestContext`（来自 `event.context.site` → `useState('request-site-context')`）仍是唯一的运行时站点标识来源；`SITE_DEFINITIONS` 为唯一静态配置源；旧 `SiteConfig` 不承载任何 SEO 数据。

---

## 目录

- [一、审查基线与已核实的关键事实](#一审查基线与已核实的关键事实)
- [二、A. 当前代码审查报告](#二a-当前代码审查报告)
- [三、B. 技术方案](#三b-技术方案)
  - [3.1 总体架构、API 分工与静态配置读取](#31-总体架构api-分工与静态配置读取)
  - [3.2 语言与区域声明（统一 `en` / `en_US`）](#32-语言与区域声明统一-en--en_us)
  - [3.3 Canonical URL 唯一规则](#33-canonical-url-唯一规则)
  - [3.4 Title Template 与分享标题一致性规则（固定版）](#34-title-template-与分享标题一致性规则固定版)
  - [3.5 Robots 双层实现机制与 HTTP 头边界](#35-robots-双层实现机制与-http-头边界)
  - [3.6 Open Graph 与 Twitter Card](#36-open-graph-与-twitter-card)
  - [3.7 `/robots.txt` 实现规则（仅全站级环境规则与接口限制）](#37-robotstxt-实现规则仅全站级环境规则与接口限制)
  - [3.8 普通页面与 `error.vue` 的边界](#38-普通页面与-errorvue-的边界)
  - [3.9 多站点 SEO 输出矩阵（目标态，基于真实路由）](#39-多站点-seo-输出矩阵目标态基于真实路由)
  - [3.10 SSR 与客户端一致性、去重与并发隔离](#310-ssr-与客户端一致性去重与并发隔离)
- [四、C. 分阶段实施计划（M3.1 / M3.2 / M3.3）](#四c-分阶段实施计划m31--m32--m33)
- [五、D. 预计文件修改清单](#五d-预计文件修改清单)
- [六、E. 测试方案设计（真实路由 HTTP 测试 + 纯函数单元测试）](#六e-测试方案设计真实路由-http-测试--纯函数单元测试)
- [七、风险和边界（非本次 M3 范围）](#七风险和边界非本次-m3-范围)

---

## 一、审查基线与已核实的关键事实

1. **代码基线**：GitHub `develop` 与本地 `hub-develop` 均为 `ff983864fe7f777bc33d31e64b49ddf767f95bb5`。
2. **当前真实页面清单（目录核实）**：`pages/` 下仅有 `index.vue`、`ssr-test.vue`、`site-only.vue`；无 `cart`、`product-detail`、`cartoon`、`order-history` 页面。请求这些不存在的路径会返回 HTTP 404 并渲染 `error.vue`。
3. **Nuxt 错误页渲染机制（源码核实）**：
   - `nuxt/dist/app/components/nuxt-root.vue`（编译于 `.nuxt/dist/server/server.mjs` L42264–L42274）：当 `useError()` 非空（404/500）时，`NuxtRoot` 直接渲染 `error.vue`，**跳过 `app.vue`**。因此 `app.vue` 中的全局 `useSiteSeo()` 不会作用于错误页，`error.vue` 必须独立实现 SEO。
4. **Unhead `useSeoMeta` 与 `titleTemplate` 行为（源码核实）**：
   - `unhead@2.1.19` 的 `useSeoMeta` 将 `title` / `titleTemplate` 传给核心 Head，`og:title` 由 `InferSeoMetaPlugin` 推断，`twitter:title` 不会自动应用 `titleTemplate`。因此必须在应用层先算出最终 `resolvedTitle` 并同时赋给 `title`、`ogTitle`、`twitterTitle`。
5. **中间件与页面元信息的时序**：
   - `server/middleware/site.ts` 在 Vue Router 解析与页面组件实例化之前执行，此时**不存在** `route.meta`，无法读取 `definePageMeta({ seo: { noindex: true } })`。页面级 `noindex` 必须由 Nuxt 应用层在渲染阶段输出 HTML `<meta name="robots">`。
6. **现有私人路径匹配逻辑（代码核实）**：
   - `utils/site.ts` L236–L239：`isPrivatePath(logicalPath)` 提取第一个非空路径段（小写）精确匹配 `PRIVATE_FIRST_SEGMENTS`（L242–L260）。`/cart/confirm` 命中 `/cart`，`/cartoon`、`/order-history` 不命中。
   - 注意：`robots.txt` 的 `Disallow` 是纯前缀匹配（`/cart` 会匹配 `/cartoon`），与 `isPrivatePath()` 语义不同，因此私人页面不写入 `robots.txt`。
7. **原项目 SEO 文案核实（只读 `d:\git\1medwish\shop`，未修改）**：
   - 主站与 MX 共用同一份英文首页 SEO 文案，原项目无独立 MX 西语 SEO 配置（详见 §3.4）。

---

## 二、A. 当前代码审查报告

### 2.1 相关文件及代码位置

| 文件 | 行号/位置 | 当前职责 | 与 SEO 的关系 |
|---|---|---|---|
| `utils/site.ts` | L236–L260 | `isPrivatePath()`、`PRIVATE_FIRST_SEGMENTS` | 私人/交易一级路径段唯一配置（段边界精确匹配），供 Canonical 参数剥离与页面级 `noindex` 复用 |
| `utils/site.ts` | L262–L298 | `pickCanonicalSearch()`、`buildCanonicalUrl()` | 已实现 Canonical 计算：固定 `siteOrigin`，主站 `''`、MX `'/mx'`，Query 白名单与追踪参数剔除 |
| `utils/site.ts` | L301–L451 | `resolveSiteContext()`、`resolveClientSiteContext()` | 计算 `canonicalUrl`、`robotsDirective`（staging / 未知 Host 为 `'noindex, nofollow'`） |
| `config/sites.ts` | L15–L66 | `SITE_DEFINITIONS`（main / mx） | 只读静态配置源：`canonicalOrigin: 'https://www.medwish.com'`，`canonicalBasePath: '' | '/mx'`，`translate.originalLanguage: 'en'` |
| `server/middleware/site.ts` | L60–L87 | 每请求计算站点上下文，输出 `X-Robots-Tag` | 仅覆盖全站级 noindex（staging / 未知 Host），无法读取页面 `route.meta` |
| `types/index.ts` | L40–L78 | `RequestSiteContext`、`SiteConfig` | 已含 `canonicalUrl`、`robotsDirective?: 'noindex, nofollow'`；不含静态 SEO 配置字段 |
| `composables/useSite.ts` | L37–L64 | 初始化 `site`、`request-site-context`、`site-env`、`mx-allowed-hosts` | 提供响应式 `requestContext`（含 `siteCode`），作为全局 SEO 唯一运行时事实源 |
| `app.vue` | L1–L14 | 根组件，`useSite()` + `<NuxtLayout><NuxtPage/></NuxtLayout>` | 普通页面全局 SEO 挂载点；**错误页不经过 `app.vue`** |
| `nuxt.config.ts` | L93–L102 | `app.head`：`htmlAttrs.lang='en'`、`charset`、`viewport` | 无全局 title/description/canonical/robots/OG |
| `pages/index.vue` | L7–L10 | `definePageMeta({ alias: ['/index'] })`，`useHead({ title: 'Medwish 主站 - Nuxt SSR' })` | 硬编码主站标题，MX 页面错误沿用 |
| `pages/ssr-test.vue` | L105–L113 | `definePageMeta({ title: 'SSR 测试页' })`，`useHead({ title: 'SSR 测试页 - Medwish' })` | 真实存在的 200 内页/测试页，M3.1 迁移标题，M3.2 增加 `noindex` |
| `pages/site-only.vue` | L22 | `useHead({ title: '仅 useSite 测试页' })` | 真实存在的 200 测试页，未设置 `noindex` |
| `error.vue` | L23–L39 | 404/500 错误页，`useHead({ title: ... })` | 独立渲染（不经过 `app.vue`），无 description、无 `noindex` |
| `config/mx-routes.ts` | L64、L86–L114 | 克隆 MX 路由并写入 `meta.site = 'mx'`；排除 `/ssr-test`、`/site-only` | 本阶段不修改克隆架构；新增测试路由需同步加入排除列表 |
| `tests/site-utils.test.mjs` | 全文 | 使用 esbuild 编译纯 TS 模块后进行 `node:test` 单元测试 | 可直接扩展 `isPrivatePath`、`buildCanonicalUrl`、`pickCanonicalSearch`、`resolvePageSeoTitle` 单元测试 |
| `tests/run-all.mjs` | L18–L28 | 显式列出 6 个测试文件，串行执行 | 新增 `seo-head.test.mjs`（M3.1）与 `seo-spa.test.mjs`（M3.3）时需同步加入列表 |

### 2.2 当前已经具备的能力

1. **可信 Canonical 计算**：`buildCanonicalUrl()` 不读取请求 Host 或 `X-Forwarded-Host`，统一使用 `runtimeConfig.public.siteOrigin` 与站点静态 `canonicalBasePath`；Query 白名单覆盖公开列表/详情，私人页与 UTM 参数自动剔除。
2. **全站级请求上下文与响应头**：中间件已对 staging 与未知 Host 输出 `X-Robots-Tag: noindex, nofollow`，并通过 `useState('request-site-context')` 序列化到客户端，SSR 与 CSR 同源，混合并发隔离。
3. **内置 Unhead 能力**：Nuxt 3.21.11 自带 `useHead` 与 `useSeoMeta`，无需新增依赖，不破坏 M2.5.3 的 `.output` 自包含产物。
4. **纯函数单元测试基建**：`tests/helpers/build-ts.mjs` + `tests/site-utils.test.mjs` 已支持无需新增依赖的纯 TS 单元测试。

### 2.3 尚未实现的能力与已有问题

1. **Canonical 未输出到 HTML**：实测生产产物 `/`、`/mx/`、MX 独立域名 `/` 均无 `<link rel="canonical">`，SPA 切换也不会更新 Head。
2. **Title / Description 缺失站点隔离与默认值**：`/mx/` 与 MX 独立域名 `/` 的 `<title>` 错误显示为 `Medwish 主站 - Nuxt SSR`；全站无 `<meta name="description">`。
3. **Robots 只有单层响应头**：测试页、私人页与 404/500 错误页缺少 HTML `noindex, nofollow`；`/robots.txt` 返回 404。
4. **Open Graph / Twitter Card 完全缺失**。
5. **语言声明需统一**：`htmlAttrs.lang` 已固定为 `'en'`，需补充 MX 与主站一致的 `og:locale = 'en_US'`，不声明 `es-MX`。

### 2.4 旧代码复用与调整边界

- **直接复用**：`utils/site.ts` 的 `buildCanonicalUrl()` / `pickCanonicalSearch()` / `isPrivatePath()` / `PRIVATE_FIRST_SEGMENTS`、`config/sites.ts` 的 `SITE_DEFINITIONS`（扩展只读 `seo` 配置）、`server/middleware/site.ts` 的全站级 `robotsDirective` 计算与 `X-Robots-Tag` 输出、`useSite().requestContext`、现有 esbuild 单元测试基建。
- **需要调整**：
  - `utils/site.ts` 导出只读 `isPrivatePath()`（不改变匹配逻辑）与纯函数 `resolvePageSeoTitle()`。
  - `pages/index.vue` 移除硬编码主站标题；`pages/ssr-test.vue` 在 M3.1 迁移标题、M3.2 补充 `noindex: true`；`pages/site-only.vue` 声明 `noindex`。
  - `error.vue` 独立补齐错误页 SEO；`config/mx-routes.ts` 的测试页排除列表加入新增的可控 500 测试路由。
  - `tests/run-all.mjs` 按阶段接入新增测试文件。
- **需要新增**：`composables/useSiteSeo.ts`、`server/routes/robots.txt.ts`、`pages/ssr-error-test.vue`（仅测试用途）、`tests/seo-head.test.mjs`、`tests/seo-spa.test.mjs`。
- **明确不动**：路由克隆架构、`plugins/site.client.ts` 站点识别逻辑、`//mx/` 路由问题（F3）、旧 `site` state 合并（F5）；不新增 `/cart`、`/product-detail` 等业务或仿真业务路由。

---

## 三、B. 技术方案

### 3.1 总体架构、API 分工与静态配置读取

保留 **“服务端上下文唯一事实源 + 页面路由 `meta` 声明 + 单一 Composable 集中派生输出 + `error.vue` 独立兜底”** 的架构，仅使用 Nuxt 3.21.11 内置 Unhead（`useHead` + `useSeoMeta`），**不增加第三方 SEO 依赖**。

#### 1. 各层职责

1. **`server/middleware/site.ts`（全站级请求层）**：
   - 仅处理请求阶段可判定的规则：Host 识别、路径解析、`canonicalUrl` 计算、staging / 未知 Host 的 `robotsDirective = 'noindex, nofollow'` 与 `X-Robots-Tag` 响应头。不读取 `route.meta`。
2. **`RouteMeta.seo`（页面声明层）**：
   - 页面通过 `definePageMeta({ seo: { title, description, noindex?, ogType? } })` 声明自身 SEO 数据（`title` 为不含品牌后缀的原始页面标题）；动态页面可通过响应式数据覆盖。
3. **`composables/useSiteSeo.ts`（普通页面唯一全局派生层）**：
   - 仅在 `app.vue` 调用一次，依赖 `useSite().requestContext` 与当前 `useRoute().meta.seo`。
   - 调用纯函数 `resolvePageSeoTitle()` 计算最终完整标题 `resolvedTitle`，再统一传给 `useSeoMeta` 的 `title`、`ogTitle`、`twitterTitle`。
   - **`useHead`**：管理 `htmlAttrs.lang = 'en'`、唯一 `<link rel="canonical">`（仅在满足正式可信条件时输出）、`titleTemplate: false`。
   - **`useSeoMeta`**：管理 `title`、`ogTitle`、`twitterTitle`、`description`、`robots`、`ogDescription`、`ogUrl`、`ogType`、`ogSiteName`、`ogLocale`、`twitterCard`、`twitterDescription`。
4. **`error.vue`（错误页独立实现）**：
   - 因 Nuxt `NuxtRoot` 在错误状态下不渲染 `app.vue`，`error.vue` 自行调用 `useHead` / `useSeoMeta` 输出 404/500 的最终 `title`、`og:title`、`twitter:title`、`description`、`robots: 'noindex, nofollow'`，且不输出 Canonical。

#### 2. 站点 SEO 静态配置的读取方式（单一数据源）

- **不向 `RequestSiteContext` / `SiteConfig` 添加 `seo` 字段**：`SiteDefinition.seo` 为静态只读配置，不属于请求级数据，不进入 `event.context.site` 或 `__NUXT_DATA__` 序列化载荷，也不产生第三套站点状态。
- **读取链路**：
  ```ts
  // composables/useSiteSeo.ts 与 error.vue 中的统一读取方式
  const { requestContext } = useSite()
  const currentSiteDefinition = computed<SiteDefinition>(
    () => SITE_DEFINITIONS[requestContext.value?.siteCode ?? 'main']
  )
  const siteSeo = computed(() => currentSiteDefinition.value.seo)
  ```
- **数据流**：`event.context.site.siteCode`（每请求唯一事实）→ `useState('request-site-context')` → `SITE_DEFINITIONS[siteCode].seo`（静态配置）。SSR 与 CSR 使用完全相同的 `siteCode` 与静态表。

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

### 3.4 Title Template 与分享标题一致性规则（固定版）

#### 1. 首页固定完整 Title（不套模板、不追加品牌后缀）

- **主站首页 Title**：
  `One-Stop Hospital Project Solutions Provider | Buy Medical Equipment List Online & Buy Hospital Furniture Platform`（原项目 `shop/src/views/index.vue` L732 `pageTittle` 原文）。
- **MX 首页 Title**（固定）：
  `Medwish Mexico: One-Stop Hospital Project Solutions Provider | Buy Medical Equipment & Hospital Furniture`。
- **主站与 MX 首页 Description**：
  共用原项目 `shop/src/views/index.vue` L734 `metaDescription` 真实英文原文：
  `Medwish is a one-stop hospital project solutions provider connecting international healthcare buyers with medical equipment manufacturers and suppliers in China. Explore medical equipment, buy hospital furniture online, and source complete department packages through one platform. From equipment selection and procurement to international logistics, installation and after-sales support, Medwish helps simplify hospital projects worldwide. Submit your equipment list and request a quotation.`
- 不新增虚构的西班牙语 SEO 文案。

#### 2. 普通内页 Title Template 与品牌后缀（固定）

- **主站内页**：`<页面标题> | Medwish`（例如 `SSR 测试页 | Medwish`）。
- **MX 内页**：`<页面标题> | Medwish Mexico`（**固定使用 `| Medwish Mexico`，不使用 `| Medwish`**）。
- **默认内页标题**：若页面未声明 `meta.seo.title`，回退使用站点默认标题（主站 `Medwish`、MX `Medwish Mexico`），避免输出孤立的 `| Medwish`。
- **首页判定规则**（纯函数 `isHomeRoute(siteCode, logicalPath)`）：
  - `logicalPath === '/'`（主站 `/`、MX `/mx/` 剥离前缀后均为 `/`），或兼容主站 `/index`、MX `/mx/index` 别名归一化后的 `/`。
  - 首页直接使用 §3.4.1 的完整固定 Title，**不再追加** `| Medwish` 或 `| Medwish Mexico`。

#### 3. 保证 `<title>`、`og:title`、`twitter:title` 完全一致

- 新增纯函数 `resolvePageSeoTitle(input)`（放置于 `utils/site.ts`，供 `useSiteSeo()`、`error.vue` 与单元测试共同调用）：
  - 输入：`siteCode`、`logicalPath`、`rawTitle`（页面 `meta.seo.title`）。
  - 内部通过 `SITE_DEFINITIONS[siteCode].seo` 获取静态配置，输出最终完整标题 `resolvedTitle`。
- `useSiteSeo()` 与 `error.vue` 均将**同一个 `resolvedTitle`** 传入：
  - `useSeoMeta({ title: resolvedTitle, ogTitle: resolvedTitle, twitterTitle: resolvedTitle })`
  - 同时通过 `useHead({ titleTemplate: false })` 显式关闭任何全局函数模板，确保 Unhead 不再二次加工标题。

### 3.5 Robots 双层实现机制与 HTTP 头边界

#### A. 全站级 Robots 规则（服务端中间件负责）

由 `server/middleware/site.ts` 在请求阶段判定（无需页面信息）：

| 场景 | HTTP `X-Robots-Tag` | HTML `<meta name="robots">` |
|---|---|---|
| 未知 Host / 未信任 Host | `noindex, nofollow` | `noindex, nofollow`（由全局 `useSiteSeo` 读取 `requestContext.robotsDirective` 输出） |
| staging 环境 | `noindex, nofollow` | `noindex, nofollow`（同上） |
| 正式环境可信 Host | 不输出 | 不输出 `noindex`（默认 `index, follow`，不额外输出限制性 meta） |

#### B. 页面级 Robots 规则（页面 SEO 管理机制负责）

由 `composables/useSiteSeo.ts` 与 `error.vue` 在 Nuxt 渲染阶段判定，**仅输出 HTML `<meta name="robots">`，不在 `robots.txt` 中屏蔽这些页面**：

| 场景 | 判定依据 | HTML `<meta name="robots">` |
|---|---|---|
| 测试页（`/ssr-test`、`/site-only`、`/ssr-error-test`） | `route.meta.seo.noindex === true` | `noindex, nofollow` |
| 404 / 500 错误页 | `error.vue` 独立设置 | `noindex, nofollow` |
| 私人及交易页面（如未来业务页的 `/cart`、`/mx/cart`、`/login`、`/order`） | 复用 `utils/site.ts` 导出的 `isPrivatePath(logicalPath)`（按**一级路径段精确匹配** `PRIVATE_FIRST_SEGMENTS`）或 `meta.seo.noindex` | `noindex, nofollow` |
| 页面显式声明 `meta.seo.noindex` | `route.meta.seo.noindex === true` | `noindex, nofollow` |

- **私人页面不加入 `robots.txt` 的原因**：
  - `robots.txt` 的 `Disallow` 会阻止搜索引擎抓取页面，使爬虫无法读取 HTML 中的 `noindex`，导致 URL 仍可能以无摘要形式保留在索引中。
  - `robots.txt` 是纯前缀匹配（`/cart` 会匹配 `/cartoon`），而 `isPrivatePath()` 是一级路径段精确匹配；`/cartoon`、`/order-history` 不应被判定为私人页面。

#### HTTP `X-Robots-Tag` 与 HTML Meta 的同步边界（明确说明）

- **中间件无法读取 `route.meta`**：`server/middleware/site.ts` 执行时 Vue Router 尚未解析页面，**不能**声称中间件能让测试页、私人页的 `meta.seo.noindex` 自动变成 HTTP `X-Robots-Tag`。
- **本阶段验收边界**：
  - 全站级 noindex（staging / 未知 Host）：**同时输出 HTTP `X-Robots-Tag` 和 HTML `<meta name="robots">`**，两者同源同值，无冲突。
  - 页面级 noindex（测试页 / 404 / 500 / 私人页）：**本阶段保证输出 HTML `<meta name="robots" content="noindex, nofollow">`**。其中 404/500 本身已返回正确的 HTTP 状态码 `404`/`500`。
  - **可选增强（非默认承诺）**：若要求测试页/私人页在 SSR 首屏也携带 HTTP `X-Robots-Tag`，可在页面 `setup` 中通过 `useRequestEvent()` 调用 H3 `setHeader(event, 'X-Robots-Tag', 'noindex, nofollow')`（Nuxt 默认非流式 SSR 在 `renderToString` 结束后才提交响应头，SSR 首屏可行）。该增强需在 M3.2 通过真实 HTTP 响应头测试验证后方可保留，否则仅保留 HTML meta 并在文档中注明。

### 3.6 Open Graph 与 Twitter Card

- **统一输出字段**：
  - `og:title`：严格等于最终完整 `<title>`（`resolvedTitle`）。
  - `og:description`：等于最终页面 Description。
  - `og:url`：等于当前 Canonical（仅正式可信页面输出；未知 Host / staging / 404 / 500 不输出）。
  - `og:type`：默认 `website`，文章/商品详情页可通过 `meta.seo.ogType` 声明为 `article` / `product`。
  - `og:site_name`：取自 `SITE_DEFINITIONS[siteCode].seo.ogSiteName`（主站 `Medwish`，MX `Medwish Mexico`）。
  - `og:locale`：主站与 MX 均为 **`en_US`**。
  - `twitter:card`：未配置真实分享图时使用 `summary`；配置了真实 `og:image` 时使用 `summary_large_image`。
  - `twitter:title`：严格等于最终完整 `<title>`（`resolvedTitle`）。
  - `twitter:description`：与 `og:description` 一致。
- **图片约束**：本阶段**不编造任何 `og:image` 地址**；仅当页面 `meta.seo.ogImage` 提供真实存在的图片 URL 时才输出 `og:image`。

### 3.7 `/robots.txt` 实现规则（仅全站级环境规则与接口限制）

新增 `server/routes/robots.txt.ts`（动态 Nitro 路由，复用中间件已写入的 `event.context.site` 与 `siteEnv`）：

1. **未知 Host 或 staging 环境**（`!event.context.site?.isTrustedHost || siteEnv === 'staging'`）：
   ```text
   User-agent: *
   Disallow: /
   ```
   - 不输出任何 `Sitemap:` 行。
2. **正式主站与正式 MX（子路径 / 独立域名）**：
   - 各正式入口输出完全相同的规则：
     ```text
     User-agent: *
     Allow: /
     Disallow: /api/
     Disallow: /dev-api/
     ```
   - **允许抓取 `/_nuxt/` 静态资源**：不包含 `Disallow: /_nuxt/`。因为 Googlebot 等现代搜索引擎需要抓取 `/_nuxt/` 下的 JS/CSS 完成 WRS 页面渲染，禁止抓取会导致页面渲染空白、内容无法索引与排名受损。
   - **保留接口路径限制**：`Disallow: /api/`、`Disallow: /dev-api/`。
   - **不屏蔽私人及交易页面**：不输出 `/cart`、`/login`、`/order` 及 `/mx/...` 规则，交由页面级 HTML `noindex` 处理，避免爬虫无法读取 `noindex` 及前缀误伤 `/cartoon`。
   - **不声明 `Sitemap:`**：`/sitemap.xml` 尚不存在，待业务页面和数据接口迁移后单独规划。

### 3.8 普通页面与 `error.vue` 的边界

| 页面类型 | 是否经过 `app.vue` | SEO 实现位置 | 输出内容 |
|---|---|---|---|
| 普通页面（`/`、`/mx/`、测试页、后续业务页） | 是 | `app.vue` → `useSiteSeo()` | Canonical（符合规则时）、Title、`og:title`、`twitter:title`、Description、Robots、其他 OG/Twitter |
| 404 页面（如 `/non-exist-page-test`） | **否**（`NuxtRoot` 直接渲染 `error.vue`） | `error.vue` 独立实现 | 最终 Title（`404 - Page Not Found | Medwish` / `| Medwish Mexico`）、Description、`noindex, nofollow`；**不输出 Canonical** |
| 500 页面（SSR 异常） | **否** | `error.vue` 独立实现 | 最终 Title（`500 - Server Error | Medwish` / `| Medwish Mexico`）、Description、`noindex, nofollow`；**不输出 Canonical**；不渲染堆栈 |

- `error.vue` 独立通过 `useSite()` 读取当前请求的 `requestContext`，按 `SITE_DEFINITIONS[siteCode].seo` + `resolvePageSeoTitle()` 计算带站点后缀的错误页标题，并同步设置 `og:title` / `twitter:title`。
- **敏感信息边界**：`error.vue` 禁止在模板或 Head 中输出 `error.stack`、`error.cause` 或服务器文件路径；测试需验证 SSR 500 响应 HTML 与 `__NUXT_DATA__` 中不含内部堆栈与 `D:/` 等服务器路径。

### 3.9 多站点 SEO 输出矩阵（目标态，基于真实路由）

假设正式 MX 独立域名为 `mx.medwish.com`（通过 `NUXT_MX_HOSTS` 注入）：

| 访问方式 | HTTP 状态 | 站点识别 (`siteCode`) | Canonical | `<html lang>` / `og:locale` | 最终 Title（`<title>` = `og:title` = `twitter:title`） | Robots Meta | `X-Robots-Tag` |
|---|---|---|---|---|---|---|---|
| `https://www.medwish.com/`（或 `/index`） | 200 | `main` | `https://www.medwish.com/` | `en` / `en_US` | `One-Stop Hospital Project Solutions Provider \| Buy Medical Equipment List Online & Buy Hospital Furniture Platform` | 无限制（M3.1）→ `noindex, nofollow`（M3.2 测试页标记后）* | 无 |
| `https://www.medwish.com/mx/`（或 `/mx/index`） | 200 | `mx` | `https://www.medwish.com/mx/` | `en` / `en_US` | `Medwish Mexico: One-Stop Hospital Project Solutions Provider \| Buy Medical Equipment & Hospital Furniture` | 无限制 | 无 |
| `https://mx.medwish.com/` | 200 | `mx` | `https://www.medwish.com/mx/` | `en` / `en_US` | MX 首页固定 Title（同上） | 无限制 | 无 |
| `https://www.medwish.com/ssr-test` | 200 | `main` | `https://www.medwish.com/ssr-test` | `en` / `en_US` | `SSR 测试页 \| Medwish` | 无限制（M3.1）→ `noindex, nofollow`（M3.2） | 无 |
| `https://www.medwish.com/site-only` | 200 | `main` | `https://www.medwish.com/site-only` | `en` / `en_US` | `仅 useSite 测试页 \| Medwish` | 无限制（M3.1）→ `noindex, nofollow`（M3.2） | 无 |
| `https://www.medwish.com/non-exist` | 404 | `main` | **不输出** | `en` / `en_US` | `404 - Page Not Found \| Medwish` | `noindex, nofollow` | 无 |
| `https://www.medwish.com/ssr-error-test?boom=1` | 500 | `main` | **不输出** | `en` / `en_US` | `500 - Server Error \| Medwish` | `noindex, nofollow` | 无 |
| `https://unknown.example.com/` | 200 | `main`（未信任） | **不输出** | `en` / `en_US` | 主站首页固定 Title | `noindex, nofollow` | `noindex, nofollow` |
| `https://www.medwish.com/` + 伪造 `X-Forwarded-Host: mx.medwish.com` | 200 | `main` | `https://www.medwish.com/` | `en` / `en_US` | 主站首页固定 Title | 无限制 | 无 |
| `https://staging.medwish.com/` | 200 | `main` | **不输出** | `en` / `en_US` | 页面 Title / 主站默认 | `noindex, nofollow` | `noindex, nofollow` |

> \* 主站首页 `/` 本身为正式公开首页，Robots 始终为无限制（正常收录），上表仅测试页 `/ssr-test`、`/site-only` 在 M3.2 标记 `noindex`。
> 注：当前项目中 `/cart`、`/mx/cart`、`/product-detail` 等路径尚不存在，请求会进入 404 流程；私人路径识别与商品详情 Canonical 规则通过纯函数单元测试覆盖，未来业务页面迁移后直接复用同一套 `useSiteSeo()` 机制。

---

## 四、C. 分阶段实施计划（M3.1 / M3.2 / M3.3）

### 阶段 M3.1：全局 SEO 派生、Title Template 纯函数、首页与 `/ssr-test` 标题迁移

- **修改目标**：
  1. 在 `SiteDefinition` 中增加只读静态 `seo` 配置（语言统一 `en` / `en_US`，文案按 §3.4 固定），**不修改 `RequestSiteContext` / `SiteConfig`**。
  2. 实现纯函数 `resolvePageSeoTitle()`（首页完整标题不套模板；主站内页追加 ` | Medwish`，MX 内页追加 ` | Medwish Mexico`）并编写单元测试。
  3. 新增 `useSiteSeo()`（通过 `SITE_DEFINITIONS[requestContext.siteCode].seo` 读取静态配置）并在 `app.vue` 挂载一次。
  4. 迁移 `pages/index.vue` 与 **`pages/ssr-test.vue`** 的标题到 `definePageMeta({ seo: ... })`，移除旧 `useHead({ title: ... })`。
  5. 新增 `tests/seo-head.test.mjs` 并**同步接入 `tests/run-all.mjs`**。
- **预计修改 / 新增文件**：
  - 修改：`types/index.ts`、`config/sites.ts`、`utils/site.ts`、`app.vue`、`pages/index.vue`、**`pages/ssr-test.vue`**、`tests/site-utils.test.mjs`、**`tests/run-all.mjs`**
  - 新增：`composables/useSiteSeo.ts`、`tests/seo-head.test.mjs`
- **具体实现内容**：
  - `SiteDefinition` 增加只读 `seo`（`homeTitle`、`defaultTitle`、`defaultDescription`、`titleSuffix: 'Medwish' | 'Medwish Mexico'`、`ogSiteName`、`ogLocale: 'en_US'`、`htmlLang: 'en'`）。
  - `RouteMeta` 增加 `seo?: PageSeoMeta`（`title?`、`description?`、`noindex?`、`ogType?`、`ogImage?`）。
  - `utils/site.ts` 实现并导出纯函数 `resolvePageSeoTitle()`。
  - `useSiteSeo()` 读取 `SITE_DEFINITIONS[requestContext.value?.siteCode ?? 'main'].seo`，将同一个 `resolvedTitle` 传给 `useSeoMeta` 的 `title` / `ogTitle` / `twitterTitle`，并用 `useHead` 输出 `htmlAttrs.lang='en'`、条件 Canonical、`titleTemplate: false`。
  - `pages/index.vue`：`definePageMeta({ alias: ['/index'] })`（首页标题由 `useSiteSeo()` 使用 `homeTitle` 输出，移除硬编码 `useHead`）。
  - **`pages/ssr-test.vue`**：改为 `definePageMeta({ seo: { title: 'SSR 测试页' } })`，**移除原 `definePageMeta({ title: ... })` 与 `useHead({ title: 'SSR 测试页 - Medwish' })`**（本阶段不加 `noindex`）。
  - **`tests/run-all.mjs`**：在显式测试文件列表中加入 `'tests/seo-head.test.mjs'`。
- **自动化测试内容**：
  - `tests/site-utils.test.mjs`：`resolvePageSeoTitle()` 覆盖主站/MX 首页不追加后缀、主站内页追加 ` | Medwish`、MX 内页追加 ` | Medwish Mexico`、缺省标题回退。
  - `tests/seo-head.test.mjs`：请求真实存在的 `/`、`/index`、`/mx/`、MX 独立域名 `/`、`/ssr-test`（均显式断言 HTTP 200），检查原始 SSR HTML 的 Canonical、`<html lang>`、`og:locale`、`<title>` / `og:title` / `twitter:title` 一致性；检查未知 Host、伪造 `X-Forwarded-Host`、staging（显式断言状态码）。
- **验收标准**：
  - 执行 `pnpm test:site` 能运行包含 `seo-head.test.mjs` 在内的全部测试并通过。
  - 真实存在的正式页面输出唯一且正确的 Canonical 与固定 Title/Description；`/ssr-test` 的 `<title>`、`og:title`、`twitter:title` 均为 `SSR 测试页 | Medwish`；`html lang="en"`、`og:locale="en_US"`；未知 Host 与 staging 无 Canonical 且有 `noindex, nofollow`。
- **可能的风险**：
  - 旧页面 `useHead` 未清理干净导致标题被覆盖：迁移时同时移除 `pages/index.vue` 与 `pages/ssr-test.vue` 中的旧 `useHead({ title })`。

### 阶段 M3.2：页面级 Robots、`isPrivatePath` 单元测试、`error.vue` 独立 SEO 与 `/robots.txt`

- **修改目标**：
  1. 在 `pages/ssr-test.vue` 已有 SEO 配置基础上**仅补充 `noindex: true`**；为 `pages/site-only.vue` 配置 `noindex: true` 与标题。
  2. 在 `composables/useSiteSeo.ts` 中接入页面级 `isPrivatePath()` 判断；为 `isPrivatePath()` 增加独立单元测试（**不伪造 `/cart` 业务页面**）。
  3. `error.vue` 独立输出 404/500 的最终 Title（三处一致）、Description、`noindex, nofollow`，不输出 Canonical、不泄露堆栈。
  4. 实现 `/robots.txt`：正式环境仅限制 `/api/`、`/dev-api/`，允许 `/_nuxt/` 与私人页面抓取，不声明 `Sitemap:`；staging 与未知 Host `Disallow: /`。
  5. 新增可控 SSR 500 测试路由 `/ssr-error-test`（明确纯测试用途，加入 MX 克隆排除列表），扩展 `tests/seo-head.test.mjs` 覆盖全部新增 HTTP 用例。
- **预计修改 / 新增文件**：
  - 修改：`pages/ssr-test.vue`（仅追加 `noindex: true`）、`pages/site-only.vue`、`error.vue`、`utils/site.ts`（导出只读 `isPrivatePath`）、`composables/useSiteSeo.ts`、`config/mx-routes.ts`（仅将测试路由加入现有排除列表）、`tests/site-utils.test.mjs`、`tests/seo-head.test.mjs`
  - 新增：`server/routes/robots.txt.ts`、`pages/ssr-error-test.vue`
  - 本阶段不新增测试文件名，`tests/run-all.mjs` 无需变更（M3.1 已接入 `seo-head.test.mjs`）。
- **具体实现内容**：
  - `pages/ssr-test.vue`：更新为 `definePageMeta({ seo: { title: 'SSR 测试页', noindex: true } })`。
  - `pages/site-only.vue`：`definePageMeta({ seo: { title: '仅 useSite 测试页', noindex: true } })`，移除旧 `useHead({ title })`。
  - `pages/ssr-error-test.vue`：`definePageMeta({ seo: { title: 'SSR 错误测试页', noindex: true } })`；默认返回 200，仅在 SSR 且 `query.boom === '1'` 时抛出测试异常（内部堆栈置于非序列化字段，验证不泄露）。
  - `error.vue`：独立调用 `useSite()` + `SITE_DEFINITIONS[siteCode].seo` + `resolvePageSeoTitle()` + `useSeoMeta` 输出 404/500 SEO。
  - `server/routes/robots.txt.ts`：在正式可信环境下统一输出 `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /dev-api/`。
  - （可选验证）评估页面级 `noindex` 通过 `useRequestEvent()` + `setHeader` 输出 SSR `X-Robots-Tag` 的实际效果。
- **自动化测试内容**：
  - `tests/site-utils.test.mjs`：
    - `isPrivatePath('/cart')`、`('/cart/confirm')`、`('/login')`、`('/order')` 为 `true`；
    - `isPrivatePath('/cartoon')`、`('/order-history')`、`('/')` 为 `false`；
    - `stripBasePath('/mx/cart', '/mx')` → `'/cart'` 后 `isPrivatePath` 为 `true`；
    - `buildCanonicalUrl()` / `pickCanonicalSearch()` 覆盖 `/product-detail?id=8&utm_source=x` → `https://www.medwish.com/product-detail?id=8`、`/mx/product-detail?id=8`、私人路径 Query 剥离。
  - `tests/seo-head.test.mjs`（已接入 `run-all.mjs`）：
    - `/ssr-test`、`/site-only`、`/ssr-error-test` 默认请求均**显式断言 HTTP 200** 且含 HTML `noindex, nofollow`；
    - `/non-exist-page-test` **断言 HTTP 404**，原始 HTML 含唯一 Title/Description、`noindex, nofollow` 且无 Canonical；
    - `/ssr-error-test?boom=1` **断言 HTTP 500**，原始 HTML 含唯一 Title/Description、`noindex, nofollow`、无 Canonical，且不包含异常堆栈与服务器路径；
    - `/robots.txt` **断言 HTTP 200**：prod 主站/MX 返回允许公开抓取且仅限制 `/api/`、`/dev-api/` 的规则（无私人页 `Disallow`、无 `/_nuxt/`、无 `Sitemap:`），staging/未知 Host 返回 `Disallow: /`。
- **验收标准**：
  - 执行 `pnpm test:site` 覆盖 M3.1 + M3.2 全部单元与 HTTP 测试并通过。
  - 真实测试页输出 `noindex, nofollow`；`isPrivatePath()` 段边界匹配准确；404/500 返回正确 HTTP 状态码且不含敏感信息；`robots.txt` 与 HTML `noindex` 策略无冲突。
- **可能的风险**：
  - `/robots.txt` 带扩展名，需确认 Nitro 动态路由优先于 Nuxt 404 fallback 且不被 `isPageRequestPath` 误判影响响应头。

### 阶段 M3.3：SPA 切换一致性、动态页面覆盖范式与全量回归

- **修改目标**：
  1. 验证并确保 SPA 路由切换、浏览器前进/后退、导航取消时 Head 标签准确更新且唯一。
  2. 验证动态页面异步覆盖 SEO 的范式（不迁移真实业务页面）。
  3. 新增 `tests/seo-spa.test.mjs` 并**同步接入 `tests/run-all.mjs`**。
  4. 执行全量自动化回归、生产构建产物自包含检查与 Linux 运行验证。
  - **注**：本阶段**不包含** `//mx/`（F3）路由修复，F3 留待后续路由与部署整理阶段。
- **预计修改 / 新增文件**：
  - 原则上不修改业务代码；如浏览器实测发现 `afterEach` 与 Unhead 更新存在时序问题，仅在 `composables/useSiteSeo.ts` 内做最小调整。
  - 新增：`tests/seo-spa.test.mjs`
  - 修改：**`tests/run-all.mjs`**（加入 `'tests/seo-spa.test.mjs'`）、`README.md`、`TEST-REPORT.md`
- **自动化测试内容**：
  - `tests/seo-spa.test.mjs`（Headless Chrome CDP）：
    - 在真实存在的页面间切换（主站 `/` → `/mx/` → `/ssr-test` → `/`），断言 `document.head` 中 Canonical、`<title>`、`og:title`、`twitter:title`、Description 数量与内容；
    - 注册 `beforeEach` 取消导航，`history.back()` / `forward()`，断言取消导航时 URL 与 `<head>` 不变，前进后退正确恢复；
    - 40 路混合并发请求真实路由，校验 SEO 隔离。
  - `pnpm typecheck`、`pnpm build`、`pnpm test:site`（原 49 项 + M3.1/M3.2/M3.3 新增测试），WSL Linux Node 20 仅复制 `.output` 启动验证。
- **验收标准**：
  - 执行 `pnpm test:site` 覆盖包含 `seo-spa.test.mjs` 在内的全部测试并通过；原有 49 项测试全部通过；无 Vue Router 新增告警、无水合告警；`.output` 无外部依赖与绝对路径残留。
- **可能的风险**：
  - SPA 离开设置了独立 `useSeoMeta` 的页面后残留旧 OG 标签：通过全局默认值与 Unhead 去重机制实测确保正确回退。

---

## 五、D. 预计文件修改清单

| 操作 | 文件路径 | 修改原因 | 所属阶段 |
|---|---|---|---|
| 修改 | `types/index.ts` | 新增 `PageSeoMeta`、`SiteSeoConfig`，扩展 `RouteMeta['seo']` 与 `SiteDefinition['seo']`（含固定 `titleSuffix`、`htmlLang: 'en'`、`ogLocale: 'en_US'`）；不改动 `RequestSiteContext` / `SiteConfig` | M3.1 |
| 修改 | `config/sites.ts` | 在 `SITE_DEFINITIONS` 中写入主站/MX 固定首页 Title、共用英文 Description、`titleSuffix`（`Medwish` / `Medwish Mexico`）与 `en` / `en_US` 声明 | M3.1 |
| 修改 | `utils/site.ts` | M3.1：新增纯函数 `resolvePageSeoTitle()`；M3.2：导出只读 `isPrivatePath`（一级段精确匹配） | M3.1/M3.2 |
| 新增 | `composables/useSiteSeo.ts` | 全局唯一普通页面 SEO 派生：通过 `SITE_DEFINITIONS[siteCode].seo` 读取静态配置，`resolvedTitle` 同时赋给 `<title>`、`og:title`、`twitter:title` | M3.1/M3.2 |
| 修改 | `app.vue` | 在 `useSite()` 后调用一次 `useSiteSeo()`（仅作用于普通页面） | M3.1 |
| 修改 | `pages/index.vue` | 移除硬编码 `useHead({ title: 'Medwish 主站 - Nuxt SSR' })`，首页标题交由 `useSiteSeo()` 输出 | M3.1 |
| 修改 | `pages/ssr-test.vue` | **M3.1**：标题迁移为 `definePageMeta({ seo: { title: 'SSR 测试页' } })`，移除旧 `useHead`；**M3.2**：追加 `noindex: true` | M3.1/M3.2 |
| 修改 | `tests/site-utils.test.mjs` | M3.1：`resolvePageSeoTitle()` 单元测试；M3.2：`isPrivatePath()`（含 `/cartoon`、`/order-history` 反向用例与 `/mx` 剥离）与 `buildCanonicalUrl()` / `pickCanonicalSearch()` 单元测试 | M3.1/M3.2 |
| 新增 | `tests/seo-head.test.mjs` | M3.1 创建（首页/内页标题、Canonical、语言、伪造头、全站级 Robots）；M3.2 扩展（测试页 `noindex`、真实 404/500、`robots.txt`） | M3.1/M3.2 |
| 修改 | `tests/run-all.mjs` | **M3.1**：将 `tests/seo-head.test.mjs` 加入显式列表；**M3.3**：将 `tests/seo-spa.test.mjs` 加入显式列表 | M3.1/M3.3 |
| 修改 | `pages/site-only.vue` | 声明 `definePageMeta({ seo: { title: '仅 useSite 测试页', noindex: true } })`，移除旧 `useHead` | M3.2 |
| 新增 | `pages/ssr-error-test.vue` | 可控 SSR 500 纯测试页（`?boom=1` 触发，声明 `noindex`，不对应任何业务路由） | M3.2 |
| 修改 | `config/mx-routes.ts` | 仅将 `/ssr-error-test` 加入现有测试路由排除列表（不改克隆架构） | M3.2 |
| 修改 | `error.vue` | 独立输出 404/500 的最终 Title（三处一致）、Description、`noindex, nofollow`，不输出 Canonical、不泄露堆栈 | M3.2 |
| 新增 | `server/routes/robots.txt.ts` | 动态输出 `/robots.txt`：正式环境仅限制 `/api/`、`/dev-api/`，允许 `/_nuxt/` 与私人页面抓取，staging/未知 Host `Disallow: /`，无 `Sitemap:` | M3.2 |
| 新增 | `tests/seo-spa.test.mjs` | Headless Chrome 在真实页面（`/`、`/mx/`、`/ssr-test`）间验证 SPA 切换、前进后退、取消导航与 40 路并发 SEO 隔离 | M3.3 |
| 修改 | `README.md` / `TEST-REPORT.md` | 记录页面 `meta.seo` 使用规范、Title 规则、Robots 双层边界与 M3 验证结果 | M3.3 |

**明确不修改 / 不新增**：
- 不修改 `RequestSiteContext` / `SiteConfig` 结构来复制静态 SEO 配置。
- 不新增 `/cart`、`/cartoon`、`/order-history`、`/product-detail` 等页面或仿真业务路由。
- `composables/useSitePath.ts` 与路由克隆核心逻辑（F3 `//mx/` 移出 M3）。
- `plugins/site.client.ts` 站点识别逻辑（默认不动）。
- `plugins/api.ts`、`stores/`、登录/Token/购物车逻辑、原 `shop` 项目、任何依赖与 Nuxt 版本。

---

## 六、E. 测试方案设计（真实路由 HTTP 测试 + 纯函数单元测试）

**分层原则**：
- **纯函数单元测试**（`tests/site-utils.test.mjs`，esbuild 编译 TS 后直接断言）：覆盖 `isPrivatePath()`、`stripBasePath()`、`buildCanonicalUrl()`、`pickCanonicalSearch()`、`resolvePageSeoTitle()`，不依赖不存在的页面路由。
- **生产产物 HTTP / 浏览器测试**（`tests/seo-head.test.mjs`、`tests/seo-spa.test.mjs`）：只请求当前真实存在的页面（`/`、`/index`、`/mx/`、`/ssr-test`、`/site-only`、可控测试页 `/ssr-error-test`）及明确验证 404/500 的路径；所有正常页面断言 **HTTP 200**，404 断言 **HTTP 404**，500 断言 **HTTP 500**，杜绝将 `error.vue` 的输出误判为业务页面行为。
- **分阶段接入**：`seo-head.test.mjs` 于 M3.1 接入 `tests/run-all.mjs`；`seo-spa.test.mjs` 于 M3.3 接入 `tests/run-all.mjs`。

| # | 测试项 | 类型 | 测试方法 / 路径 | 关键断言 | 所属阶段 |
|---|---|---|---|---|---|
| 1 | **Title Template 与首页关闭模板** | 单元测试 | 调用 `resolvePageSeoTitle()` | 主站 `/` 与 MX `/mx/`（`/`）返回完整固定 Title（不追加后缀）；主站内页 `SSR 测试页` → `SSR 测试页 \| Medwish`；MX 内页 `Test` → `Test \| Medwish Mexico`；空标题回退站点默认 | M3.1 |
| 2 | **SSR 首页 Canonical 与语言声明** | 生产 HTTP | 请求 `/`、`/index`、`/mx/`、MX 独立域名 `/` | **断言 HTTP 200**；恰好 1 个 Canonical（MX 两种入口均为 `https://www.medwish.com/mx/`）；`<html lang="en">`、`og:locale` 均为 `en_US`，无 `es-MX` / `es_MX` | M3.1 |
| 3 | **首页与内页三处标题一致** | 生产 HTTP | 请求主站 `/`、MX `/mx/`、主站内页 `/ssr-test` | **断言 HTTP 200**；每页恰好 1 个 `<title>`、`og:title`、`twitter:title`，且三者文本逐字相同（首页无多余后缀，`/ssr-test` 为 `SSR 测试页 \| Medwish`）；Description 唯一且为真实英文文案 | M3.1 |
| 4 | **伪造 `X-Forwarded-Host` 安全** | 生产 HTTP | `Host: www.medwish.com` + `X-Forwarded-Host: mx.medwish.test` 请求 `/` | **断言 HTTP 200**；仍识别为主站，Canonical 为 `https://www.medwish.com/`，Title 为主站首页 Title | M3.1 |
| 5 | **全站级 Robots（响应头 + Meta）** | 生产 HTTP | 请求 staging Host `/`、未知 Host `/` | **断言 HTTP 200**；HTTP `X-Robots-Tag: noindex, nofollow` 与 HTML `noindex, nofollow` 同时存在；**不输出 Canonical** | M3.1 |
| 6 | **私人路径段匹配** | 单元测试 | 调用 `isPrivatePath()` | `/cart`、`/cart/confirm`、`/login`、`/order` 返回 `true`；`/cartoon`、`/order-history`、`/` 返回 `false` | M3.2 |
| 7 | **MX 私人路径剥离识别** | 单元测试 | `stripBasePath('/mx/cart', '/mx')` 后调用 `isPrivatePath()` | 逻辑路径为 `/cart`，返回 `true` | M3.2 |
| 8 | **Canonical 与 Query 白名单** | 单元测试 | 调用 `buildCanonicalUrl()` / `pickCanonicalSearch()` | `/product-detail?id=8&utm_source=x` → `https://www.medwish.com/product-detail?id=8`；MX 前缀 `/mx` → `https://www.medwish.com/mx/product-detail?id=8`；`/cart` 等私人路径剥离全部 Query | M3.2 |
| 9 | **页面级 `noindex` 集成验证** | 生产 HTTP | 请求真实存在的测试页 `/ssr-test`、`/site-only` | **断言 HTTP 200**；HTML 含 `<meta name="robots" content="noindex, nofollow">`（由 `meta.seo.noindex` 产生，非 404 错误页产生） | M3.2 |
| 10 | **真实 404 错误页** | 生产 HTTP | 请求不存在的 `/non-exist-page-test` | **断言 HTTP 404**；原始 HTML 含唯一 Title（含站点后缀）、Description、`noindex, nofollow`，且无 Canonical | M3.2 |
| 11 | **可控真实 500 错误页** | 生产 HTTP | 请求 `/ssr-error-test`（默认）与 `/ssr-error-test?boom=1` | 默认 **断言 HTTP 200**；`?boom=1` **断言 HTTP 500**；500 原始 HTML 含唯一 Title（三处一致）、Description、`noindex, nofollow`，无 Canonical；HTML 与 `__NUXT_DATA__` 不含内部堆栈、`D:/` 服务器路径或敏感标记 | M3.2 |
| 12 | **`/robots.txt` 规则** | 生产 HTTP | 请求 prod 主站、prod MX、MX 独立域名、staging、未知 Host 的 `/robots.txt` | **断言 HTTP 200** `text/plain`；staging/未知 Host 为 `Disallow: /`；prod 主站/MX 仅含 `Allow: /`、`Disallow: /api/`、`Disallow: /dev-api/`；不含私人页 `Disallow`、`Disallow: /_nuxt/`、`Sitemap:` | M3.2 |
| 13 | **SPA 切换、取消导航与前进后退** | 浏览器（CDP） | Headless Chrome 在真实页面 `/` → `/mx/` → `/ssr-test` → `/` 间切换，注册 `beforeEach` 取消导航，`history.back()`/`forward()` | 每次切换后 Canonical/Title/`og:title`/`twitter:title`/Description 唯一且正确；取消导航时 URL 与 `<head>` 不变；无 Vue Router 新增告警与水合告警 | M3.3 |
| 14 | **并发 SEO 隔离与产物自包含回归** | 生产 HTTP + Linux | 40 路混合并发请求真实路由 + `postbuild` + WSL Linux Node 20 仅 `.output` 启动 | 每份 HTML 的 Canonical/Title/Robots/OG 与请求完全匹配；`.output` 无外部依赖与构建机绝对路径残留 | M3.3 |

---

## 七、风险和边界（非本次 M3 范围）

1. **不实现 Sitemap**：`/sitemap.xml` 尚不存在，本阶段 `/robots.txt` 不输出 `Sitemap:` 指令，待业务页面与数据接口迁移后再规划。
2. **不实现西班牙语 SSR / `hreflang` / JSON-LD**：不改变现有 Google Translate 客户端翻译方案，不声明 `es-MX` / `es_MX` 或不存在的语言版本；商品/组织 JSON-LD 留待后续详情页改造。
3. **不修复 F3（`//mx/` 路由告警）**：留待后续路由与部署整理阶段，本阶段不触碰路由克隆与路径拼接逻辑。
4. **不合并旧 `site` state（F5）、不全局清理历史 `any`（F4）**：仅保证新增 SEO 代码严格类型化且不依赖旧 `site` state。
5. **不迁移或伪造业务页面、不改业务逻辑**：不新增 `/cart`、`/product-detail` 等页面；`/ssr-error-test` 仅为验证生产 500 行为的纯测试路由，与未来业务路由无冲突；不修改登录、Token、购物车；不升级 Nuxt / Nitro / Vue；不修改原 `shop` 项目。
6. **不编造文案或图片**：默认 SEO 文案严格按 §3.4 固定方案取自原 `shop` 项目真实英文内容，不编造西语 SEO 文案或 `og:image` 地址。
