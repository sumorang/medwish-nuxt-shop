# Medwish SSR 迁移清单

**2027-01-01 · HYBRID-04A 本地验收签收。** B1（`528fd18`）、首页首屏与公共布局（`0104a2a`）、首页剩余模块及全局超时修复（`cb966fa`）均已由项目负责人签收。B2-00、B1-SNAPSHOT-01 与 SSR-PERF-01 技术验收已通过。负责人批准 SSR 优先、旧 CSR 保留的混合上线方向，HYBRID-02（`ce2a23c`）本地验收已签收；HYBRID-03（`a63788b`）已正式签收；HYBRID-04A 商品列表 SSR（`a6cb865`）在 R1 与 R2 合并证据下签收，默认仍关闭。HYBRID-04B 商品详情 SSR 进入开发前置核对。真实 Nginx 与预发布尚未验证；尚未部署。

日常开发统一使用 GitHub 的 `gemini`。单次验收以表中列明的受测 SHA 和范围为准。开发交接、复测及发布按[协作规则](../AGENTS.md)执行。

## 基准与证据

| 范围 | 固定版本 | 结论及出处 |
|---|---|---|
| 旧站只读对照 | `medwish-shop@10733e0` | [路由表](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts) · [路由守卫](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/permission.ts)。此提交用于历史复核，后续变动另记。 |
| 混合上线旧站只读对照 | [`2d94c81a39933a8fc205543e9913c9303e16430f`](https://github.com/sumorang/medwish-shop/commit/2d94c81a39933a8fc205543e9913c9303e16430f) | 负责人 2026-12-31 指令：后续新批次使用最新 `develop` 固定 SHA，本批及 B2-02-CLOSEOUT 为该提交，历史基准不变。 |
| HYBRID-02 本地混合网关 | [`ce2a23c080b6ed8a55df0b515f4566ae3c55d3f8`](https://github.com/sumorang/medwish-nuxt-shop/commit/ce2a23c080b6ed8a55df0b515f4566ae3c55d3f8) | 负责人批准本地验收签收；Kimi QA install/typecheck/build 全通过，全量首轮 190/190，真实旧站产物专项 4/4（51 项 HTTP）、独立黑盒 19/19、Chrome 16/16。真实 Nginx 未验证，列为预发布门禁；非生产配置。外部留档：`Kimi-QA-HYBRID-02-REPORT-ce2a23c.md`。 |
| HYBRID-03 双向交接 | [`a63788b8b69b0c236a0c97eea8a6857fe9aa5a1a`](https://github.com/sumorang/medwish-nuxt-shop/commit/a63788b8b69b0c236a0c97eea8a6857fe9aa5a1a) | 项目负责人正式签收，Kimi QA 195/195、专项 5/5、51 项真实产物 HTTP 和 49/49 浏览器交接；P0/P1/P2=0。报告 `Kimi-QA-HYBRID-03-REPORT-a63788b.md`。真实 Nginx、真实 Java/第三方登录和支付退款、旧→新 Worker 浏览器级替换仍为预发布门禁；未部署。 |
| HYBRID-04A 商品列表 SSR | [`a6cb86550b492e43b29373d947c95d12e9291e96`](https://github.com/sumorang/medwish-nuxt-shop/commit/a6cb86550b492e43b29373d947c95d12e9291e96) | GPT 依据 R1 + R2 独立验收合并签收（2027-01-01）。原 R0 `7d66aa4` 验收失败；R1 [`37bcd21a3d5975437d313aef3e3f14084d9401c8`](https://github.com/sumorang/medwish-nuxt-shop/commit/37bcd21a3d5975437d313aef3e3f14084d9401c8) 修复生产 SSR、SPA 404、补丁换行，完整回归 202/202、专项 7/7、Chrome 28/29（唯一 P1 首屏破图）。R2 仅图片组件与测试变化，独立安装/typecheck/build 均 exit 0、专项 8/8、Chrome 图片专项 7/7，关闭该 P1；R1 完整回归及未受影响证据沿用，不声称 R2 重跑全量。外部报告 `Kimi-QA-HYBRID-04A-REPORT-7d66aa4.md`、`Kimi-QA-HYBRID-04A-R1-REPORT-37bcd21.md`、`Kimi-QA-HYBRID-04A-R2-REPORT-a6cb865.md`。文字搜索、批准分类、/product、CE/FDA 及品牌/方案列表模式；图片搜索、详情、交易仍旧 CSR。真实数据视觉对照、真实 Nginx/Java 与分类清单仍为预发布事项。默认不开启，未部署。 |
| B2-02 首页剩余模块与收口 | [`cb966fa72d2028d4a004502961d3dd3edf7a02c0`](https://github.com/sumorang/medwish-nuxt-shop/commit/cb966fa72d2028d4a004502961d3dd3edf7a02c0) | 项目负责人已签收（2026-12-31）；Kimi QA `install` / `typecheck` / `build` / `test:site` 首轮全部 exit 0，186/186，无 P0/P1；分类及视觉 55/55、超时取消性能 25/25（2 项 QA 探针笔误修正复测留档）。真实 Mock 请求 60003ms 截止，6.2–6.8s 推荐成功，保留独立 SSR 2800ms 预算。外部留档：`Kimi-QA-B2-02-CLOSEOUT-REPORT-cb966fa.md`。P2 H5 供应商高度差 6px、主动取消错误分类观察后续集中处理。未联调真实后端、未上线。 |
| B1 公共布局及 11 个公开静态页 | [`528fd182dd2b98dc4c06f472a9dfb2d40df5c986`](https://github.com/sumorang/medwish-nuxt-shop/commit/528fd182dd2b98dc4c06f472a9dfb2d40df5c986) | 项目负责人已签收。Kimi QA 默认回归 163/163、SEO 33/33、内容直接对照 195/195、浏览器 22 地址 × 4 种访问方式共 88/88。此版本对照真实旧站的快照专项仍为 9/13、退出码 1，4 项指纹失败须保留。外部留档：`Kimi-QA-B1-Closeout-REPORT-528fd18.md`、`Kimi-QA-B1-Closeout-R1-REPORT-528fd18.md`、`Kimi-QA-B1-Closeout-R1-Addendum-RESULT-528fd18.md`。 |
| B1-SNAPSHOT-01 | [`f212377cdf0824c00e5cfde5e27949687c690886`](https://github.com/sumorang/medwish-nuxt-shop/commit/f212377cdf0824c00e5cfde5e27949687c690886) | 技术验收通过（Kimi QA 独立测试通过，GPT 技术复审通过）。13 份样本与旧站固定提交按 CRLF 计量逐字节一致；内置、外部 LF、外部 CRLF 专项分别 13/13（内置与覆盖严格验原始字节，独立外部允许纯 LF 或 CRLF）。默认首跑 161/163，SPA 窗口标记用例和父套件计两条失败，同环境复跑 163/163，首次异常根因未定。外部留档：`Kimi-QA-B1-SNAPSHOT-01-REPORT-f212377.md`。 |
| SSR-PERF-01 | [`7ec10511c69af010330d4ffae00e6605020f54dc`](https://github.com/sumorang/medwish-nuxt-shop/commit/7ec10511c69af010330d4ffae00e6605020f54dc) | GPT 技术复审通过（[布局实现](https://github.com/sumorang/medwish-nuxt-shop/blob/7ec10511c69af010330d4ffae00e6605020f54dc/layouts/default.vue#L14-L30) · [专项测试](https://github.com/sumorang/medwish-nuxt-shop/blob/7ec10511c69af010330d4ffae00e6605020f54dc/tests/b1-ssr-isolation.test.mjs#L328-L524)）。商品分类和文章分类并行获取。开发环境 80 端口绑定受限，131 通过、22 失败，另 12 个 SEO SPA 子测试未注册。Windows 独测专项 5/5、默认回归 165/165（117 顶层 + 48 子测试，零失败、跳过、取消）。独立测量 36/36，单侧与双侧降级、客户端恢复、三入口两设备的 6 次直访与 6 次同文档跳转通过，切站无串站。同台 Windows 测试机、本地 Mock、两接口各延迟 3 秒（每版 3 页，每页首次 1 次及预热 2 次，9 次慢场景 HTTP 完整响应合并中位数）：起点 6.040 秒 → 候选 3.031 秒（约降低 49.8%），候选 9/9 次接口重叠约 3 秒且各调用 1 次；快速场景两版中位数均约 24 毫秒（不含浏览器水合，不代表 LCP 或生产性能）。外部留档：`Kimi-QA-SSR-PERF-01-REPORT-7ec1051.md`。 |
| B2-00 首页探针解耦 | [`20f637a4f346f1cc36afd72c0e8ffab92b5ab1f3`](https://github.com/sumorang/medwish-nuxt-shop/commit/20f637a4f346f1cc36afd72c0e8ffab92b5ab1f3) | Kimi QA 固定八轮 8/8（六轮专项 49/49，二轮全量 165/165），B 去占位卡后仍通过。C6 单次故障、回执确认及自动重载均通过；迟到命令模拟边界保留。外部留档：`Kimi-QA-B2-00-R5-REPORT-20f637a.md`。 |
| B2-01 首页首屏与公共布局 | [`0104a2a08a7adf2a9f1e58c846c80e7217cc68fa`](https://github.com/sumorang/medwish-nuxt-shop/commit/0104a2a08a7adf2a9f1e58c846c80e7217cc68fa) | 项目负责人已签收。首屏六格 SSR/浏览器、接口隔离、导航与布局校准通过；R1 H5 三入口透明 Header 顶部/滚动/回顶与非首页、PC 大类面板均通过。全量首轮 175/177（一个 MX footer 鼠标未命中叶子及父套件，疑滚动竞态、根因未完全证实），同文件三轮 14/14，第二轮全量 177/177，GPT 接受且负责人批准签收。外部留档：`Kimi-QA-B2-01-REPORT-b03f011.md`、`Kimi-QA-B2-01-CLOSEOUT-REPORT-7cad735.md`、`Kimi-QA-B2-01-CLOSEOUT-R1-REPORT-0104a2a.md`。签收仅限首屏及公共布局，不表示首页剩余模块或真实后端联调完成。 |
| B1.6-SEO 两页专项 | `gemini@2c2e7ae` | [修复提交](https://github.com/sumorang/medwish-nuxt-shop/commit/2c2e7ae55009b014807d23739c14c9854d202951) · [页面目录](https://github.com/sumorang/medwish-nuxt-shop/tree/2c2e7ae55009b014807d23739c14c9854d202951/pages) · [业务路由注册表](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/utils/shop-navigation.ts#L104-L130)。[独立 QA 报告](https://github.com/sumorang/medwish-nuxt-shop/blob/90553bcaba9045f41689c0423a0ab2b0af8d3f0d/evidence/QA-REPORT-2c2e7ae.md)记录专项 3/3、原始 SSR 组合 12/12、默认回归 163/163，GPT 复核通过；合并前为 `600d78a`，合入版本与被测版本相同。表单仅作 Mock 验证。 |
| 早期 B1.6 | 报告记录的 `develop@1892cd7` | [原独立报告](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L179-L186)为当时的有条件通过结论。保留原始分支、版本和测试范围。 |

两页描述、关键词和结构化数据对照旧站固定版本。标题使用 Main 与 MX 各自的后缀。MX 独立域名与主站 MX 子路径的规范地址都归到 `https://www.medwish.com/mx/` 下，详见 [B1 规则](plans/B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md#L498-L510)和[站点配置](https://github.com/sumorang/medwish-nuxt-shop/blob/2c2e7ae55009b014807d23739c14c9854d202951/config/sites.ts)。

## 未结事项

| 范围 | 当前证据或待确认内容 |
|---|---|
| HYBRID-04A 商品列表 SSR | [本批范围及开关](plans/deployment/HYBRID-04A-CATALOG.md)；本地验收已签收，生产默认仍为旧站 CSR，待授权的真实分类 URL 清单、碰撞核对、真实数据视觉对照及预发布验证。 |
| HYBRID-04B 商品详情 SSR | [开发边界与验收合同](plans/deployment/HYBRID-04B-PRODUCT-DETAIL.md)；从已验收 `a6cb865` 开始，先完成公开详情与 SEO，选配、报价、收藏、加购、积分及结算等交易操作由旧站保留并验证交接。开发尚未交付候选；资讯 HYBRID-05、真实预发布门禁随后推进。 |
| 线上首屏性能与历史 17 秒 | SSR-PERF-01 已解决公共布局两组分类串行等待（未调整重试、超时或缓存策略）。真实 Java/Nginx 链路下的线上首访、TTFB、LCP 及历史约 17 秒观测根因仍待联调核查。 |
| 联调和上线 | 隔离测试未覆盖真实 Java/Nginx 后端、真实 Google Translate 脚本或生产切换。MX 独立 Host 的链接前缀与应用物理路由沿用既有规则，不扩展为新任务。相关验证和业务决策另行单列。 |
| 首页和旧 URL | 首页全部模块已签收（`cb966fa`）。旧别名 `/registration-promotion`、`/returns` 暂归旧 CSR；动态商品及资讯 URL 待对应 SSR 批次验收。HYBRID-02 只实施已签收公开页的精确网关归属；[HYBRID-03 签收](plans/deployment/HYBRID-03-HANDOFF.md) 实现双开关同源交接，默认仍 Deferred，已签收。 |
| 混合上线 | [HYBRID-02 本地网关合同](plans/deployment/HYBRID-02-LOCAL-GATEWAY.md)：精确公开页白名单、旧站 CSR/资源/API 保留、双站点测试及回滚。真实 Nginx 语法/转发、既有受保护服务、旧 PWA Service Worker、登录态、独立 MX Host 及真实预发布需继续验证；未允许生产启用。[HYBRID-03 双向交接](plans/deployment/HYBRID-03-HANDOFF.md) 已签收、HYBRID-04A 商品列表 SSR、HYBRID-04B 商品详情 SSR、HYBRID-05 资讯 SSR、HYBRID-RELEASE 预发布验收按此顺序推进。 |
| B2-01 非阻塞待办（P2） | PC 6px 滚动条、H5 Header 行高/Logo/右侧图标顺序、侧栏 flyout 激活色及 View all 圆图列、搜索框内部宽度、首页 keywords；另跟踪 SPA 滚动与点击时序测试稳定性，不阻塞 B2-02。 |
| 快照脚本维护（低） | B1-SNAPSHOT-01 已解决样本与旧站固定提交不一致问题；快照诊断与读取重复判定仍有维护风险，后续按需整理。 |

历史[业务迁移计划第 7.3 节](plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md#L495-L505)和[未决事项](plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md#L509-L525)保留作规则参考；自 2026-12-31 按负责人批准的 SSR 优先混合上线顺序推进，不再将所有 CSR 页面重写作为首期准入条件。未批准的批次继续待命。

## 逐路由跟踪

原站 74 条有效路径记录中扣除 3 个容器（空路径、`/redirect`、`/`），下列 71 条为叶子或跳转记录，11 个别名跟随主记录。根路径随首页检查。动态路径可能承接大量 URL。命名弹窗、API 和交互需在任务里另列，不用行数计算项目完成率。

阶段按既有规划归组。标为“建议”或“待定”的分组仍需确认。“未迁移”允许已有公共入口或工具函数。单项修复、整页和整批验收分别记录。历史链接指向冻结版本，后续验收在对应行补充提交及测试证据。

### B1 · 公共页面（11）

覆盖主站、MX 和 PC、H5。政策页保留历史拼写。另见 [B1.6 历史对照清单](testing/B1.6-STATIC-PAGES-LEGACY-CONTENT-PARITY-CHECKLIST.md)。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/level-rules`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L463) | — | [static/levelRules.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/levelRules.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/level-rules.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/about-medwish`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L491) | — | [static/about.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/about.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/about-medwish.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [SEO 专项验收（`2c2e7ae`）](https://github.com/sumorang/medwish-nuxt-shop/blob/90553bcaba9045f41689c0423a0ab2b0af8d3f0d/evidence/QA-REPORT-2c2e7ae.md) |
| [`/contact-us`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L498) | — | [static/contactUs.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/contactUs.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/contact-us.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [SEO 专项验收（`2c2e7ae`）](https://github.com/sumorang/medwish-nuxt-shop/blob/90553bcaba9045f41689c0423a0ab2b0af8d3f0d/evidence/QA-REPORT-2c2e7ae.md) |
| [`/return-and-refund-policy`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L505) | — | [static/returnAndRefundPolicy.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/returnAndRefundPolicy.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/return-and-refund-policy.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/privacy-policy`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L512) | — | [static/privacyPolicy.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/privacyPolicy.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/privacy-policy.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/transaction-rules`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L519) | — | [static/transactionRules.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/transactionRules.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/transaction-rules.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/certifications`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L526) | — | [static/certifications.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/certifications.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/certifications.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/shipping-policy`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L533) | — | [static/shippingPolicy.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/shippingPolicy.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/shipping-policy.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/terms-and-conditions`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L540) | — | [static/termsConditions.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/termsConditions.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/terms-and-conditions.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/pntellectual-property-policy`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L547) | — | [static/pntellectualPropertyPolicy.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/pntellectualPropertyPolicy.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/pntellectual-property-policy.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |
| [`/logistics-terms`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L558) | — | [static/logisticsTerms.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/static/logisticsTerms.vue) | 已签收 | [页面](https://github.com/sumorang/medwish-nuxt-shop/blob/528fd182dd2b98dc4c06f472a9dfb2d40df5c986/pages/logistics-terms.vue) · [B1 整体验收（`528fd18`）](#基准与证据) · [历史测试](testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md#L84-L92) |

### B2 · 首页与内容展示（7）

先复用公共布局，对照原首页的接口、图片与导航。移动端方案页归入本组为建议，需与商品模块确认。

| 原站路由 | 旧别名 | 原组件 | 当前状态 | 新站依据或后续证据 |
|---|---|---|---|---|
| [`/index`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L142) | `/registration-promotion`、`/returns` | [views/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/index.vue) | 首页全部模块已签收 | [B2-02 签收页面](https://github.com/sumorang/medwish-nuxt-shop/blob/cb966fa72d2028d4a004502961d3dd3edf7a02c0/pages/index.vue) · [基准与证据](#基准与证据)；旧别名暂保留 CSR。 |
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
| [`/product`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L646) | — | [product/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/product/index.vue) | 本地验收已签收（opt-in） | [HYBRID-04A](plans/deployment/HYBRID-04A-CATALOG.md) · [证据](#基准与证据)；图片搜索仍旧 CSR。 |
| [`/fda-product`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L664) | — | [product/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/product/index.vue) | 本地验收已签收（opt-in） | [HYBRID-04A](plans/deployment/HYBRID-04A-CATALOG.md) · [证据](#基准与证据) |
| [`/ce-product`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L681) | — | [product/index.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/product/index.vue) | 本地验收已签收（opt-in） | [HYBRID-04A](plans/deployment/HYBRID-04A-CATALOG.md) · [证据](#基准与证据) |
| [`/product-detail`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L698) | — | [product/detail.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/shop/adapt/product/detail.vue) | HYBRID-04B 开发前置核对，仍旧 CSR | [HYBRID-04B](plans/deployment/HYBRID-04B-PRODUCT-DETAIL.md) |
| [`/:pathMatch(.*)*`](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/router/index.ts#L718) | — | [views/pageResolver.vue](https://github.com/sumorang/medwish-shop/blob/10733e0af12cd3d5d6d153ae0355d40d6abd74ac/src/views/pageResolver.vue) | 批准分类路径已本地签收（opt-in），其余旧 CSR | [HYBRID-04A](plans/deployment/HYBRID-04A-CATALOG.md)；商品 slug 归 HYBRID-04B，不接管通配路径。 |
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
