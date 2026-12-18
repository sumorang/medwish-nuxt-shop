# M3：SEO 基础能力完善——实施方案（修订版 2）

> 版本：REVISED-2（2026-12-15）
> 审查基线：GitHub 远端 `sumorang/medwish-nuxt-shop` 的 `develop` 分支 HEAD：**`ff983864fe7f777bc33d31e64b49ddf767f95bb5`**（已与本地 `hub-develop` 核对一致）
> 文档性质：在 `M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md` 基础上修正测试路径与真实路由不匹配问题，并固定 Title Template 与分享标题规则。**不包含任何代码、配置、测试或依赖修改，不创建开发 Commit。**

---

## 本轮修订说明

### 1. 修正测试路径与实际路由不匹配的问题

经核对当前基线 `ff983864fe7f777bc33d31e64b49ddf767f95bb5` 的 `pages/` 目录，真实存在的页面仅有：

| 路由 | 页面文件 | HTTP 状态（可信正式 Host） | 是否克隆 MX 路由 |
|---|---|---|---|
| `/`、`/index`（alias） | `pages/index.vue` | 200 | 是（`/mx/`、`/mx/index`） |
| `/ssr-test` | `pages/ssr-test.vue` | 200 | 否（测试页） |
| `/site-only` | `pages/site-only.vue` | 200 | 否（测试页） |
| `/ssr-error-test`（本轮计划新增，纯测试用途） | `pages/ssr-error-test.vue`（新增） | 默认 200；`?boom=1` 时 SSR 500 | 否（测试页，加入排除列表） |

`pages/cart.vue`、`pages/cart/index.vue`、`pages/product-detail.vue` 在当前基线中**不存在**。据此调整：

1. **私人路径匹配改为独立单元测试**：
   - 在 `tests/site-utils.test.mjs` 中直接对 `isPrivatePath()` 做单元测试，覆盖 `/cart`、`/cart/confirm`、`/login`、`/order` 命中；`/cartoon`、`/order-history` 不命中；`/mx/cart` 剥离 `/mx` 前缀后命中。
   - **不再**通过请求不存在的 `/cart`、`/mx/cart`、`/cartoon`、`/order-history` 来验证私人路径识别，避免把 `error.vue` 的 404 `noindex` 误判为私人路径逻辑生效。
2. **页面级 `noindex` 集成测试使用真实 200 测试页**：
   - 使用当前真实存在且返回 HTTP 200 的 `/ssr-test`、`/site-only`（以及计划新增的可控 500 测试页 `/ssr-error-test`，默认请求返回 200）验证 `meta.seo.noindex` 输出 HTML `<meta name="robots" content="noindex, nofollow">`。
   - **不新增伪造的 `/cart` 等业务测试路由**，不提前迁移或伪造业务页面。
3. **Canonical 测试路径与规则分层验证**：
   - HTTP/SSR 测试只请求真实存在且返回 200 的路由（`/`、`/index`、`/mx/`、`/ssr-test`、`/site-only`，以及 MX 独立域名下的 `/`）。
   - `product-detail?id=8` 等不存在于当前项目的业务路径，**不用于生产 HTTP 测试**；`buildCanonicalUrl()` 与 `pickCanonicalSearch()` 对商品详情、Query 白名单、`utm_*` 剔除的规则由 `tests/site-utils.test.mjs` 独立单元测试验证。
   - 所有正常页面 SEO HTTP 测试均**显式断言 HTTP 状态码为 200**；404 测试显式断言状态码为 404；500 测试显式断言状态码为 500。

### 2. 明确 Title Template 与分享标题规则

- **源码依据**：Unhead `InferSeoMetaPlugin` 对 `og:title` 的推断在 `titleTemplate` 为函数时行为依赖内部 `_titleTemplate` 状态，而 `twitter:title` 不会自动追加模板后缀。为避免推断差异，采用**纯函数预先计算最终完整标题 `resolvedTitle`** 的方案，从源头保证三处标题逐字一致。
- **固定规则**：
  1. **首页**（主站 `/`、MX `/mx/` 与 MX 独立域名 `/`）：使用完整固定 Title，**不追加品牌后缀**。
  2. **普通内页**：使用 Title Template，最终 `<title>` 为 `<页面标题> | <站点品牌后缀>`。
  3. **品牌后缀固定**：主站内页统一追加 **` | Medwish`**；MX 内页统一追加 **` | Medwish Mexico`**。
  4. **三处标题完全一致**：`<title>`、`og:title`、`twitter:title` 统一输出同一个 `resolvedTitle`（即都已包含最终品牌后缀或首页完整标题），不出现 `<title>` 有后缀而分享标题无后缀的情况。
  5. **首页关闭模板方式**：在 `useSiteSeo()` 内识别首页路由（主站 `/`、`/index`；MX `/mx/`、`/mx/index` 或 MX 独立域名根路径），直接使用 `useSeoMeta({ title: fullHomeTitle, ogTitle: fullHomeTitle, twitterTitle: fullHomeTitle })`，并显式设置 `useHead({ titleTemplate: false })`（或不依赖全局函数模板，全部在 `useSiteSeo()` 内完成字符串拼接），杜绝首页重复追加 `| Medwish` / `| Medwish Mexico`。
  6. **测试断言**：单元测试覆盖 `resolvePageSeoTitle()` 在首页/内页、主站/MX 下的拼接结果；HTTP 测试断言主站首页（`/`）、MX 首页（`/mx/`）、主站真实内页（`/ssr-test`）的 `<title>`、`og:title`、`twitter:title` 完全一致；MX 内页拼接规则通过单元测试验证。

