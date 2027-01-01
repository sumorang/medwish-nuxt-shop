# Medwish Nuxt Shop 项目文档索引

> **用途**  本索引按用途列出协作规则、实施计划、验收证据和归档资料。当前批次、批准状态及未结事项统一查阅[迁移清单](./docs/MIGRATION.md)。
> **整理基线**  本轮以 `gemini@2c2e7ae55009b014807d23739c14c9854d202951` 的业务代码为对照。历史计划的阶段描述仅适用于成文时的版本。
> **收录范围**  以 `git ls-files "*.md"` 为准。按目录分组，编号仅用于排序。
> **维护规则**：历史方案与验收报告不删除、不改写原文；已归档至 `docs/archive/` 或属于历史轮次的报告**不得作为新任务的实施依据或当前最新结论**。

---

## 0. 按事项查找文档

日常开发分支、版本交接和独立验收流程见 [AGENTS.md](./AGENTS.md)。

| 事项 | 入口 |
|---|---|
| M3.4-0.2 / 0.3.1 工程任务结论 | [M3.4-0.2-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.2-INDEPENDENT-TEST-REPORT.md) · [M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md) |
| B1 公共布局、逐路由进度与测试证据 | [docs/MIGRATION.md](./docs/MIGRATION.md) |
| M3.3.2 部署阶段边界 | [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md) |
| HYBRID-02 SSR/CSR 混合路由与本地网关 | [HYBRID-02-LOCAL-GATEWAY.md](./docs/plans/deployment/HYBRID-02-LOCAL-GATEWAY.md) |
| HYBRID-03 双向交接 | [HYBRID-03-HANDOFF.md](./docs/plans/deployment/HYBRID-03-HANDOFF.md) |
| HYBRID-04A 商品列表 SSR | [HYBRID-04A-CATALOG.md](./docs/plans/deployment/HYBRID-04A-CATALOG.md) |
| HYBRID-04B 商品详情 SSR | [HYBRID-04B-PRODUCT-DETAIL.md](./docs/plans/deployment/HYBRID-04B-PRODUCT-DETAIL.md) |
| M3.4 后续批次准入 / 风险 / TBD-01~11 | [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) §1.5 §6 §7.2 §7.3 §8 |

---

## 1. 全部文档分类清单（按仓库实查，编号仅排序用）

### 1.1 根目录与协作入口

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 1 | [README.md](./README.md) | 项目工程说明：Node 24.24.0 / pnpm 9.15.0 版本契约、目录结构、本地启动、Linux `.output` 部署、多站点/设备/API/SEO 机制与文档入口 | **现行依据**（工程与开发规范） | 全阶段 | **必须引用**：环境与日常开发入口，不改写既有技术规范 |
| 2 | [PROJECT-DOCUMENT-INDEX.md](./PROJECT-DOCUMENT-INDEX.md) | 项目文档索引（本文件）：逐份核查 Git 跟踪 Markdown 的用途、效力与适用阶段 | **现行依据**（文档导航） | 全阶段（本轮文档治理更新） | **引用**：判断文件效力；进度一律看 [docs/MIGRATION.md](./docs/MIGRATION.md) |
| 3 | [AGENTS.md](./AGENTS.md) | AI 协作规则入口：一次只执行一项任务、开发与独测分离、旧站只读、交付边界与交接五项 | **现行依据**（协作规则） | 全阶段（本轮新增） | **必须引用**：开始任务前先读 |
| 4 | [docs/MIGRATION.md](./docs/MIGRATION.md) | SSR 迁移唯一进度表：基准与证据、未结事项、旧路由及其别名、组件和迁移状态 | **现行依据**（唯一进度表） | 全阶段（本轮新增） | **必须引用**：核对批次状态、路由与证据 |

### 1.2 `docs/architecture/seo/`

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 5 | [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./docs/architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) | **M3 SEO 唯一最终批准方案**：Title 后缀、Canonical、12 类 Head 契约、双层 Robots（HTML `noindex` + `robots.txt` 不屏蔽私有页）、`useSiteSeo` / `error.vue` 边界 | **现行依据**（唯一现行 SEO 批准方案，已落地） | M3 / M3.1 ~ M3.3.1 | **必须引用**：所有业务页面 SEO 接入的唯一依据 |

