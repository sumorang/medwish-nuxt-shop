# M3：SEO 基础能力完善——现状审查与实施方案

> 审查日期：2026-12-15
> 审查依据：GitHub 远端 `sumorang/medwish-nuxt-shop` 的 `develop` 分支实际 HEAD，已与本地 `hub-develop` 核对一致：
> **`ff983864fe7f777bc33d31e64b49ddf767f95bb5`**（`fix(build): M2.5.3 内联 Vite SSR 与 Nitro 全部运行时依赖...`）
> 性质说明：本文档仅为只读代码审查与实施方案设计，**未修改任何代码、配置、测试或依赖文件，未创建开发 Commit**。

---

## 目录

- [一、审查基线与验证方式](#一审查基线与验证方式)
- [二、A. 当前代码审查报告](#二a-当前代码审查报告)
  - [2.1 相关文件及代码位置](#21-相关文件及代码位置)
  - [2.2 当前已经具备的能力](#22-当前已经具备的能力)
  - [2.3 尚未实现的能力与已有问题](#23-尚未实现的能力与已有问题)
  - [2.4 当前生产产物 `<head>` 实测矩阵](#24-当前生产产物-head-实测矩阵)
  - [2.5 旧代码复用与调整边界](#25-旧代码复用与调整边界)
- [三、B. 技术方案](#三b-技术方案)
  - [3.1 总体架构与 API 分工](#31-总体架构与-api-分工)
  - [3.2 Canonical URL 方案](#32-canonical-url-方案)
  - [3.3 Title / Description / Robots / Open Graph 方案](#33-title--description--robots--open-graph-方案)
  - [3.4 多站点 SEO 输出矩阵（目标态）](#34-多站点-seo-输出矩阵目标态)
  - [3.5 SSR 与客户端一致性、去重与并发隔离](#35-ssr-与客户端一致性去重与并发隔离)
  - [3.6 已知遗留问题（F2/F3/F4/F5）在本阶段的最小处理边界](#36-已知遗留问题f2f3f4f5在本阶段的最小处理边界)
- [四、C. 分阶段实施计划](#四c-分阶段实施计划)
- [五、D. 文件修改清单（预计）](#五d-文件修改清单预计)
- [六、E. 测试方案设计](#六e-测试方案设计)
- [七、风险和边界（非本次 M3 范围）](#七风险和边界非本次-m3-范围)

---

## 一、审查基线与验证方式

1. **远端核对**：`git ls-remote github develop` 返回 `ff983864fe7f777bc33d31e64b49ddf767f95bb5`，本地 `hub-develop` 同为该提交，工作区无未提交代码改动。
2. **源码审查**：逐行检查 `server/middleware/site.ts`、`utils/site.ts`、`composables/useSite*.ts`、`plugins/site.client.ts`、`app.vue`、`error.vue`、`config/sites.ts`、`config/mx-routes.ts`、`types/index.ts`、全部 `pages/*.vue` 与 `components/SiteInfoCard.vue`。
3. **产物实测**：直接启动当前 `.output/server/index.mjs`，通过原始 HTTP 响应检查 SSR `<head>` 标签与 `X-Robots-Tag` 响应头，而非仅查看浏览器 DOM。
4. **原项目对照**：只读查看 `d:\git\1medwish\shop`（未做任何修改）的路由 `meta.title`、`useMeta` 与 `.env.site.mx` 配置。

---

## 二、A. 当前代码审查报告

### 2.1 相关文件及代码位置

| 文件 | 行号/位置 | 当前职责 | 与 SEO 的关系 |
|---|---|---|---|
| `utils/site.ts` | L241–L298 | `PUBLIC_CONTENT_QUERY_KEYS`、`pickCanonicalSearch()`、`buildCanonicalUrl()` | **已实现 Canonical 计算核心**，支持路由级 Query 白名单、私人路径剥离、追踪参数过滤 |
| `utils/site.ts` | L301–L451 | `resolveSiteContext()`、`resolveClientSiteContext()` | 计算每请求 `RequestSiteContext.canonicalUrl`、`robotsDirective`、`matchedBy`、`isTrustedHost` |
| `config/sites.ts` | L15–L66 | `SITE_DEFINITIONS`（main / mx） | 唯一静态数据源：MX 的 `canonicalOrigin = https://www.medwish.com`、`canonicalBasePath = '/mx'` |
| `server/middleware/site.ts` | L60–L87 | 每请求计算上下文，写入 `event.context.site` / `siteEnv` / `mxAllowedHosts`；输出 `X-Robots-Tag` | **只写了响应头，未把 `canonicalUrl` 输出到 `<head>`** |
| `types/index.ts` | L40–L78 | `RequestSiteContext`、`SiteConfig` | 已包含 `canonicalUrl` 与 `robotsDirective?: 'noindex, nofollow'` |
| `composables/useSite.ts` | L37–L64 | 全局初始化 4 个 `useState` | 已提供响应式 `requestContext`，可直接派生 SEO |
| `composables/useSitePath.ts` | L25–L65 | 生成站内路径（SSR 读上下文，CSR 读 `route.path`） | 注释声明“CSR 不依赖 requestContext”，但实际实现仍优先读 `requestContext.value.requestBasePath`（存在不一致隐患） |
| `app.vue` | L1–L14 | 根组件，`useSite()` + `<NuxtLayout><NuxtPage/></NuxtLayout>` | **全局 Canonical 输出的最佳挂载点** |
| `nuxt.config.ts` | L93–L102 | `app.head`：`htmlAttrs.lang='en'`、`charset`、`viewport` | 无全局 title/description/canonical/robots/OG 配置 |
| `pages/index.vue` | L7–L10 | `definePageMeta({ alias: ['/index'] })`，`useHead({ title: 'Medwish 主站 - Nuxt SSR' })` | 唯一设置 title 的页面；**主站与 MX 共用同一硬编码标题** |
| `pages/ssr-test.vue` | L105–L113 | `definePageMeta({ title: 'SSR 测试页' })`，`useHead({ title: 'SSR 测试页 - Medwish' })` | 测试页未设置 `noindex` |
| `pages/site-only.vue` | L22 | `useHead({ title: '仅 useSite 测试页' })` | 测试页未设置 `noindex` |
| `error.vue` | L23–L39 | 404/500 错误页，`useHead({ title: computed(...) })` | 无 `noindex`；无 SSR 错误状态码写入 Head 的逻辑 |
| `plugins/site.client.ts` | L33–L56 | `router.afterEach`（`!failure`）+ `page:finish` 同步站点上下文 | 负责 SPA 切换站点上下文；若 Canonical 放在 `app.vue` 派生，需注意与 `page:finish` 的时序 |
| `config/mx-routes.ts` | L86–L114 | `cloneMxRoutes` 克隆 MX 路由并写入 `meta.site = 'mx'` | MX 路由 `meta` 中无独立 SEO 字段 |
| `components/SiteInfoCard.vue` | L60–L117 | 测试信息卡片 | 无 SEO 标签输出 |

### 2.2 当前已经具备的能力

1. **可信的 Canonical 计算函数（F2 的半成品）**：
   - `buildCanonicalUrl()` 已经实现：
     - 只使用 `config.public.siteOrigin`（服务端私有配置，不读取请求 Host）作为 `origin`；
     - 主站使用 `canonicalBasePath = ''`，MX 统一使用 `canonicalBasePath = '/mx'`；
     - 逻辑路径规范化（合并重复斜杠、剥离 `/index`、内页去尾斜杠、根路径保留尾斜杠）；
     - 按页面类型白名单保留 Query（如 `/product-detail?id=...` 保留 `id`，`/cart` 等私人页不保留 Query，`utm_*`/`gclid`/`fbclid` 一律剔除）。
2. **服务端请求级 SEO 上下文**：
   - `resolveSiteContext()` 已为每个请求独立计算 `canonicalUrl` 与 `robotsDirective`（`'noindex, nofollow'`），无模块级可变请求状态，混合并发不串站。
   - 服务端 `site.ts` 中间件已对页面请求输出 HTTP 头 `X-Robots-Tag: noindex, nofollow`（staging 环境或未信任 Host 时），且排除了 `/_nuxt`、`/api`、图片等静态资源。
3. **Nuxt/Unhead 基础能力已内置**：
   - Nuxt 3.21.11 自带 `@unhead/vue` / `#unhead/composables`，可直接使用 `useHead` / `useSeoMeta`，**无需新增任何依赖**，不会破坏 M2.5.3 的 `.output` 自包含产物。
4. **SSR 渲染链路与客户端同步链路**：
   - 中间件在 Nuxt 渲染前已将 `event.context.site` 写入 `useState('request-site-context')`，SSR 首屏 `app.vue` 可直接读取到完整上下文。

### 2.3 尚未实现的能力与已有问题

#### 1. Canonical URL（F2）
- **未输出到 `<head>`**：实测当前生产产物所有页面（`/`、`/mx/`、MX 独立域名、未知 Host）均无 `<link rel="canonical">` 标签，仅在 `__NUXT_DATA__` 里存在字符串。
- **SPA 路由切换未同步 Head**：由于 `<head>` 未绑定 `requestContext.canonicalUrl`，即使客户端上下文在 `afterEach` 更新了，Canonical 也不会输出或更新。
- **未知 Host 的 Canonical 决策缺失**：当前 `resolveSiteContext()` 对未知 Host 走 `fallback`（返回主站 `siteCode='main'`），其 `canonicalUrl` 仍指向 `https://www.medwish.com/...`。虽然该 Host 会被打上 `noindex, nofollow`，但若未来调整 robots 或爬虫忽略 `X-Robots-Tag`，未知 Host 会把自身内容规范到主站 URL；需要在方案中明确未知 Host 是否输出 Canonical（建议：未信任 Host 不输出指向正式站的 canonical，或仅输出 `noindex` 且不提供 canonical，避免为仿冒域名背书）。

#### 2. Title 和 Description
- **Title 硬编码且站点不隔离**：
  - `pages/index.vue` 写死 `useHead({ title: 'Medwish 主站 - Nuxt SSR' })`。访问 `https://www.medwish.com/mx/` 或 MX 独立域名 `/` 时，浏览器与 SSR `<title>` 均显示“Medwish 主站 - Nuxt SSR”。
  - 原 `shop` 项目首页通过接口/配置动态返回 `pageTittle` / `metaDescription`，当前 Nuxt 页面尚未建立按站点 + 路由声明 SEO 的机制。
- **无统一 description**：全站没有任何 `<meta name="description">` 输出。
- **无统一默认值与模板**：没有 `titleTemplate`（如 `%s | Medwish`），没有站点级默认 description。
- **重复风险**：若直接在 `app.vue` 写全局 `title`/`description`、又在页面写 `useHead`，或在 `SiteInfoCard` 与页面同时写，会产生覆盖顺序不可控或重复标签。

#### 3. Robots
- **仅有 HTTP 响应头，缺少 HTML `<meta name="robots">`**：
  - 测试页 `/ssr-test`、`/site-only` 在 prod 主站上返回 `200`，当前没有任何 `noindex` 标记，存在被搜索引擎收录测试内容的风险。
  - 404 页面（`/non-exist-page-test`）依赖 HTTP 状态码 `404`，Google 等正规爬虫通常不收录 404，但部分爬虫仍会抓取错误页链接；错误页应显式输出 `<meta name="robots" content="noindex, nofollow">`（500 页面同理）。
  - 未知 Host 与 staging 当前只输出 `X-Robots-Tag: noindex, nofollow`，建议在 HTML `<meta name="robots">` 同步输出，形成双保险（两者同值不冲突）。
- **不存在 `/robots.txt` 与 `/sitemap.xml`**：
  - 实测 `GET /robots.txt` 返回 **404**，`GET /sitemap.xml` 返回 **404**。`robots.txt` 是爬虫抓取入口，缺失会导致爬虫无法发现规则（虽然不会影响已有页面抓取，但属于基础能力缺口）。

#### 4. Open Graph / Twitter Card
- 当前完全缺失 `og:title`、`og:description`、`og:url`、`og:type`、`og:image`、`og:site_name`、`og:locale` 及 `twitter:card` 等标签。
- 分享主站 `/` 与 `/mx/` 或 MX 独立域名时，社交平台抓取不到结构化摘要，且无法区分站点。

#### 5. 多站点 HTML 属性
- `nuxt.config.ts` 将 `htmlAttrs.lang` 写死为 `'en'`。虽然主站与 MX 原始内容均为英文（`en`，西语由 Google Translate 客户端翻译），但 MX 站点在 SEO 上若需声明 `es-MX` 或保持 `en`，应由 `SiteDefinition.translate.originalLanguage` 统一驱动，而不是全局硬编码。

#### 6. 已知遗留问题（F3/F4/F5）对 SEO 的影响
- **F3（`//mx/` Vue Router 告警）**：
  - 当客户端传入 `//mx/`（例如手工拼接 `basePath + '/'` 产生 `//mx/`，或浏览器地址栏直接输入 `https://host//mx/`）时，Vue Router `parseURL` 保留 `//mx/`，匹配不到 `/mx/` 路由，输出 `[Vue Router warn]: No match for {"fullPath":"//mx/..."}`，并落入 404。
  - 服务端 `resolveSiteContext()` 对 `//mx/` 会折叠为 `/mx` 并输出主站 404，而客户端路由状态与 Canonical 计算可能出现偏差。
- **F4（`any` 与 Router 类型断言）**：
  - `plugins/site.client.ts` L20：`nuxtApp.$router as unknown as Router`。
  - `utils/site.ts` L255/L363：`Array.from({ length: entries.length }, (_, i) => [entries[i]!, entries[i + 1]!])` 无 `any`，但 `plugins/site.client.ts`、`composables/useSitePath.ts` L35 存在 `as 'mx'` 强转；`types/api.ts` 仍有 `ApiResponse<any>`、`params?: Record<string, any>` 等历史声明。
  - 实施 SEO 时新增的类型（如 `RouteMeta.seo`、`SiteSeoConfig`）必须严格类型化，禁止新增 `any`。
- **F5（`site` 与 `request-site-context` 兼容性重复）**：
  - 当前同时维护 `useState('site')`（旧 `SiteConfig`）与 `useState('request-site-context')`（新 `RequestSiteContext`）。SEO 模块若同时读两者，可能在 SPA 切换的不同 tick 读到不一致的数据。新 SEO 代码应只读 `requestContext`，不新增对旧 `site` state 的依赖。

### 2.4 当前生产产物 `<head>` 实测矩阵

基于 `ff98386` 的 `.output` 实测结果（`NUXT_PUBLIC_SITE_ENV=prod`）：

| 请求路径 / Host | HTTP 状态 | `X-Robots-Tag` | SSR `<title>` | Canonical | Description | Robots Meta | OG |
|---|---|---|---|---|---|---|---|
| `/` (`www.medwish.com`) | 200 | 无 | `Medwish 主站 - Nuxt SSR` | **无** | **无** | **无** | **无** |
| `/mx/` (`www.medwish.com`) | 200 | 无 | `Medwish 主站 - Nuxt SSR`（错误沿用主站） | **无** | **无** | **无** | **无** |
| `/` (`mx.medwish.test`) | 200 | 无 | `Medwish 主站 - Nuxt SSR`（错误沿用主站） | **无** | **无** | **无** | **无** |
| `/` (`unknown.example.com`) | 200 | `noindex, nofollow` | `Medwish 主站 - Nuxt SSR` | **无** | **无** | **无**（仅响应头） | **无** |
| `/` (`www.medwish.com` + 伪造 `X-Forwarded-Host: mx.medwish.test`) | 200 | 无 | `Medwish 主站 - Nuxt SSR` | **无**（上下文仍为主站，安全） | **无** | **无** | **无** |
| `/product?pageFlag=brand&brandId=12&utm_source=ad` | 200（SSR 404，因测试框架无业务页） | 无 | 无 title | **无** | **无** | **无** | **无** |
| `/ssr-test` | 200 | 无 | `SSR 测试页 - Medwish` | **无** | **无** | **无**（测试页未屏蔽收录） | **无** |
| `/non-exist-page-test` | 404 | 无 | `404 - 页面不存在` | **无** | **无** | **无** | **无** |
| `/robots.txt` / `/sitemap.xml` | 404 | 无 | - | - | - | - | - |

### 2.5 旧代码复用与调整边界

**可直接复用（无需重写）**：
- `utils/site.ts` 中的 `buildCanonicalUrl()`、`pickCanonicalSearch()`、`normalizeLogicalPath()`：逻辑已覆盖主站、MX 子路径、动态 slug、Query 白名单与追踪参数剔除。
- `config/sites.ts` 中的 `canonicalOrigin` / `canonicalBasePath`：已确保 MX 独立域名访问时 Canonical 统一指向 `https://www.medwish.com/mx/...`。
- `server/middleware/site.ts` 中的上下文计算与 `X-Robots-Tag` 输出：已满足请求隔离与伪造 `X-Forwarded-Host` 防护。
- `composables/useSite.ts` 暴露的 `requestContext`：作为全局 SEO 派生的唯一事实源。

**需要调整**：
- `pages/index.vue`：移除硬编码的 `useHead({ title: 'Medwish 主站 - Nuxt SSR' })`，改为声明页面级 SEO 数据（或交给全局 `useSiteSeo` 按路由/站点解析）。
- `pages/ssr-test.vue`、`pages/site-only.vue`：标记 `meta: { seo: { noindex: true } }`，避免测试页被收录。
- `error.vue`：输出 `noindex, nofollow` 与正确的错误页 title/description。
- `app.vue` / 新增 `composables/useSiteSeo.ts`：集中输出唯一的 Canonical、默认 Title/Description、Robots meta 与 OG 基础标签。

**需要补齐**：
- `public/robots.txt`（或由服务端动态输出，以支持 staging/未知 Host 全站 `Disallow: /`）。

---

## 三、B. 技术方案

### 3.1 总体架构与 API 分工

采用 **“服务端上下文唯一事实源 + 页面路由 `meta` 声明 + 单一 Composable 集中派生输出”** 的架构，**不引入第三方 SEO 模块**（如 `@nuxtjs/seo`），完全使用 Nuxt 3.21.11 内置的 Unhead（`useHead` + `useSeoMeta`），保证零新依赖与 `.output` 自包含。

**职责分工**：

1. **`server/middleware/site.ts`（服务端请求层）**：
   - 保持现有职责不变：解析可信 Host 与路径，计算 `RequestSiteContext`（含 `canonicalUrl`、`robotsDirective`），写入 `event.context`。
   - 不在这里操作 HTML 字符串或拼接 `<head>` 标签，避免绕过 Unhead 的 SSR/CSR 同步机制。
2. **`RouteMeta`（页面声明层，`definePageMeta`）**：
   - 每个页面只声明“自己是谁”，不直接操作全局标签：
     ```ts
     definePageMeta({
       alias: ['/index'],
       seo: {
         title: 'One-Stop Hospital Project Solutions Provider',
         description: 'Medwish is a one-stop hospital project solutions provider...',
         // noindex?: boolean
         // ogType?: 'website' | 'article' | 'product'
         // ogImage?: string  // 仅使用真实存在的图片路径，不编造
         // canonicalQueryKeys?: string[] // 如需扩展 Query 白名单
       }
     })
     ```
   - 动态页面（如商品详情）可在 `setup` 中通过数据获取结果覆盖页面级 SEO，或使用响应式 `useSeoMeta`（但 Canonical 仍由全局统一计算）。
3. **`composables/useSiteSeo.ts`（唯一全局 SEO 派生层，由 `app.vue` 调用一次）**：
   - **使用 `useSeoMeta` 管理**：`title`、`description`、`robots`、`ogTitle`、`ogDescription`、`ogUrl`、`ogType`、`ogSiteName`、`ogLocale`、`twitterCard`、`twitterTitle`、`twitterDescription`。
     - 选择 `useSeoMeta` 的原因：Nuxt/Unhead 官方为 SEO 提供的强类型扁平 API，自动处理 SSR 渲染、客户端响应式更新与同名标签去重，避免手写嵌套 `meta: [{ name: 'og:title' }]` 时因对象引用变化产生的重复标签。
   - **使用 `useHead` 管理**：`link: [{ rel: 'canonical', href: ... }]` 与 `htmlAttrs: { lang: ... }`。
     - 选择 `useHead` 的原因：`useSeoMeta` 不负责 `<link rel="canonical">` 与 `<html lang>`；`useHead` 配合 `tagPriority: 'critical'` 可确保 Canonical 在 SSR 与 CSR 中保持唯一且稳定。
   - **单一实例原则**：全站**只在 `app.vue` 调用一次 `useSiteSeo()`**。子页面优先通过 `definePageMeta({ seo: ... })` 提供数据；确需异步覆盖的页面使用 `useSeoMeta` 覆盖同名字段（Unhead 按 key 去重），**禁止**子组件重复输出 `<link rel="canonical">`。

### 3.2 Canonical URL 方案

1. **唯一来源**：直接读取 `requestContext.value.canonicalUrl`（由 `resolveSiteContext` 计算），**绝不读取 `window.location.host`、请求 `Host` 头或 `X-Forwarded-Host`**。
2. **统一规范地址策略**：
   - 主站：`https://www.medwish.com/`（根路径保留尾斜杠）。
   - MX 子路径：`https://www.medwish.com/mx/`。
   - MX 独立域名 `https://mx.medwish.com/`（未来启用）：**仍输出 `https://www.medwish.com/mx/`**，不因访问入口不同而改变规范地址。
   - MX 独立域名内页 `https://mx.medwish.com/product-detail?id=123`：输出 `https://www.medwish.com/mx/product-detail?id=123`。
3. **Query 白名单**：沿用 `pickCanonicalSearch()`。若业务页面后续新增合法 Query，在 `PUBLIC_CONTENT_QUERY_KEYS` 中按路由显式声明，禁止全量透传 Query。
4. **未信任 Host（未知域名）**：
   - 未信任 Host 已被标记 `robotsDirective = 'noindex, nofollow'`。
   - 对未信任 Host，**不输出 `<link rel="canonical">`**（避免向搜索引擎暗示仿冒域名与主站的归属关系），仅输出 `noindex, nofollow`；中间件 `X-Robots-Tag` 继续保留。
5. **重定向规范化（仅主站 `/mx` 子路径）**：
   - 保持现有行为：`/mx` 308 到 `/mx/`，Canonical 始终为带尾斜杠的 `/mx/`。

### 3.3 Title / Description / Robots / Open Graph 方案

#### Title 与 Description
- **页面级优先**：`route.meta.seo?.title` / `route.meta.seo?.description`（支持 `ComputedRef` 以兼容动态数据）。
- **站点级默认值**：在 `config/sites.ts` 的 `SiteDefinition` 中扩展只读 `seo` 默认配置（主站默认 title 为 `Medwish - Medical Equipment Supplier`，MX 默认 title 为 `Medwish Mexico - Equipos Médicos`，默认 description 使用原 `shop` 已有的真实 B2B 描述，不编造营销文案）。
- **Title 模板**：`app.vue` 设置 `titleTemplate: '%s | Medwish'`（首页可使用 `titleTemplate: false` 或完整品牌标题，避免首页出现重复品牌名）。
- **无 SEO 声明的兜底**：未声明 `meta.seo` 的公开页面回退到站点默认 title/description，确保任何 200 页面都有且仅有一个非空 `<title>` 和 `<meta name="description">`。

#### Robots 生成规则（`noindex` 与 `nofollow` 区分）
| 场景 | HTTP `X-Robots-Tag` | HTML `<meta name="robots">` | 说明 |
|---|---|---|---|
| 正常公开页面（可信主站 / MX 子路径 / MX 独立域名） | 不输出 | `index, follow`（或不输出，默认即 index,follow） | **必须保证正常主站与 MX 不被误伤** |
| 测试页面（`/ssr-test`、`/site-only`） | 不输出 | `noindex, nofollow` | 通过 `meta.seo.noindex: true` 声明 |
| 404 / 500 错误页 | 保持状态码 404/500 | `noindex, nofollow` | 防止错误页与无效链接被索引 |
| staging 环境 / 未知 Host / 未信任 Host | `noindex, nofollow` | `noindex, nofollow` | 响应头与 Meta 双保险，内容完全一致 |
| 私人/交易页（`/cart`、`/login`、`/order` 等） | 不输出 | `noindex, nofollow`（建议） | 避免购物车/登录页被索引 |

> 注意：`X-Robots-Tag` 与 HTML `<meta name="robots">` 采用**同一条规则**生成（均来自 `resolveSiteContext` + 页面 `meta.seo.noindex`），不会出现一个允许索引、另一个禁止索引的冲突。

#### Open Graph 与 Twitter Card
- **基础支持**：统一输出 `og:title`、`og:description`、`og:url`（等于 Canonical）、`og:type`（默认 `website`，文章/商品页可声明 `article`/`product`）、`og:site_name`（`Medwish` / `Medwish Mexico`）、`og:locale`（`en_US` / `es_MX`），以及 `twitter:card = 'summary_large_image'`（无图时回退 `summary`）、`twitter:title`、`twitter:description`。
- **站点隔离**：`og:url` 严格等于该请求的 Canonical；`og:site_name` 与 `og:locale` 取自 `SiteDefinition`。
- **图片约束**：`og:image` **仅在页面明确配置了真实存在的图片 URL 时输出**（例如未来商品详情使用接口返回的商品主图）；本阶段不编造默认分享图地址，未配置时不输出 `og:image`。

### 3.4 多站点 SEO 输出矩阵（目标态）

假设正式 MX 独立域名为 `mx.medwish.com`（未来启用，当前通过 `NUXT_MX_HOSTS` 注入）：

| 访问方式 | 站点识别 (`siteCode` / `matchedBy`) | Canonical | Title 默认值 | Robots | `og:url` |
|---|---|---|---|---|---|
| `https://www.medwish.com/` | `main` / `main-host` | `https://www.medwish.com/` | 主站首页 Title | `index, follow` | `https://www.medwish.com/` |
| `https://www.medwish.com/mx/` | `mx` / `mx-path` | `https://www.medwish.com/mx/` | MX 首页 Title | `index, follow` | `https://www.medwish.com/mx/` |
| `https://mx.medwish.com/`（独立域名） | `mx` / `mx-host` | `https://www.medwish.com/mx/` | MX 首页 Title | `index, follow` | `https://www.medwish.com/mx/` |
| `https://mx.medwish.com/product-detail?id=1` | `mx` / `mx-host` | `https://www.medwish.com/mx/product-detail?id=1` | 页面 Title | `index, follow` | 同 Canonical |
| `https://www.medwish.com/cart` | `main` / `main-host` | `https://www.medwish.com/cart`（无 Query） | 页面 Title / 默认 | `noindex, nofollow`（私人页） | 同 Canonical |
| `https://www.medwish.com/ssr-test` | `main` / `main-host` | `https://www.medwish.com/ssr-test` | 页面 Title | `noindex, nofollow`（测试页） | 同 Canonical |
| `https://www.medwish.com/non-exist` | `main` / `main-host`（HTTP 404） | 不输出 | `404 - 页面不存在` | `noindex, nofollow` | 不输出 |
| `https://unknown.example.com/` | `main` / `fallback`（未信任） | **不输出** | 默认 Title | `noindex, nofollow`（头 + Meta） | 不输出 |
| `https://www.medwish.com/` + 伪造 `X-Forwarded-Host: mx.medwish.com` | `main` / `main-host` | `https://www.medwish.com/`（不受伪造头影响） | 主站 Title | `index, follow` | `https://www.medwish.com/` |
| `https://staging.medwish.com/` | `main` / `main-host` | 不输出（或输出但强制 noindex） | 页面 Title | `noindex, nofollow`（头 + Meta） | 同页面 URL |

### 3.5 SSR 与客户端一致性、去重与并发隔离

1. **首次 SSR HTML 直出**：
   - `app.vue` 在 SSR 阶段即执行 `useSiteSeo()`，此时 `useState('request-site-context')` 已由 `app.vue` 首行 `useSite()` 同步初始化（M2.5.2 成果）。
   - `route.meta.seo` 在 SSR 渲染路由组件时已解析完成，Unhead 在 `renderToString` 时将所有响应式 Head 标签序列化进 HTML `<head>`，**无需等待客户端 JS 执行**。
2. **避免 SSR/CSR 水合不一致**：
   - SSR 与客户端 hydration 首屏读取的是**同一个** `useState('request-site-context')` 与同一份 `route.meta.seo`，不存在服务端读 `event.context`、客户端读 `window.location` 的差异。
   - `titleTemplate` 与默认值均为纯函数计算，无 `Date.now()` / 随机数。
3. **SPA 路由切换与浏览器前进/后退**：
   - `useSiteSeo()` 通过 `computed()` 监听 `route` 与 `requestContext`。Nuxt 路由确认后，`route.matched` 与 `requestContext` 更新，Unhead 自动 patch `<head>`。
   - **时序注意**：`plugins/site.client.ts` 在 `router.afterEach` 更新 `requestContext`，`page:finish` 兜底。若页面先渲染导致 `route.path` 已变而 `requestContext` 尚未更新，Canonical 会出现短暂滞后。为保证原子性，建议在 `useSiteSeo()` 中优先使用与 `useSitePath` 一致的逻辑路径推导，或在 `afterEach` 提交上下文后再触发响应式更新（同一微任务内 Unhead 会批量合并 DOM 写入，不会留下中间态）。
4. **导航取消不污染 SEO**：
   - Vue Router 在 `beforeEach` 返回 `false` 时，目标页面组件**不会挂载**，`route` 与 `requestContext` 均保持不变，Unhead 不会更新 `<head>`。
   - 若目标页面在异步 `beforeResolve` 中抛错或重定向，同样不会提交路由，SEO 状态保持原页面。
5. **避免重复标签**：
   - Canonical 仅在 `app.vue` 的 `useSiteSeo()` 中输出一次；移除各页面散落的 `useHead({ link: [...] })`。
   - Title/Description 若同时存在 `useSiteSeo` 默认值与页面 `useSeoMeta` 覆盖，Unhead 会根据 `name`/`property` 自动去重（后注册/子组件优先），不会生成多个同名标签。
6. **并发请求隔离**：
   - SEO 数据全部来自请求级 `event.context` → `useState('request-site-context')` 与当前路由 `route.meta`，无模块级可变变量，40 路混合并发不会串站。

### 3.6 已知遗留问题（F2/F3/F4/F5）在本阶段的最小处理边界

- **F2（Canonical 未输出）**：**本阶段核心修复**，通过 `useSiteSeo()` 输出并补齐未知 Host 不输出 Canonical 的边界。
- **F3（`//mx/` Vue Router 告警）**：**仅做与 SEO 路由相关的最小防护**——在 `useSitePath` / Canonical 逻辑路径规范化入口确保不会拼出 `//mx/`，并在客户端路由同步时复用 `normalizeLogicalPath` 兼容地址栏直接输入 `//mx/` 的场景；**不改动 M2.5 路由克隆架构**。
- **F4（`any` 与 Router 类型断言）**：**只保证本阶段新增/修改的 SEO 相关代码零 `any`**（补齐 `RouteMeta['seo']`、`SiteDefinition['seo']` 类型），不全局清理 `types/api.ts` 等历史类型。
- **F5（`site` 与 `request-site-context` 重复）**：**不合并旧 state**，但 SEO 新代码只读取 `requestContext`，不依赖旧 `site` state，避免双写不一致。

---

## 四、C. 分阶段实施计划

### 阶段 M3.1：多站点 SEO 类型定义、站点默认配置与全局 `useSiteSeo` 落地

- **修改目标**：
  1. 建立 `SiteSeoConfig` / `PageSeoMeta` 类型与站点级默认 SEO 配置（主站/MX 隔离）。
  2. 新增 `useSiteSeo()` 并在 `app.vue` 全局挂载一次，SSR 直出唯一的 Canonical、Title、Description、Robots meta 与 OG 基础标签。
  3. 修正 `pages/index.vue` 硬编码主站标题，使 `/mx/` 与 MX 独立域名 `/` 输出 MX 标题且 Canonical 统一指向 `https://www.medwish.com/mx/`。
- **预计修改文件**：
  - 修改：`types/index.ts`、`config/sites.ts`、`app.vue`、`pages/index.vue`
  - 新增：`composables/useSiteSeo.ts`
- **具体实现内容**：
  - `SiteDefinition` 增加只读 `seo: { defaultTitle, defaultDescription, ogSiteName, ogLocale }`。
  - `RouteMeta` 增加 `seo?: PageSeoMeta`。
  - `useSiteSeo()` 内部：用 `useHead` 输出 `titleTemplate`、`htmlAttrs.lang`、唯一 `<link rel="canonical">`（未信任 Host / 404 / staging 时不输出）；用 `useSeoMeta` 输出 `description`、`robots`、`og:*`、`twitter:*`。
  - 未知 Host / staging：Canonical 不输出，`robots` 强制 `noindex, nofollow`。
- **自动化测试内容**：
  - 新增 `tests/seo-head.test.mjs`：启动 `.output`，用原始 HTTP 检查 `/`、`/mx/`、MX 独立域名 `/`、未知 Host、伪造 `X-Forwarded-Host` 的 SSR `<head>` 标签数量与内容。
- **验收标准**：
  - SSR 原始 HTML 直接包含正确的 Canonical、唯一 Title/Description、OG 标签；`/mx/` 与 MX 独立域名 Canonical 均为 `https://www.medwish.com/mx/`；正常主站/MX 无 `noindex`；未知 Host 无 Canonical 且有 `noindex, nofollow`。
- **可能的风险**：
  - 页面与全局同时设置 `title` 导致模板重复（如 `Medwish | Medwish`）：通过首页显式配置完整 title 或调整 `titleTemplate` 规则解决。

### 阶段 M3.2：Robots 边界（测试页 / 404 / 私人页）与 `robots.txt`

- **修改目标**：
  1. 测试页（`/ssr-test`、`/site-only`）、错误页（404/500）、私人/交易页输出正确的 `noindex`。
  2. 补齐 `/robots.txt`，区分生产可信域名与 staging/未知 Host。
- **预计修改文件**：
  - 修改：`pages/ssr-test.vue`、`pages/site-only.vue`、`error.vue`、`utils/site.ts`（如需导出私人路径判断）、`server/middleware/site.ts`（如需动态 robots.txt）
  - 新增：`public/robots.txt`（若采用静态文件）或 `server/routes/robots.txt.ts`（推荐动态路由，可按 Host/环境输出）
- **具体实现内容**：
  - 在 `PageSeoMeta` 与 `PRIVATE_FIRST_SEGMENTS` 基础上计算 `robots`：`noindex` 与 `nofollow` 在测试页、404、私人页、staging/未知 Host 上统一为 `noindex, nofollow`。
  - 动态 `server/routes/robots.txt.ts`：生产可信主站输出 `User-agent: *\nAllow: /\nSitemap: https://www.medwish.com/sitemap.xml`（仅当 sitemap 存在时声明）；staging / 未知 Host 输出 `User-agent: *\nDisallow: /`。
- **自动化测试内容**：
  - 扩展 `tests/seo-head.test.mjs`：`/ssr-test`、`/site-only` 含 `noindex, nofollow` 且无 Canonical 冲突；404 页面含 `noindex, nofollow`；`/robots.txt` 返回 200 `text/plain`，prod 与 staging/未知 Host 内容正确。
- **验收标准**：
  - 测试页与 404 不被索引；正常主站 `/`、`/mx/` 与 MX 独立域名无 `noindex`；`X-Robots-Tag` 与 `<meta name="robots">` 无冲突。
- **可能的风险**：
  - `isPageRequestPath('/robots.txt')` 当前因含 `.txt` 被判定为非页面请求，需确认动态路由 `/robots.txt` 在中间件之后仍能正常返回（Nitro 路由优先级高于 fallback 404）。

### 阶段 M3.3：SPA 切换、动态页面覆盖、F3 最小防护与全量回归

- **修改目标**：
  1. 验证并确保 SPA 路由切换、浏览器前进/后退、导航取消时 Head 标签准确更新且无重复。
  2. 提供动态页面（如详情页异步数据）覆盖 SEO 的标准范式与测试夹具。
  3. 处理 `//mx/` 最小规范化防护，消除相关 Vue Router 告警。
- **预计修改文件**：
  - 修改：`composables/useSitePath.ts`、`utils/site.ts`（如需导出路径规范化辅助）、`plugins/site.client.ts`（如需调整 `afterEach` 同步细节）
  - 测试夹具：在现有测试页或 `tests/fixtures` 中增加动态 SEO 测试场景（不迁移真实业务页面）
- **具体实现内容**：
  - 确保路径拼接不会生成 `//mx/`；客户端对 `//mx/` 路径做规范化处理。
  - 检查 Unhead 在 `router.afterEach` 与 `page:finish` 期间的更新顺序，确保取消导航时 `<head>` 不变。
- **自动化测试内容**：
  - 新增 `tests/seo-spa.test.mjs`（基于现有 headless Chrome CDP 方案）：
    - 主站 `/` → `/mx/` → `/` SPA 切换，检查 `document.head` 中 Canonical、Title、Description、OG 均唯一且正确；
    - `router.beforeEach` 取消导航后 Head 保持原值；
    - `history.back()` / `forward()` 后 Head 正确恢复；
    - 混合并发 40 路请求不同站点/路径，校验每份 HTML 的 Canonical/Title/OG 不串站。
  - 运行 `pnpm typecheck`、`pnpm build`、`pnpm test:site` 及 Linux `.output` 隔离验证。
- **验收标准**：
  - 原有 49 项测试全部通过，新增 SEO 测试全部通过；无 Vue Router `//mx/` 告警；无水合告警；`.output` 无外部依赖与绝对路径残留。
- **可能的风险**：
  - Unhead 在 SPA 切换时对子页面 `useSeoMeta` 的清理顺序：需通过浏览器实测确保离开动态页后恢复站点默认值，不残留上一页的 OG/Title。

---

## 五、D. 文件修改清单（预计）

| 操作 | 文件路径 | 修改原因 |
|---|---|---|
| 修改 | `types/index.ts` | 新增 `PageSeoMeta`、`SiteSeoConfig`，扩展 `RouteMeta['seo']` 与 `SiteDefinition['seo']`，严格类型化，不用 `any` |
| 修改 | `config/sites.ts` | 在主站与 MX 的 `SITE_DEFINITIONS` 中补充站点级默认 title、description、`ogSiteName`、`ogLocale`（复用原 `shop` 真实文案） |
| 新增 | `composables/useSiteSeo.ts` | 全局唯一 SEO 派生入口：`useHead`（canonical、htmlAttrs、titleTemplate）+ `useSeoMeta`（description、robots、OG、Twitter） |
| 修改 | `app.vue` | 在 `useSite()` 之后调用一次 `useSiteSeo()`，确保所有页面（包括未调用 `useSitePath()` 的页面与错误页）SSR 直出 SEO 标签 |
| 修改 | `pages/index.vue` | 移除硬编码 `useHead({ title: 'Medwish 主站 - Nuxt SSR' })`，改为 `definePageMeta({ seo: ... })` 声明首页 SEO |
| 修改 | `pages/ssr-test.vue` | 在 `definePageMeta` 中标记 `seo: { noindex: true }`，防止测试页被搜索引擎收录 |
| 修改 | `pages/site-only.vue` | 在 `definePageMeta` 中标记 `seo: { noindex: true }` |
| 修改 | `error.vue` | 输出 404/500 错误页的 `noindex, nofollow` 与描述信息 |
| 新增 | `server/routes/robots.txt.ts`（或 `public/robots.txt`） | 提供 `/robots.txt`；动态路由可按生产/staging/未知 Host 输出不同抓取规则 |
| 修改 | `composables/useSitePath.ts` / `utils/site.ts` | 最小化修复 `//mx/` 路径拼接/解析边界，避免 Vue Router 告警（不改变路由克隆架构） |
| 新增 | `tests/seo-head.test.mjs` | 基于真实生产构建产物的 SSR `<head>`、Robots、OG、未知 Host 与伪造头安全测试 |
| 新增 | `tests/seo-spa.test.mjs` | 基于真实 Chromium 的 SPA 切换、前进后退、取消导航、并发隔离 SEO 测试 |
| 修改 | `tests/run-all.mjs` | 将新增 SEO 测试接入 `pnpm test:site` |
| 修改 | `README.md` / `TEST-REPORT.md` | 记录 M3 SEO 使用规范（页面如何声明 `meta.seo`）与测试验证结果 |

**明确不修改的文件**：
- `config/mx-routes.ts` 的路由克隆逻辑、`plugins/site.client.ts` 的站点识别架构（除非仅调整 SEO 同步时序）、登录/Token/购物车相关 `stores/`、`plugins/api.ts`、原 `shop` 项目、任何依赖版本。

---

## 六、E. 测试方案设计

所有测试均针对**真实 `pnpm build` 后的 `.output` 生产产物**，通过原始 HTTP 响应 HTML 与真实 Chromium 浏览器验证，**不以组件内部状态代替 HTML 断言**。

| # | 测试项 | 测试方法 | 关键断言 |
|---|---|---|---|
| 1 | **SSR 原始 HTML Canonical** | `httpRequest` 请求 `/`、`/product-detail?id=8&utm_source=x`、`/mx/product-detail?id=8` | HTML `<head>` 中恰好 1 个 `<link rel="canonical">`，`href` 为 `https://www.medwish.com/...`，剔除 `utm_source` |
| 2 | **Title 与 Description** | 请求 `/`、`/mx/`、`/ssr-test` | 恰好 1 个 `<title>` 和 1 个 `<meta name="description">`，内容非空且主站/MX 不混用 |
| 3 | **Robots Meta** | 请求正常页、`/ssr-test`、`/site-only`、404 页、staging Host | 正常页无 `noindex`；测试页/404/staging 含 `<meta name="robots" content="noindex, nofollow">`，且与 `X-Robots-Tag` 不冲突 |
| 4 | **Open Graph / Twitter** | 请求 `/`、`/mx/`、MX 独立域名 `/` | `og:title`、`og:description`、`og:type`、`og:site_name` 存在且唯一；`og:url` 严格等于 Canonical；无编造的 `og:image` |
| 5 | **主站与 MX SEO 隔离** | 同一 Nitro 进程交替请求 `/` 与 `/mx/` | 两者 Title、Description、`og:site_name` 按站点区分，互不污染 |
| 6 | **MX 子路径与独立域名 Canonical 一致性** | 请求 `www.medwish.com/mx/...` 与 `mx.medwish.test/...` | 相同逻辑页面的 Canonical 均为 `https://www.medwish.com/mx/...`，**绝不**变成 `https://mx.medwish.test/...` |
| 7 | **未知 Host 与伪造头安全** | 请求 `Host: evil.com`、`Host: www.medwish.com` + `X-Forwarded-Host: mx.medwish.test` | `evil.com` 不输出 Canonical，`X-Robots-Tag` 与 Meta 均为 `noindex, nofollow`；伪造 `X-Forwarded-Host` 不改变主站识别与 Canonical |
| 8 | **SPA 页面切换 SEO 更新** | Headless Chrome 访问 `/` → 点击/调用路由进入 `/mx/` → 返回 `/` | 每次切换后 `document.querySelectorAll('link[rel="canonical"]')` 长度为 1，`title` / `description` / `og:url` 同步更新，无 `[Vue warn]` / hydration mismatch |
| 9 | **404 与测试路由 SEO** | 请求 `/non-exist-page-test`、`/ssr-test`、`/robots.txt` | 404 返回 404 且含 `noindex, nofollow`；测试页含 `noindex, nofollow`；`/robots.txt` 返回 200 |
| 10 | **并发请求 SEO 隔离** | `Promise.all` 发起 40 路混合请求（主站 `/`、`/mx/`、MX 独立域名、未知 Host、带 Query 商品页） | 每份响应 HTML 的 Canonical、Title、Robots、OG 与该请求路径/Host 完全匹配，0 串站 |
| 11 | **导航取消与前进/后退** | 浏览器注册 `beforeEach` 取消进入 `/mx/`，再执行 `history.back()` / `forward()` | 取消导航时 URL 与 `<head>` 均保持原页面不变；前进/后退后 Canonical 与 Title 正确恢复 |
| 12 | **构建产物自包含回归** | `scripts/postbuild.mjs` + `output-isolation.test.mjs` + WSL Linux 验证 | 新增 `useSeoMeta`/`useHead` 不引入外部运行时依赖，`.output` 在干净 Linux Node 20 环境正常渲染全部 SEO 标签 |

---

## 七、风险和边界（非本次 M3 范围）

1. **不做全站 Sitemap 动态生成**：本阶段仅补齐 `/robots.txt`；完整业务 Sitemap 需等待商品/文章接口与业务页面迁移后单独规划。
2. **不迁移真实业务页面**：商品详情、文章详情等页面的接口级 SEO 数据接入不在本阶段实施，仅提供 `PageSeoMeta` 类型与动态覆盖范式。
3. **不重构业务逻辑**：不修改登录、Token、购物车、订单、支付逻辑；不升级 Nuxt / Nitro / Vue；不修改原 Vue + Vite `shop` 项目。
4. **不改变已验收架构**：不推翻 M2.5 路由克隆与 `afterEach` 同步机制；不改变 MX 统一 Canonical 策略；不调整 Google Translate 方案；不合并或删除旧 `site` state（F5 仅做到 SEO 模块不依赖它）。
5. **不编造 SEO 资源**：不虚构 `og:image` 图片地址、不虚构业务关键词；站点默认文案严格参考原 `shop` 已有配置。
6. **多语言 hreflang 暂缺**：当前站点仅 `en` 原文 + 客户端 Google Translate，无独立西语 URL，本阶段不输出 `hreflang` 标签，避免向搜索引擎声明不存在的语言版本。
7. **结构化数据（JSON-LD）暂缺**：商品/组织 JSON-LD 属于后续业务详情页改造范围，本阶段不输出未经验证的结构化数据，避免触发 Google 富媒体搜索结果惩罚。
