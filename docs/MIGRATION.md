# Medwish SSR 迁移清单

**2026-12-27 · B1 收尾。** 公共布局及 11 个公开静态页面已有实现。About 和 Contact 两页的 B1.6-SEO 修复已独立验收通过，并按原提交快进合入 `gemini`。B1 整体尚未最终签收。首页仍为占位，B2 未启动，未部署。

日常开发统一使用 GitHub 的 `gemini`。单次验收以表中列明的受测 SHA 和范围为准。开发交接、复测及发布按[协作规则](../AGENTS.md)执行。

## 基准与证据

| 范围 | 固定版本 | 结论及出处 |
|---|---|---|
| 旧站只读对照 | `medwish-shop@10733e0` | [路由表](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts) · [路由守卫](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/permission.ts)。此提交用于历史复核，后续变动另记。 |
| 新站 B1.6-SEO 业务基准 | `gemini@2c2e7ae` | [修复提交](https://github.com/sumorang/medwish-nuxt-shop/commit/2c2e7ae55009b014807d23739c14c9854d202951) · [页面目录](https://github.com/sumorang/medwish-nuxt-shop/tree/2c2e7ae55009b014807d23739c14c9854d202951/pages) · [业务路由注册表](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/utils/shop-navigation.ts#L104-L130)。合并前为 `600d78a`，合入版本与被测版本相同。 |
| 本轮 B1.6-SEO | 实测 `2c2e7ae` | [独立 QA 报告](https://github.com/sumorang/medwish-nuxt-shop/blob/90553bcaba9045f41689c0423a0ab2b0af8d3f0d/evidence/QA-REPORT-2c2e7ae.md) 记录专项 3/3、原始 SSR 组合 12/12、默认回归 163/163。GPT 对两页 SEO 修复复核通过。表单仅作 Mock 验证。 |
| 早期 B1.6 | 报告记录的 `develop@1892cd7` | [原独立报告](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L179-L186)为当时的有条件通过结论。保留原始分支、版本和测试范围。 |

两页描述、关键词和结构化数据对照旧站固定版本。标题使用 Main 与 MX 各自的后缀。MX 独立域名与主站 MX 子路径的规范地址都归到 `https://www.medwish.com/mx/` 下，详见 [B1 规则](plans/B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md#L498-L510)和[站点配置](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/config/sites.ts)。

## 未结事项

| 范围 | 当前证据或待确认内容 |
|---|---|
| 旧站快照 | 单设 `LEGACY_SHOP_DIR` 对照固定旧站时 9/13 通过。About 字节数与 Certifications、Level Rules、Privacy Policy 行数共 4 项不符。11 个页面中有 9 个仅脚本不同，另 2 个一致。正文与相关 SEO 值复核相符。此次不阻塞两页修复，保留问题记录，后续单独评审快照来源与更新方案，不放宽断言。详见 [B1.6 历史对照清单](testing/B1.6-STATIC-PAGES-LEGACY-CONTENT-PARITY-CHECKLIST.md)。 |
| 首屏性能 | 历史首访约 17 秒仅为个别观测。需按同等数据、设备、网络条件分别测冷启动和预热，检查[公共布局](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/layouts/default.vue#L14-L27)两项请求、TTFB、LCP 及慢接口降级。根因待查。 |
| 联调和上线 | 本轮隔离测试未覆盖真实后端、真实翻译脚本或生产切换。单列相关验证和业务决策。 |
| 首页和旧 URL | [首页](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/index.vue)仍显示基础信息卡。首页业务首屏、主站和 MX、PC 和 H5、旧 URL 兼容策略均需后续确认。动态映射条数不等于实际收录量。 |

后续批次以[业务迁移计划第 7.3 节](plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md#L495-L505)和[未决事项](plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md#L509-L525)为参考，未批准的批次继续待命。

## 逐路由跟踪

原站 74 条有效路径记录中扣除 3 个容器（空路径、`/redirect`、`/`），下列 71 条为叶子或跳转记录，11 个别名跟随主记录。根路径随首页检查。动态路径可能承接大量 URL。命名弹窗、API 和交互需在任务里另列，不用行数计算项目完成率。

阶段按既有规划归组。标为“建议”或“待定”的分组仍需确认。“未迁移”允许已有公共入口或工具函数。单项修复、整页和整批验收分别记录。历史链接指向冻结版本，后续验收在对应行补充提交及测试证据。

### B1 · 公共页面（11）

覆盖主站、MX 和 PC、H5。政策页保留历史拼写。另见 [B1.6 历史对照清单](testing/B1.6-STATIC-PAGES-LEGACY-CONTENT-PARITY-CHECKLIST.md)。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/level-rules`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L463) | — | [static/levelRules.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/levelRules.vue) | 已实现，待 B1 整体验收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/level-rules.vue) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/about-medwish`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L491) | — | [static/about.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/about.vue) | SEO 已验收并合入，整页随 B1 收尾 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/about-medwish.vue) · [本轮验收](https://github.com/sumorang/medwish-nuxt-shop/blob/90553bcaba9045f41689c0423a0ab2b0af8d3f0d/evidence/QA-REPORT-2c2e7ae.md) |
| [`/contact-us`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L498) | — | [static/contactUs.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/contactUs.vue) | SEO 已验收并合入，整页随 B1 收尾 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/contact-us.vue) · [本轮验收](https://github.com/sumorang/medwish-nuxt-shop/blob/90553bcaba9045f41689c0423a0ab2b0af8d3f0d/evidence/QA-REPORT-2c2e7ae.md) |
| [`/return-and-refund-policy`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L505) | — | [static/returnAndRefundPolicy.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/returnAndRefundPolicy.vue) | 已实现，待 B1 整体验收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/return-and-refund-policy.vue) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/privacy-policy`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L512) | — | [static/privacyPolicy.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/privacyPolicy.vue) | 已实现，待 B1 整体验收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/privacy-policy.vue) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/transaction-rules`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L519) | — | [static/transactionRules.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/transactionRules.vue) | 已实现，待 B1 整体验收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/transaction-rules.vue) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/certifications`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L526) | — | [static/certifications.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/certifications.vue) | 已实现，待 B1 整体验收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/certifications.vue) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/shipping-policy`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L533) | — | [static/shippingPolicy.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/shippingPolicy.vue) | 已实现，待 B1 整体验收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/shipping-policy.vue) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/terms-and-conditions`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L540) | — | [static/termsConditions.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/termsConditions.vue) | 已实现，待 B1 整体验收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/terms-and-conditions.vue) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/pntellectual-property-policy`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L547) | — | [static/pntellectualPropertyPolicy.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/pntellectualPropertyPolicy.vue) | 已实现，待 B1 整体验收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/pntellectual-property-policy.vue) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/logistics-terms`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L558) | — | [static/logisticsTerms.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/logisticsTerms.vue) | 已实现，待 B1 整体验收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/logistics-terms.vue) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |

### B2 · 首页与内容展示（7）

先复用公共布局，对照原首页的接口、图片与导航。移动端方案页归入本组为建议，需与商品模块确认。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/index`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L142) | `/registration-promotion`、`/returns` | [views/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/index.vue) | 首页占位 | [首页源码](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/pages/index.vue#L1-L8) |
| [`/brand`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L230) | — | [brand/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/brand/index.vue) | 未迁移 | — |
| [`/solution`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L240) | `/hospital-solution`、`/hospital-solution-stg-9`、`/hospital-solution-stg-9a` | [adapt/solution.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/solution.vue) | 未迁移 | — |
| [`/city-partner`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L484) | — | [static/cityPartner.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/cityPartner.vue) | 未迁移 | — |
| [`/financing-services`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L470) | — | [static/financingServices.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/financingServices.vue) | 未迁移 | — |
| [`/faq-issue`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L441) | — | [faq/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/faq/index.vue) | 未迁移 | — |
| [`/product-solution`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L258) | — | [product/solution.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/product/solution.vue) | 未迁移 | — |

### D1 · 文章与博客（3）

逐条检查旧 /news 系列别名和动态链接，审批后再实施规范地址与重定向规则。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/blog`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L588) | `/news` | [news/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/news/index.vue) | 未迁移 | — |
| [`/blog-detail`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L600) | `/news-detail` | [news/detail.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/news/detail.vue) | 未迁移 | — |
| [`/blog/:pathMatch(.*)*`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L634) | — | [views/pageBlogResolver.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/pageBlogResolver.vue) | 未迁移 | — |

### C1 · 商品浏览、搜索和跟踪（7）

分类、详情共用旧站动态入口。核验分页、筛选、站点、商品不存在及接口异常。物流跟踪另查访问权限。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/product`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L646) | — | [product/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/product/index.vue) | 未迁移 | — |
| [`/fda-product`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L664) | — | [product/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/product/index.vue) | 未迁移 | — |
| [`/ce-product`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L681) | — | [product/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/product/index.vue) | 未迁移 | — |
| [`/product-detail`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L698) | — | [product/detail.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/product/detail.vue) | 未迁移 | — |
| [`/:pathMatch(.*)*`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L718) | — | [views/pageResolver.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/pageResolver.vue) | 未迁移 | — |
| [`/search`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L209) | — | [wrap/searchView.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/searchView.vue) | 未迁移 | — |
| [`/track`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L333) | — | [track/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/track/index.vue) | 未迁移 | — |