### 1.3 `docs/plans/`

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 6 | [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) | M3.4 业务迁移总规划：旧 `shop` 181 视图/74 路由/28 处 `exNation`/9 Store 审计、F3 与私有路径规则、登录态候选链路、风险登记册、§7.2 框架整体验收门禁、§7.3 A~F 业务组路线图与 TBD-01~11 | **执行计划**（阶段规划与准入条件） | M3.4 | **必须引用**：评估业务迁移与后续批次准入前必读；未获批准不得据此直接编码 |
| 7 | [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md) | Linux `.output` 自包含部署、systemd、Nginx 与 Stage A/B/C 总体验收方案 | **执行计划 / 部署边界依据**（按阶段核对部署要求） | M3.3.2 | **必须引用**：部署、Nginx 与 Stage C 边界依据（仓库无独立 Stage C Cutover 文件） |
| 38 | [HYBRID-02-LOCAL-GATEWAY.md](./docs/plans/deployment/HYBRID-02-LOCAL-GATEWAY.md) | 混合路由归属、本地网关、Nginx 样板、回滚、独立测试和真实部署边界 | **当前技术合同**（本地已签收，真实 Nginx 待验证，非生产配置） | HYBRID-02 | **必须引用**：混合分流与后续交接前核对 |
| 39 | [HYBRID-03-HANDOFF.md](./docs/plans/deployment/HYBRID-03-HANDOFF.md) | 双向交接、旧站隔离补丁、登录态、Service Worker 与回滚 | **已签收合同**（预发布门禁仍在） | HYBRID-03 | **必须引用**：交接验收与预发布 |
| 40 | [HYBRID-04A-CATALOG.md](./docs/plans/deployment/HYBRID-04A-CATALOG.md) | 商品列表、文字搜索、分类归属、开关与验收边界 | 本地验收已签收、预发布待验证 | HYBRID-04A | 必须引用；默认仍关闭 |
| 41 | [HYBRID-04B-PRODUCT-DETAIL.md](./docs/plans/deployment/HYBRID-04B-PRODUCT-DETAIL.md) | 商品详情公开读取、SEO、精准路由归属及保留交易交接 | 当前开发边界；尚无实现候选 | HYBRID-04B | 必须引用，未启用生产 |

### 1.4 `docs/plans/` · B1 公开布局与 11 页计划

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 8 | [B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md](./docs/plans/B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md) | B1 批次历史实施计划：公共布局、11 个公开静态页逐页规则（Title 后缀、Description、JSON-LD、Canonical/Robots）、Google Translate 兼容、导航与降级策略、验收矩阵 | **历史审计 / 规则追溯**（B1 已签收） | B1（B1.1 ~ B1.6） | **历史审计与规则追溯**：核对既有布局与静态页设计依据；当前签收及后续技术验收结论以[迁移清单](./docs/MIGRATION.md)为准 |