### 3. 保持不变的原则

正式环境 `robots.txt` 不屏蔽私人页面、仅限制 `/api/` 与 `/dev-api/`、允许抓取 `/_nuxt/`、staging 和未知 Host `Disallow: /`；多站点统一 Canonical 规则；原项目固定英文文案与 `en` / `en_US` 声明；Google Translate 方案不变；F3/F4/F5 不纳入本阶段；不迁移业务页面；不修改原 `shop` 项目；不升级 Nuxt、不新增依赖。

---

## 目录

- [一、审查基线与已核实的关键事实](#一审查基线与已核实的关键事实)
- [二、A. 当前代码审查报告](#二a-当前代码审查报告)
- [三、B. 技术方案](#三b-技术方案)
  - [3.1 总体架构与 API 分工](#31-总体架构与-api-分工)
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
| `config/sites.ts` | L15–L66 | `SITE_DEFINITIONS`（main / mx） | `canonicalOrigin: 'https://www.medwish.com'`，`canonicalBasePath: '' | '/mx'`，`translate.originalLanguage: 'en'` |
| `server/middleware/site.ts` | L60–L87 | 每请求计算站点上下文，输出 `X-Robots-Tag` | 仅覆盖全站级 noindex（staging / 未知 Host），无法读取页面 `route.meta` |
| `types/index.ts` | L40–L78 | `RequestSiteContext`、`SiteConfig` | 已含 `canonicalUrl`、`robotsDirective?: 'noindex, nofollow'` |
| `composables/useSite.ts` | L37–L64 | 初始化 `site`、`request-site-context`、`site-env`、`mx-allowed-hosts` | 提供响应式 `requestContext`，作为全局 SEO 唯一事实源 |
| `app.vue` | L1–L14 | 根组件，`useSite()` + `<NuxtLayout><NuxtPage/></NuxtLayout>` | 普通页面全局 SEO 挂载点；**错误页不经过 `app.vue`** |
| `nuxt.config.ts` | L93–L102 | `app.head`：`htmlAttrs.lang='en'`、`charset`、`viewport` | 无全局 title/description/canonical/robots/OG |
| `pages/index.vue` | L7–L10 | `definePageMeta({ alias: ['/index'] })`，`useHead({ title: 'Medwish 主站 - Nuxt SSR' })` | 硬编码主站标题，MX 页面错误沿用 |
| `pages/ssr-test.vue` | L105–L113 | `definePageMeta({ title: 'SSR 测试页' })`，`useHead({ title: ... })` | 真实存在的 200 内页/测试页，可用于验证内页 Title 与 `noindex` |
| `pages/site-only.vue` | L22 | `useHead({ title: '仅 useSite 测试页' })` | 真实存在的 200 测试页，未设置 `noindex` |
| `error.vue` | L23–L39 | 404/500 错误页，`useHead({ title: ... })` | 独立渲染（不经过 `app.vue`），无 description、无 `noindex` |
| `config/mx-routes.ts` | L64、L86–L114 | 克隆 MX 路由并写入 `meta.site = 'mx'`；排除 `/ssr-test`、`/site-only` | 本阶段不修改克隆架构；新增测试路由需同步加入排除列表 |
| `tests/site-utils.test.mjs` | 全文 | 使用 esbuild 编译纯 TS 模块后进行 `node:test` 单元测试 | 可直接扩展 `isPrivatePath`、`buildCanonicalUrl`、`pickCanonicalSearch`、`resolvePageSeoTitle` 单元测试 |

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

- **直接复用**：`utils/site.ts` 的 `buildCanonicalUrl()` / `pickCanonicalSearch()` / `isPrivatePath()` / `PRIVATE_FIRST_SEGMENTS`、`config/sites.ts` 的 `canonicalOrigin` / `canonicalBasePath`、`server/middleware/site.ts` 的全站级 `robotsDirective` 计算与 `X-Robots-Tag` 输出、`useSite().requestContext`、现有 esbuild 单元测试基建。
- **需要调整**：`utils/site.ts` 导出只读 `isPrivatePath()`（不改变匹配逻辑）；`pages/index.vue` 移除硬编码主站标题；`pages/ssr-test.vue`、`pages/site-only.vue` 声明页面级 `noindex` 与 Title；`error.vue` 独立补齐错误页 SEO；`config/mx-routes.ts` 的测试页排除列表加入新增的可控 500 测试路由。
- **需要新增**：`composables/useSiteSeo.ts`、`server/routes/robots.txt.ts`、`pages/ssr-error-test.vue`（仅测试用途）及对应生产产物测试。
- **明确不动**：路由克隆架构、`plugins/site.client.ts` 站点识别逻辑、`//mx/` 路由问题（F3）、旧 `site` state 合并（F5）；不新增 `/cart`、`/product-detail` 等业务或仿真业务路由。

---

## 三、B. 技术方案

### 3.1 总体架构与 API 分工

保留 **“服务端上下文唯一事实源 + 页面路由 `meta` 声明 + 单一 Composable 集中派生输出 + `error.vue` 独立兜底”** 的架构，仅使用 Nuxt 3.21.11 内置 Unhead（`useHead` + `useSeoMeta`），**不增加第三方 SEO 依赖**。

1. **`server/middleware/site.ts`（全站级请求层）**：
   - 仅处理请求阶段可判定的规则：Host 识别、路径解析、`canonicalUrl` 计算、staging / 未知 Host 的 `robotsDirective = 'noindex, nofollow'` 与 `X-Robots-Tag` 响应头。不读取 `route.meta`。
2. **`RouteMeta.seo`（页面声明层）**：
   - 页面通过 `definePageMeta({ seo: { title, description, noindex?, ogType? } })` 声明自身 SEO 数据（`title` 为不含品牌后缀的原始页面标题）；动态页面可通过响应式数据覆盖。
3. **`composables/useSiteSeo.ts`（普通页面唯一全局派生层）**：
   - 仅在 `app.vue` 调用一次，依赖 `useSite().requestContext` 与当前 `useRoute().meta.seo`。
   - 调用纯函数 `resolvePageSeoTitle()` 计算最终完整标题 `resolvedTitle`，再统一传给 `useSeoMeta` 的 `title`、`ogTitle`、`twitterTitle`。
   - **`useHead`**：管理 `htmlAttrs.lang = 'en'`、唯一 `<link rel="canonical">`（仅在满足正式可信条件时输出）。
   - **`useSeoMeta`**：管理 `title`、`ogTitle`、`twitterTitle`、`description`、`robots`、`ogDescription`、`ogUrl`、`ogType`、`ogSiteName`、`ogLocale`、`twitterCard`、`twitterDescription`。
4. **`error.vue`（错误页独立实现）**：
   - 因 Nuxt `NuxtRoot` 在错误状态下不渲染 `app.vue`，`error.vue` 自行调用 `useHead` / `useSeoMeta` 输出 404/500 的最终 `title`（复用同一 `resolvePageSeoTitle()` 规则）、`og:title`、`twitter:title`、`description`、`robots: 'noindex, nofollow'`，且不输出 Canonical。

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

- 新增纯函数 `resolvePageSeoTitle(input)`（放置于 `utils/site.ts` 或独立纯 TS 模块，供 `useSiteSeo()`、`error.vue` 与单元测试共同调用）：
  ```ts
  // 输入：siteCode、logicalPath、rawTitle（页面 meta.seo.title）
  // 输出：最终完整标题 resolvedTitle
  ```
- `useSiteSeo()` 与 `error.vue` 均将**同一个 `resolvedTitle`** 传入：
  - `useSeoMeta({ title: resolvedTitle, ogTitle: resolvedTitle, twitterTitle: resolvedTitle })`
  - 同时通过 `useHead({ titleTemplate: false })` 显式关闭任何全局函数模板，确保 Unhead 不再二次加工标题，`InferSeoMetaPlugin` 也不会产生不一致的推断值。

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
  - `og:site_name`：主站 `Medwish`，MX `Medwish Mexico`。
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

- `error.vue` 独立通过 `useSite()` 读取当前请求的 `requestContext`，复用 `resolvePageSeoTitle()` 计算带站点后缀的错误页标题，并同步设置 `og:title` / `twitter:title`。
- **敏感信息边界**：`error.vue` 禁止在模板或 Head 中输出 `error.stack`、`error.cause` 或服务器文件路径；测试需验证 SSR 500 响应 HTML 与 `__NUXT_DATA__` 中不含内部堆栈与 `D:/` 等服务器路径。

### 3.9 多站点 SEO 输出矩阵（目标态，基于真实路由）

假设正式 MX 独立域名为 `mx.medwish.com`（通过 `NUXT_MX_HOSTS` 注入）：

| 访问方式 | HTTP 状态 | 站点识别 (`siteCode`) | Canonical | `<html lang>` / `og:locale` | 最终 Title（`<title>` = `og:title` = `twitter:title`） | Robots Meta | `X-Robots-Tag` |
|---|---|---|---|---|---|---|---|
| `https://www.medwish.com/`（或 `/index`） | 200 | `main` | `https://www.medwish.com/` | `en` / `en_US` | `One-Stop Hospital Project Solutions Provider \| Buy Medical Equipment List Online & Buy Hospital Furniture Platform` | 无限制 | 无 |
| `https://www.medwish.com/mx/`（或 `/mx/index`） | 200 | `mx` | `https://www.medwish.com/mx/` | `en` / `en_US` | `Medwish Mexico: One-Stop Hospital Project Solutions Provider \| Buy Medical Equipment & Hospital Furniture` | 无限制 | 无 |
| `https://mx.medwish.com/` | 200 | `mx` | `https://www.medwish.com/mx/` | `en` / `en_US` | MX 首页固定 Title（同上） | 无限制 | 无 |
| `https://www.medwish.com/ssr-test` | 200 | `main` | `https://www.medwish.com/ssr-test` | `en` / `en_US` | `SSR 测试页 \| Medwish` | `noindex, nofollow` | 无 |
| `https://www.medwish.com/site-only` | 200 | `main` | `https://www.medwish.com/site-only` | `en` / `en_US` | `仅 useSite 测试页 \| Medwish` | `noindex, nofollow` | 无 |
| `https://www.medwish.com/non-exist` | 404 | `main` | **不输出** | `en` / `en_US` | `404 - Page Not Found \| Medwish` | `noindex, nofollow` | 无 |
| `https://www.medwish.com/ssr-error-test?boom=1` | 500 | `main` | **不输出** | `en` / `en_US` | `500 - Server Error \| Medwish` | `noindex, nofollow` | 无 |
| `https://unknown.example.com/` | 200 | `main`（未信任） | **不输出** | `en` / `en_US` | 主站首页固定 Title | `noindex, nofollow` | `noindex, nofollow` |
| `https://www.medwish.com/` + 伪造 `X-Forwarded-Host: mx.medwish.com` | 200 | `main` | `https://www.medwish.com/` | `en` / `en_US` | 主站首页固定 Title | 无限制 | 无 |
| `https://staging.medwish.com/` | 200 | `main` | **不输出** | `en` / `en_US` | 页面 Title / 主站默认 | `noindex, nofollow` | `noindex, nofollow` |

> 注：当前项目中 `/cart`、`/mx/cart`、`/product-detail` 等路径尚不存在，请求会进入 404 流程；私人路径识别与商品详情 Canonical 规则通过纯函数单元测试覆盖，未来业务页面迁移后直接复用同一套 `useSiteSeo()` 机制。

---

## 四、C. 分阶段实施计划（M3.1 / M3.2 / M3.3）

### 阶段 M3.1：全局 SEO 派生、Title Template 纯函数、语言统一与多站点 Canonical 落地

- **修改目标**：
  1. 建立 `SiteSeoConfig` / `PageSeoMeta` 类型与站点默认 SEO 配置（语言统一 `en` / `en_US`，文案按 §3.4 固定）。
  2. 实现纯函数 `resolvePageSeoTitle()`（首页完整标题不套模板；主站内页追加 ` | Medwish`，MX 内页追加 ` | Medwish Mexico`）并编写单元测试。
  3. 新增 `useSiteSeo()` 并在 `app.vue` 挂载一次，普通页面 SSR 直出 Canonical、Title、`og:title`、`twitter:title`、Description、OG、Twitter。
  4. 修正 `pages/index.vue` 硬编码主站标题。
- **预计修改文件**：
  - 修改：`types/index.ts`、`config/sites.ts`、`utils/site.ts`、`app.vue`、`pages/index.vue`、`tests/site-utils.test.mjs`
  - 新增：`composables/useSiteSeo.ts`
- **具体实现内容**：
  - `SiteDefinition` 增加只读 `seo`（`homeTitle`、`defaultTitle`、`defaultDescription`、`titleSuffix: 'Medwish' | 'Medwish Mexico'`、`ogSiteName`、`ogLocale: 'en_US'`、`htmlLang: 'en'`）。
  - `RouteMeta` 增加 `seo?: PageSeoMeta`（`title?`、`description?`、`noindex?`、`ogType?`、`ogImage?`）。
  - `utils/site.ts` 实现并导出纯函数 `resolvePageSeoTitle()`，供 `useSiteSeo()`、`error.vue` 与单元测试复用。
  - `useSiteSeo()` 将同一个 `resolvedTitle` 传给 `useSeoMeta` 的 `title` / `ogTitle` / `twitterTitle`，并用 `useHead` 输出 `htmlAttrs.lang='en'`、条件 Canonical、`titleTemplate: false`。
- **自动化测试内容**：
  - `tests/site-utils.test.mjs`：`resolvePageSeoTitle()` 覆盖主站/MX 首页不追加后缀、主站内页追加 ` | Medwish`、MX 内页追加 ` | Medwish Mexico`、缺省标题回退。
  - 新增 `tests/seo-head.test.mjs`：请求真实存在的 `/`、`/index`、`/mx/`、MX 独立域名 `/`、`/ssr-test`（均显式断言 HTTP 200），检查原始 SSR HTML 的 Canonical、`<html lang>`、`og:locale`、`<title>` / `og:title` / `twitter:title` 一致性；检查未知 Host、伪造 `X-Forwarded-Host`、staging（显式断言状态码）。
- **验收标准**：
  - 真实存在的正式页面输出唯一且正确的 Canonical 与固定 Title/Description；`<title>`、`og:title`、`twitter:title` 逐字一致；`html lang="en"`、`og:locale="en_US"`；未知 Host 与 staging 无 Canonical 且有 `noindex, nofollow`。
- **可能的风险**：
  - 若额外依赖 Unhead 全局函数模板，`og:title` / `twitter:title` 可能漏掉后缀；通过 `resolvePageSeoTitle()` 预拼接 + `titleTemplate: false` 规避。

### 阶段 M3.2：页面级 Robots、`isPrivatePath` 单元测试、`error.vue` 独立 SEO 与 `/robots.txt`

- **修改目标**：
  1. 真实测试页（`/ssr-test`、`/site-only`）通过 `meta.seo.noindex` 输出 HTML `noindex, nofollow`。
  2. 对 `isPrivatePath()` 增加独立单元测试（覆盖 `/cart`、`/cart/confirm`、`/login`、`/order`、`/cartoon`、`/order-history` 及 `/mx` 前缀剥离），**不伪造 `/cart` 业务页面**。
  3. `error.vue` 独立输出 404/500 的最终 Title（含三处标题一致）、Description、`noindex, nofollow`，不输出 Canonical、不泄露堆栈。
  4. 实现 `/robots.txt`：正式环境仅限制 `/api/`、`/dev-api/`，允许 `/_nuxt/` 与私人页面抓取，不声明 `Sitemap:`；staging 与未知 Host `Disallow: /`。
  5. 新增可控 SSR 500 测试路由 `/ssr-error-test`（明确纯测试用途，加入 MX 克隆排除列表，不与未来业务路由冲突）。
- **预计修改文件**：
  - 修改：`pages/ssr-test.vue`、`pages/site-only.vue`、`error.vue`、`utils/site.ts`（导出只读 `isPrivatePath`）、`composables/useSiteSeo.ts`、`config/mx-routes.ts`（仅将测试路由加入现有排除列表）、`tests/site-utils.test.mjs`
  - 新增：`server/routes/robots.txt.ts`、`pages/ssr-error-test.vue`
- **具体实现内容**：
  - `ssr-test.vue`、`site-only.vue`、`ssr-error-test.vue` 声明 `seo: { noindex: true }`；`ssr-error-test.vue` 默认返回 200，仅在 SSR 且 `query.boom === '1'` 时抛出测试异常（内部堆栈置于非序列化字段，验证不泄露）。
  - `error.vue` 独立调用 `useSite()` + `resolvePageSeoTitle()` + `useSeoMeta` 输出 404/500 SEO。
  - `server/routes/robots.txt.ts` 在正式可信环境下统一输出 `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /dev-api/`。
  - （可选验证）评估页面级 `noindex` 通过 `useRequestEvent()` + `setHeader` 输出 SSR `X-Robots-Tag` 的实际效果。
- **自动化测试内容**：
  - `tests/site-utils.test.mjs`：
    - `isPrivatePath('/cart')`、`('/cart/confirm')`、`('/login')`、`('/order')` 为 `true`；
    - `isPrivatePath('/cartoon')`、`('/order-history')`、`('/')` 为 `false`；
    - `stripBasePath('/mx/cart', '/mx')` → `'/cart'` 后 `isPrivatePath` 为 `true`；
    - `buildCanonicalUrl()` / `pickCanonicalSearch()` 覆盖 `/product-detail?id=8&utm_source=x` → `https://www.medwish.com/product-detail?id=8`、`/mx/product-detail?id=8`、私人路径 Query 剥离。
  - 扩展 `tests/seo-head.test.mjs`：
    - `/ssr-test`、`/site-only`（HTTP 200）含 HTML `noindex, nofollow`；`/ssr-error-test` 默认请求返回 HTTP 200；
    - `/non-exist-page-test` 返回 HTTP 404，原始 HTML 含唯一 Title/Description、`noindex, nofollow` 且无 Canonical；
    - `/ssr-error-test?boom=1` 返回 HTTP 500，原始 HTML 含唯一 Title/Description、`noindex, nofollow`、无 Canonical，且不包含异常堆栈与服务器路径；
    - `/robots.txt` 在 prod 主站/MX 返回允许公开抓取且仅限制 `/api/`、`/dev-api/` 的规则（无私人页 `Disallow`、无 `/_nuxt/`、无 `Sitemap:`），在 staging/未知 Host 返回 `Disallow: /`。
- **验收标准**：
  - 真实测试页输出 `noindex, nofollow`；`isPrivatePath()` 段边界匹配准确；404/500 返回正确 HTTP 状态码且不含敏感信息；`robots.txt` 与 HTML `noindex` 策略无冲突。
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
  - Headless Chrome：在真实存在的页面间切换（主站 `/` → `/mx/` → `/ssr-test` → `/`），取消导航、`history.back()`/`forward()`，断言 `document.head` 中 Canonical、`<title>`、`og:title`、`twitter:title`、Description 数量与内容。
  - 40 路混合并发请求真实路由 SEO 隔离。
  - `pnpm typecheck`、`pnpm build`、`pnpm test:site`（原 49 项 + 新增 SEO 单元与集成测试），WSL Linux Node 20 仅复制 `.output` 启动验证。
- **验收标准**：
  - 原有 49 项测试全部通过，新增 SEO 测试全部通过；无 Vue Router 新增告警、无水合告警；`.output` 无外部依赖与绝对路径残留。
- **可能的风险**：
  - SPA 离开设置了独立 `useSeoMeta` 的页面后残留旧 OG 标签：通过全局默认值与 Unhead 去重机制实测确保正确回退。

---

## 五、D. 预计文件修改清单

| 操作 | 文件路径 | 修改原因 | 所属阶段 |
|---|---|---|---|
| 修改 | `types/index.ts` | 新增 `PageSeoMeta`、`SiteSeoConfig`，扩展 `RouteMeta['seo']` 与 `SiteDefinition['seo']`（含固定 `titleSuffix`、`htmlLang: 'en'`、`ogLocale: 'en_US'`） | M3.1 |
| 修改 | `config/sites.ts` | 写入主站/MX 固定首页 Title、共用英文 Description、`titleSuffix`（`Medwish` / `Medwish Mexico`）与 `en` / `en_US` 声明 | M3.1 |
| 修改 | `utils/site.ts` | 导出只读 `isPrivatePath`（一级段精确匹配）与纯函数 `resolvePageSeoTitle()`（首页完整标题 / 内页站点后缀） | M3.1/M3.2 |
| 新增 | `composables/useSiteSeo.ts` | 全局唯一普通页面 SEO 派生：`resolvedTitle` 同时赋给 `<title>`、`og:title`、`twitter:title`，输出条件 Canonical、Robots、OG | M3.1/M3.2 |
| 修改 | `app.vue` | 在 `useSite()` 后调用一次 `useSiteSeo()`（仅作用于普通页面） | M3.1 |
| 修改 | `pages/index.vue` | 移除硬编码 `useHead({ title: 'Medwish 主站 - Nuxt SSR' })`，改为 `definePageMeta({ seo: ... })` | M3.1 |
| 修改 | `tests/site-utils.test.mjs` | 新增 `resolvePageSeoTitle()`、`isPrivatePath()`（含 `/cartoon`、`/order-history` 反向用例与 `/mx` 剥离）、`buildCanonicalUrl()` / `pickCanonicalSearch()`（含 `product-detail` Query 白名单）单元测试 | M3.1/M3.2 |
| 新增 | `tests/seo-head.test.mjs` | 针对生产产物真实路由（200 页面显式断言 200，404/500 显式断言状态码）验证原始 HTML `<head>`、HTTP 响应头、未知 Host/staging、真实 404/500、`robots.txt` | M3.1/M3.2 |
| 修改 | `pages/ssr-test.vue` | 声明 `meta.seo.noindex = true`，作为真实存在的 200 内页验证 Title Template 与 `noindex` | M3.2 |
| 修改 | `pages/site-only.vue` | 声明 `meta.seo.noindex = true` | M3.2 |
| 新增 | `pages/ssr-error-test.vue` | 可控 SSR 500 纯测试页（`?boom=1` 触发，声明 `noindex`，不对应任何业务路由） | M3.2 |
| 修改 | `config/mx-routes.ts` | 仅将 `/ssr-error-test` 加入现有测试路由排除列表（不改克隆架构） | M3.2 |
| 修改 | `error.vue` | 独立输出 404/500 的最终 Title（三处一致）、Description、`noindex, nofollow`，不输出 Canonical、不泄露堆栈 | M3.2 |
| 新增 | `server/routes/robots.txt.ts` | 动态输出 `/robots.txt`：正式环境仅限制 `/api/`、`/dev-api/`，允许 `/_nuxt/` 与私人页面抓取，staging/未知 Host `Disallow: /`，无 `Sitemap:` | M3.2 |
| 新增 | `tests/seo-spa.test.mjs` | Headless Chrome 在真实页面（`/`、`/mx/`、`/ssr-test`）间验证 SPA 切换、前进后退、取消导航与 40 路并发 SEO 隔离 | M3.3 |
| 修改 | `tests/run-all.mjs` | 接入 `seo-head.test.mjs` 与 `seo-spa.test.mjs` | M3.1–M3.3 |
| 修改 | `README.md` / `TEST-REPORT.md` | 记录页面 `meta.seo` 使用规范、Title 规则、Robots 双层边界与 M3 验证结果 | M3.3 |

**明确不修改 / 不新增**：
- 不新增 `/cart`、`/cartoon`、`/order-history`、`/product-detail` 等页面或仿真业务路由。
- `composables/useSitePath.ts` 与路由克隆核心逻辑（F3 `//mx/` 移出 M3）。
- `plugins/site.client.ts` 站点识别逻辑（默认不动）。
- `plugins/api.ts`、`stores/`、登录/Token/购物车逻辑、原 `shop` 项目、任何依赖与 Nuxt 版本。

---

## 六、E. 测试方案设计（真实路由 HTTP 测试 + 纯函数单元测试）

**分层原则**：
- **纯函数单元测试**（`tests/site-utils.test.mjs`，esbuild 编译 TS 后直接断言）：覆盖 `isPrivatePath()`、`stripBasePath()`、`buildCanonicalUrl()`、`pickCanonicalSearch()`、`resolvePageSeoTitle()`，不依赖不存在的页面路由。
- **生产产物 HTTP / 浏览器测试**（`tests/seo-head.test.mjs`、`tests/seo-spa.test.mjs`）：只请求当前真实存在的页面（`/`、`/index`、`/mx/`、`/ssr-test`、`/site-only`、可控测试页 `/ssr-error-test`）及明确验证 404/500 的路径；所有正常页面断言 **HTTP 200**，404 断言 **HTTP 404**，500 断言 **HTTP 500**，杜绝将 `error.vue` 的输出误判为业务页面行为。

| # | 测试项 | 类型 | 测试方法 / 路径 | 关键断言 |
|---|---|---|---|---|
| 1 | **私人路径段匹配** | 单元测试 | 调用 `isPrivatePath()` | `/cart`、`/cart/confirm`、`/login`、`/order` 返回 `true`；`/cartoon`、`/order-history`、`/` 返回 `false` |
| 2 | **MX 私人路径剥离识别** | 单元测试 | `stripBasePath('/mx/cart', '/mx')` 后调用 `isPrivatePath()` | 逻辑路径为 `/cart`，返回 `true` |
| 3 | **Canonical 与 Query 白名单** | 单元测试 | 调用 `buildCanonicalUrl()` / `pickCanonicalSearch()` | `/product-detail?id=8&utm_source=x` → `https://www.medwish.com/product-detail?id=8`；MX 前缀 `/mx` → `https://www.medwish.com/mx/product-detail?id=8`；`/cart` 等私人路径剥离全部 Query |
| 4 | **Title Template 与首页关闭模板** | 单元测试 | 调用 `resolvePageSeoTitle()` | 主站 `/` 与 MX `/mx/`（`/`）返回完整固定 Title（不追加后缀）；主站内页 `SSR 测试页` → `SSR 测试页 \| Medwish`；MX 内页 `Test` → `Test \| Medwish Mexico`；空标题回退站点默认 |
| 5 | **SSR 首页 Canonical 与语言声明** | 生产 HTTP | 请求 `/`、`/index`、`/mx/`、MX 独立域名 `/` | **断言 HTTP 200**；恰好 1 个 Canonical（MX 两种入口均为 `https://www.medwish.com/mx/`）；`<html lang="en">`、`og:locale` 均为 `en_US`，无 `es-MX` / `es_MX` |
| 6 | **首页与内页三处标题一致** | 生产 HTTP | 请求主站 `/`、MX `/mx/`、主站内页 `/ssr-test` | **断言 HTTP 200**；每页恰好 1 个 `<title>`、`og:title`、`twitter:title`，且三者文本逐字相同（首页无多余后缀，内页含对应站点后缀）；Description 唯一且为真实英文文案 |
| 7 | **伪造 `X-Forwarded-Host` 安全** | 生产 HTTP | `Host: www.medwish.com` + `X-Forwarded-Host: mx.medwish.test` 请求 `/` | **断言 HTTP 200**；仍识别为主站，Canonical 为 `https://www.medwish.com/`，Title 为主站首页 Title |
| 8 | **全站级 Robots（响应头 + Meta）** | 生产 HTTP | 请求 staging Host `/`、未知 Host `/` | **断言 HTTP 200**；HTTP `X-Robots-Tag: noindex, nofollow` 与 HTML `noindex, nofollow` 同时存在；**不输出 Canonical** |
| 9 | **页面级 `noindex` 集成验证** | 生产 HTTP | 请求真实存在的测试页 `/ssr-test`、`/site-only` | **断言 HTTP 200**；HTML 含 `<meta name="robots" content="noindex, nofollow">`（由 `meta.seo.noindex` 产生，非 404 错误页产生） |
| 10 | **真实 404 错误页** | 生产 HTTP | 请求不存在的 `/non-exist-page-test` | **断言 HTTP 404**；原始 HTML 含唯一 Title（含站点后缀）、Description、`noindex, nofollow`，且无 Canonical |
| 11 | **可控真实 500 错误页** | 生产 HTTP | 请求 `/ssr-error-test`（默认）与 `/ssr-error-test?boom=1` | 默认 **断言 HTTP 200**；`?boom=1` **断言 HTTP 500**；500 原始 HTML 含唯一 Title（三处一致）、Description、`noindex, nofollow`，无 Canonical；HTML 与 `__NUXT_DATA__` 不含内部堆栈、`D:/` 服务器路径或敏感标记 |
| 12 | **`/robots.txt` 规则** | 生产 HTTP | 请求 prod 主站、prod MX、MX 独立域名、staging、未知 Host 的 `/robots.txt` | **断言 HTTP 200** `text/plain`；staging/未知 Host 为 `Disallow: /`；prod 主站/MX 仅含 `Allow: /`、`Disallow: /api/`、`Disallow: /dev-api/`；不含私人页 `Disallow`、`Disallow: /_nuxt/`、`Sitemap:` |
| 13 | **SPA 切换、取消导航与前进后退** | 浏览器（CDP） | Headless Chrome 在真实页面 `/` → `/mx/` → `/ssr-test` → `/` 间切换，注册 `beforeEach` 取消导航，`history.back()`/`forward()` | 每次切换后 Canonical/Title/`og:title`/`twitter:title`/Description 唯一且正确；取消导航时 URL 与 `<head>` 不变；无 Vue Router 新增告警与水合告警 |
| 14 | **并发 SEO 隔离与产物自包含回归** | 生产 HTTP + Linux | 40 路混合并发请求真实路由 + `postbuild` + WSL Linux Node 20 仅 `.output` 启动 | 每份 HTML 的 Canonical/Title/Robots/OG 与请求完全匹配；`.output` 无外部依赖与构建机绝对路径残留 |

---

## 七、风险和边界（非本次 M3 范围）

1. **不实现 Sitemap**：`/sitemap.xml` 尚不存在，本阶段 `/robots.txt` 不输出 `Sitemap:` 指令，待业务页面与数据接口迁移后再规划。
2. **不实现西班牙语 SSR / `hreflang` / JSON-LD**：不改变现有 Google Translate 客户端翻译方案，不声明 `es-MX` / `es_MX` 或不存在的语言版本；商品/组织 JSON-LD 留待后续详情页改造。
3. **不修复 F3（`//mx/` 路由告警）**：留待后续路由与部署整理阶段，本阶段不触碰路由克隆与路径拼接逻辑。
4. **不合并旧 `site` state（F5）、不全局清理历史 `any`（F4）**：仅保证新增 SEO 代码严格类型化且不依赖旧 `site` state。
5. **不迁移或伪造业务页面、不改业务逻辑**：不新增 `/cart`、`/product-detail` 等页面；`/ssr-error-test` 仅为验证生产 500 行为的纯测试路由，与未来业务路由无冲突；不修改登录、Token、购物车；不升级 Nuxt / Nitro / Vue；不修改原 `shop` 项目。
6. **不编造文案或图片**：默认 SEO 文案严格按 §3.4 固定方案取自原 `shop` 项目真实英文内容，不编造西语 SEO 文案或 `og:image` 地址。