### E1 · 用户与认证（20）

先确定登录态、私有页面范围与接口约定。单独核对第三方登录、PC 弹窗及 H5 独立页。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/social-callback`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L63) | — | [SocialCallback/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/layout/components/SocialCallback/index.vue) | 未迁移 | — |
| [`/login`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L69) | — | [views/login.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/login.vue) | 未迁移 | — |
| [`/login-other`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L80) | — | [views/loginOther.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/loginOther.vue) | 未迁移 | — |
| [`/register`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L90) | `/profiles-add` | [views/register.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/register.vue) | 未迁移 | — |
| [`/forgot`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L106) | — | [views/forgot.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/forgot.vue) | 未迁移 | — |
| [`/my`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L276) | — | [my/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/my/index.vue) | 未迁移 | — |
| [`/my-info`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L282) | — | [my/myInfo.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/my/myInfo.vue) | 未迁移 | — |
| [`/my-info-edit`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L288) | — | [my/edit.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/my/edit.vue) | 未迁移 | — |
| [`/address`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L358) | — | [address/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/address/index.vue) | 未迁移 | — |
| [`/address-edit`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L364) | — | [address/edit.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/address/edit.vue) | 未迁移 | — |
| [`/coupon`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L385) | — | [coupon/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/coupon/index.vue) | 未迁移 | — |
| [`/grade`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L392) | — | [grade/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/grade/index.vue) | 未迁移 | — |
| [`/daily-check-in`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L399) | — | [dailyCheckIn/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/dailyCheckIn/index.vue) | 未迁移 | — |
| [`/withdraw-cash`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L406) | — | [withdrawCash/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/withdrawCash/index.vue) | 未迁移 | — |
| [`/withdraw-list`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L413) | — | [withdrawCash/list.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/withdrawCash/list.vue) | 未迁移 | — |
| [`/pointexchange`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L420) | — | [pointExchange/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/pointExchange/index.vue) | 未迁移 | — |
| [`/pointsdetails`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L427) | — | [pointsDetails/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/pointsDetails/index.vue) | 未迁移 | — |
| [`/invite-for-rewards`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L434) | — | [inviteForRewards/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/inviteForRewards/index.vue) | 未迁移 | — |
| [`/suggestions`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L448) | — | [suggestions/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/suggestions/index.vue) | 未迁移 | — |
| [`/settings`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L456) | — | [setOther/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/setOther/index.vue) | 未迁移 | — |

### F1 · 购物、订单与售后（9）

先核对站点隔离、分享链接可见性和异常恢复。真实支付、退款与下单不得用于线上测试。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/cart`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L295) | — | [cart/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/cart/index.vue) | 未迁移 | — |
| [`/share`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L306) | — | [cart/share.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/cart/share.vue) | 未迁移 | — |
| [`/cartshare`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L316) | — | [cart/shareLink.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/cart/shareLink.vue) | 未迁移 | — |
| [`/order`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L326) | — | [order/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/order/index.vue) | 未迁移 | — |
| [`/settlement`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L339) | — | [order/settlement.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/order/settlement.vue) | 未迁移 | — |
| [`/confirm`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L345) | — | [order/confirm.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/order/confirm.vue) | 未迁移 | — |
| [`/pay`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L351) | — | [order/payRes.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/order/payRes.vue) | 未迁移 | — |
| [`/after-sale`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L371) | — | [afterSale/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/afterSale/index.vue) | 未迁移 | — |
| [`/after-sale-detail`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L377) | — | [afterSale/detail.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/afterSale/detail.vue) | 未迁移 | — |