### 1.5 `docs/testing/`

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 9 | [TEST-REPORT.md](./docs/testing/TEST-REPORT.md) | `tests/run-all.mjs` 自动化套件结构与 M3.3.1 历史执行实测记录（不拆分、不删减历史内容） | **验收证据 / 测试参考**（历史轮次记录；最新基线以各轮独立报告为准） | M3.3 ~ M3.3.1 | **引用**：新增测试须登记并接入 `run-all.mjs` |
| 10 | [B1.1-LAYOUT-SSR-TEST-REPORT.md](./docs/testing/B1.1-LAYOUT-SSR-TEST-REPORT.md) | B1.1 公共布局 SSR 测试报告（布局首屏、导航、双异步请求） | **验收证据**（历史轮次：B1.1） | B1.1 | **审计参考**：追溯 B1.1 当时证据 |
| 11 | [B1.2-POLICY-PAGES-SSR-TEST-REPORT.md](./docs/testing/B1.2-POLICY-PAGES-SSR-TEST-REPORT.md) | B1.2 七个纯文本政策页 SSR/SEO 测试报告 | **验收证据**（历史轮次：B1.2） | B1.2 | **审计参考**：追溯 B1.2 当时证据 |
| 12 | [B1.3-CERTIFICATIONS-LEVEL-RULES-TEST-REPORT.md](./docs/testing/B1.3-CERTIFICATIONS-LEVEL-RULES-TEST-REPORT.md) | B1.3 Certifications / Level Rules 两页测试报告 | **验收证据**（历史轮次：B1.3） | B1.3 | **审计参考**：追溯 B1.3 当时证据 |
| 13 | [B1.4-ABOUT-CONTACT-TEST-REPORT.md](./docs/testing/B1.4-ABOUT-CONTACT-TEST-REPORT.md) | B1.4 About / Contact 两页功能与 SSR 测试报告 | **验收证据**（历史轮次：B1.4） | B1.4 | **审计参考**：追溯 B1.4 当时证据 |
| 14 | [B1.5-CATEGORY-CURRENCY-GOOGLE-TRANSLATE-TEST-REPORT.md](./docs/testing/B1.5-CATEGORY-CURRENCY-GOOGLE-TRANSLATE-TEST-REPORT.md) | B1.5 分类导航、币种与 Google Translate 测试报告 | **验收证据**（历史轮次：B1.5） | B1.5 | **审计参考**：追溯 B1.5 当时证据 |
| 15 | [B1.6-FULL-REGRESSION-TEST-REPORT.md](./docs/testing/B1.6-FULL-REGRESSION-TEST-REPORT.md) | B1.6 全量回归测试报告 | **验收证据**（历史轮次：B1.6 回归） | B1.6 | **审计参考**：追溯 B1.6 回归当时证据 |
| 16 | [B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md](./docs/testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md) | 早期 B1.6 独立测试记录（仅代表 `develop@1892cd7` 轮次的历史记录） | **验收证据**（历史结论为当时有条件通过） | B1.6（`develop@1892cd7`） | **审计参考**：仅作历史留档；B1 正式签收、SEO 专项与旧站快照后续结论统一查阅[迁移清单](./docs/MIGRATION.md) |
| 17 | [B1.6-STATIC-PAGES-LEGACY-CONTENT-PARITY-CHECKLIST.md](./docs/testing/B1.6-STATIC-PAGES-LEGACY-CONTENT-PARITY-CHECKLIST.md) | B1.6 静态页旧站内容一致性对照清单 | **验收证据 / 对照清单**（历史比对记录） | B1.6 | **审计参考**：静态页内容比对追溯；快照校准及后续结论统一查阅[迁移清单](./docs/MIGRATION.md) |
| 18 | [M3.4.1-INDEPENDENT-ACCEPTANCE-REPORT.md](./docs/testing/M3.4.1-INDEPENDENT-ACCEPTANCE-REPORT.md) | M3.4.1 阶段独立验收报告 | **验收证据**（历史轮次：M3.4.1） | M3.4.1 | **审计参考**：追溯 M3.4.1 当时验收结论 |

### 1.6 `docs/acceptance/M3.3/`

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 19 | [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./docs/acceptance/M3.3/M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) | M3.3 + M3.3.1 验收状态基准：请求级 `logicalPath` 与 `requestBasePath` 解耦、SPA/SSR 不变量、40 路并发口径 | **验收证据**（代码 `c7328e2` / `074b3de`，归档 `5988554`） | M3.3 / M3.3.1 | **必须引用**：改动多站点路由、站点上下文前必读 |

### 1.7 `docs/acceptance/M3.3.1/`

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 20 | [M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md](./docs/acceptance/M3.3.1/M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md) | MX 独立域名逻辑路径归一化修复方案（解耦入口前缀与物理路由前缀） | **验收证据**（已实施，Commit `074b3de`） | M3.3.1 | **参考**：理解 MX `/mx/` 逻辑路径修复背景，勿重复实施 |

### 1.8 `docs/acceptance/M3.3.2/`

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 21 | [M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md) | WSL2 隔离环境 Linux `.output` 独立运行与本地隔离 Nginx/Mock 上游 15/15 验收（含 `NGX-HOST-01` 修复） | **验收证据**（`03b640d`、`923f6b9`；**非**公网生产/staging 切换，未接真实 Java 后端） | M3.3.2 Stage A / A.1 | **引用**：Linux 部署与 Nginx 代理头缺陷取证参考 |
| 22 | [M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md) | Node 24.24.0 版本契约统一与干净目录 `typecheck`/`build`/`test:site` 80/80 验证 | **验收证据**（`4cfa5fa`、`60502d2`；**非** Linux/Nginx/Chromium 14/14 部署验收） | M3.3.2 Stage B | **引用**：Node/pnpm 版本契约依据 |
| 23 | [M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md) | Kimi 3 对 Stage B 的独立黑盒复测：**PASS WITH LIMITATIONS**（80/80 通过；Node 26 拒绝未执行；指出 `.npmrc` 未持久化 `engine-strict=true`） | **验收证据**（入库 `e447646`） | M3.3.2 Stage B | **引用**：了解 Stage B 验证边界与 `.npmrc` 遗留项（R-06） |

### 1.9 `docs/acceptance/M3.4/`

> **阅读顺序与效力区分**：前两份为 **M3.4-0.1 / 0.1.1 规划阶段的历史独立审查报告**；后两份为 **M3.4-0.2 与 M3.4-0.3.1 工程任务的独立测试报告（结论均为 PASS）**。不同轮次报告完整保留了审查意见、修订与独立复测过程，旧报告中的限制项不得被误读为当前仍未修复，也不得将旧报告标为当前最新结论。

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 / Commit | 后续开发是否引用 |
|---|---|---|---|---|---|
| 24 | [M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md](./docs/acceptance/M3.4/M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md) | Kimi 3 对 M3.4-0.1 迁移规划的独立审查：提出 I-01（`PRIVATE_FIRST_SEGMENTS` 失实）、I-02（索引计数）及 11 项 P2 细节；总体 **PASS WITH LIMITATIONS** | **历史审查报告**（问题已在 `43921bd`/`33db6fd`/`f050357` 修订，以最终复核与现行计划为准） | M3.4-0.1（审查 `7b65fdc`） | **审计参考**：追溯规划修订依据；不单独作为当前实施结论 |
| 25 | [M3.4-0.1.1-FINAL-INDEPENDENT-REVIEW-REPORT.md](./docs/acceptance/M3.4/M3.4-0.1.1-FINAL-INDEPENDENT-REVIEW-REPORT.md) | Kimi 3 对 M3.4-0.1.1 的最终独立复核：确认 I-01/I-02 及 10 项 P2 已纠正，残留 1 处轻微路径错误（§6 `shop/track.ts` → `src/api/track.ts`）；**PASS WITH LIMITATIONS** | **历史审查报告**（最终复核；§6 残留路径错误已在 `f050357` 及本轮计划中修正） | M3.4-0.1.1（复核 `33db6fd`） | **审计参考**：追溯 P2 修订闭环与 `track.ts` 勘误来源 |
| 26 | [M3.4-0.2-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.2-INDEPENDENT-TEST-REPORT.md) | Kimi 3 对 F3 `//mx/` 修复的独立黑盒 + 源码测试：62/62 边界断言、单测 9/9、`build`、`test:site` **83/83**、`typecheck` 全绿；**PASS** | **独立测试报告（PASS）**：M3.4-0.2 有效结论 | M3.4-0.2（`8e394b1aaaea628a2ef978379caef2f4408c9af1`） | **必须引用**：F3 路径修复完成状态与测试基线（83 项）依据 |
| 27 | [M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md) | Kimi 3 对 `vue-tsc` SFC 类型门禁的独立测试：干净安装、`typecheck`（含变异实证）、`build`、`test:site` **83/83** 全通过；**PASS**（记录 L1 低风险提示） | **独立测试报告（PASS）**：M3.4-0.3.1 有效结论 | M3.4-0.3.1（`b94df3822e66b780e38e2586cb721cc3db8f4e14`） | **必须引用**：SFC 类型检查门禁与 83 项测试基线依据 |

### 1.10 `docs/archive/plans/`（仅历史审计）

#### A. `docs/archive/plans/M3-SEO/`

> **归档声明**：以下 M3 SEO 历史方案**仅用于历史审计**，文件名与内容保持不变。后续 SEO 开发一律以 [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./docs/architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) 为准。

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 28 | [M3-SEO-IMPLEMENTATION-PLAN.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN.md) | M3 SEO 初稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 29 | [M3-SEO-IMPLEMENTATION-PLAN-REVISED.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-REVISED.md) | M3 SEO 第 1 次修订稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 30 | [M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md) | M3 SEO 第 2 次修订稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 31 | [M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md) | M3 SEO 第 3 次修订稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 32 | [M3-SEO-IMPLEMENTATION-PLAN-FINAL.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-FINAL.md) | M3 SEO 终审前定稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 33 | [M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md) | M3 SEO 早期批准版（基线 `ff98386`） | **历史归档**（仅审计；唯一现行版本为 `-FINAL-APPROVED`） | M3 方案演进 | **否**（冲突时以 `FINAL-APPROVED` 为准） |

#### B. `docs/archive/plans/M3.3-SPA-SEO/`