### 专项 · 营销、匹配和表单（建议分组）（9）

宣传页、申请表和上传流程分别验证。表单使用模拟接口或隔离测试环境。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/set-meal`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L165) | — | [setmeal/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/setmeal/index.vue) | 未迁移 | — |
| [`/purchase`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L172) | — | [purchase/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/purchase/index.vue) | 未迁移 | — |
| [`/purchase-freeshipping`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L181) | — | [purchase/freeshipping.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/purchase/freeshipping.vue) | 未迁移 | — |
| [`/purchase-bundledeals`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L190) | — | [purchase/bundledeals.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/purchase/bundledeals.vue) | 未迁移 | — |
| [`/purchase-discount`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L199) | — | [purchase/discount.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/purchase/discount.vue) | 未迁移 | — |
| [`/matching`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L219) | — | [matching/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/matching/index.vue) | 未迁移 | — |
| [`/financing-services-form`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L476) | `/financing-application` | [static/financingServicesForm.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/financingServicesForm.vue) | 未迁移 | — |
| [`/hospital-projects-register`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L611) | `/blog/hospital-projects-register` | [static/hospitalProjectsRegister.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/hospitalProjectsRegister.vue) | 未迁移 | — |
| [`/hospital-projects-register-form`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L622) | `/blog/hospital-projects-register-form` | [static/hospitalProjectsRegisterForm.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/hospitalProjectsRegisterForm.vue) | 未迁移 | — |

### 其他 · 入口与兼容（排期待定）（5）

先决定保留、合并、替代或下线，再记录正式处置结果。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/mx`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L41) | — | [views/mx.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/mx.vue) | 已实现 308，待核对新旧目标 | [MX 中间件](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/server/middleware/site.ts#L80-L83) |
| [`/redirect/:path(.*)`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L56) | — | [redirect/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/redirect/index.vue) | 待确认处理方式 | — |
| [`/401`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L569) | — | [error/noInternet.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/error/noInternet.vue) | 待确认处理方式 | — |
| [`/ar`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L739) | — | [wrap/ar.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/wrap/ar.vue) | 待确认处理方式 | — |
| [`/start`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L745) | — | [views/start.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/start.vue) | 待确认处理方式 | — |

## 更新方法

每次交付只更新对应路由的状态和证据，注明受测提交的完整 SHA、未通过项及复核人。只有明确验收结论才改为“已验收”。返修后附新提交和复测结论。范围变化时更新顶部待办并附决策链接。版本记录交给 Git，避免另存同名修订版。