> **归档声明**：SPA SEO 测试已落地于 `tests/seo-spa.test.mjs` 并在 `c7328e2` 验收。以下均为**历史方案**，不再作为新任务的实施依据。

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 34 | [M3.3-SPA-SEO-TEST-PLAN.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN.md) | M3.3 SPA SEO 浏览器测试初稿 | **历史归档**（仅审计） | M3.3 测试方案演进 | **否** |
| 35 | [M3.3-SPA-SEO-TEST-PLAN-REVISED.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN-REVISED.md) | M3.3 SPA SEO 测试方案修订稿 | **历史归档**（仅审计） | M3.3 测试方案演进 | **否** |
| 36 | [M3.3-SPA-SEO-TEST-PLAN-FINAL.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN-FINAL.md) | M3.3 SPA SEO 测试方案终稿（提交批准用） | **历史归档**（仅审计） | M3.3 测试方案演进 | **否** |
| 37 | [M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md) | M3.3 SPA SEO 测试批准候选稿（基线 `477dc28`） | **历史归档**（仅审计；实际已在 `c7328e2` 落地） | M3.3 测试方案演进 | **否** |

---

## 2. 历史资料处理边界（不纳入仓库）

以下资料虽已在历史协作中提供给 ChatGPT 或存在于本地其他目录，但**不属于整理基线 `gemini@2c2e7ae` 已跟踪文件**，**不新增、不删除、不修改**，文件名带 `(1)`、`(2)`、`(3)` 的历史副本同样不在范围内：

- `PHASE2-AUDIT.md`、`SSR-RISK-LIST.md`、`ROUTE-MIGRATION-MAP.md`
- `MIGRATION-ROADMAP`、`MULTI-SITE-RISK`、`MULTI-SITE-ARCHITECTURE` / `MULTI-SITE-PLAN`、`MULTI-SITE-API-EXNATION-MAP` 的历史副本
- `MULTI-SITE-DECISION-RECORD.md`、早期 `shop-nuxt` 迁移审计报告等

以下文件未在整理基线中收录，查阅时可参考对应的替代依据。

| 文件名 | 核实结果 | 现行替代依据 |
|---|---|---|
| `M3.3.2-STAGE-C-CUTOVER-PLAN.md` | 当前分支未收录 | [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md)（Stage C 执行前须另行编制 Cutover 清单并报批） |
| `M3.1-ARCHITECTURE-REVISION-PLAN.md` | 当前分支未收录 | 实际源码（`server/middleware/site.ts`、`utils/site.ts`、`types/site.ts`）及 [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./docs/acceptance/M3.3/M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) |
| `M3-MX-DUAL-SITE-PLAN.md` | 当前分支未收录 | `config/sites.ts`、`config/mx-routes.ts`、[M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md](./docs/acceptance/M3.3.1/M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md) 及 [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) |

---

## 3. 后续开发任务“看哪份文件”速查（按用途查找）

先按任务类型查找下列依据。文档内的历史结论按各自测试提交和范围解读。

1. **开始任何新任务**：先读 [AGENTS.md](./AGENTS.md)（协作规则），再读本索引确认文件效力；批次状态以 [docs/MIGRATION.md](./docs/MIGRATION.md) 为准。
2. **评估 M3.4 后续批次启动条件 / 查风险与 TBD**：读 [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) §1.5、§6、§7.2、§7.3、§8。批次是否获准启动以迁移清单为准。
3. **核对 B1 批次状态与逐路由进度**：读 [docs/MIGRATION.md](./docs/MIGRATION.md)；B1 实施细节对照 [B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md](./docs/plans/B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md)，各 B1.x 轮次证据见 `docs/testing/` 各报告。
4. **做 SEO / 私有页面 `noindex`**：只读唯一现行方案 [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./docs/architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) + `utils/site.ts` 的 `PRIVATE_FIRST_SEGMENTS`；`docs/archive/plans/M3-SEO/` 下的旧稿仅作审计。
5. **改多站点路由 / 路径拼接**：读 [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./docs/acceptance/M3.3/M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) + `composables/useSitePath.ts` + [M3.4-0.2-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.2-INDEPENDENT-TEST-REPORT.md)；所有站内跳转必须使用 `sitePath()`。
6. **部署 / Nginx / Stage C**：读 [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md)、[M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md)；隔离环境验收**不等于**生产上线验收，Stage C 须单独报批。
7. **跑测试、检查类型和记录验收**  读 [TEST-REPORT.md](./docs/testing/TEST-REPORT.md) 和 [AGENTS.md](./AGENTS.md)。`typecheck` 须依次通过 `tsc --noEmit` 和 `vue-tsc --noEmit`。写操作只用 Mock 或获准的隔离环境，禁止向线上后端发起写测试。
