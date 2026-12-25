# Medwish Nuxt Shop 项目文档索引

> **用途**：本文件是文档导航入口，用于快速判断“当前应该看哪份文件、哪份仅作历史审计”。当前批次、待办和证据以 [docs/MIGRATION.md](./docs/MIGRATION.md) 为唯一进度表，本索引不维护另一套进度。
> **代码与整理基线**：本轮文档整理基线为 `gemini@2c2e7ae55009b014807d23739c14c9854d202951`（B1.6-SEO 修复快进合入后的最新开发基准）。
> **收录范围**：经 `git ls-files "*.md"` 逐份核查，本基线上 Git 已跟踪 **35 份 Markdown 文档（含本索引自身）**：原有 33 份 + 本轮新增 [AGENTS.md](./AGENTS.md) 与 [docs/MIGRATION.md](./docs/MIGRATION.md)；正文不硬编码总数，以仓库实查为准。
> **维护规则**：历史方案与验收报告不删除、不改写原文；已归档至 `docs/archive/` 或属于历史轮次的报告**不得作为新任务的实施依据或当前最新结论**。

---

## 0. 当前关键状态与边界速览

| 事项 | 当前真实状态 | 依据 / 入口 |
|---|---|---|
| **M3.4-0.2**（F3 `//mx/` 路径修复） | **已完成**：Commit `8e394b1aaaea628a2ef978379caef2f4408c9af1`；Kimi 3 独立测试 **PASS**，`test:site` **83/83** 通过 | [M3.4-0.2-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.2-INDEPENDENT-TEST-REPORT.md) |
| **M3.4-0.3.1**（Vue SFC 类型检查门禁） | **已完成**：Commit `b94df3822e66b780e38e2586cb721cc3db8f4e14`；新增 `vue-tsc@2.2.12`，`typecheck` 为 `tsc --noEmit && vue-tsc --noEmit`；Kimi 3 独立测试 **PASS**，`typecheck`、`build`、`test:site`（83/83）均通过 | [M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md) |
| **B1 前置强制门禁** | **Nuxt SSR 框架整体质量验收已按流程完成**：B1.1–B1.6 分批实施并经独立测试；About/Contact 两页 B1.6-SEO 修复已独立验收并快进合入 `gemini@2c2e7ae`。**B1 整批尚未最终签收**，验收证据与逐页状态见 [docs/MIGRATION.md](./docs/MIGRATION.md) | [docs/testing/](./docs/testing/) 各 B1.x 报告 · [docs/plans/B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md](./docs/plans/B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md) |
| **M3.4-B1**（共享公共布局 + 11 个公开静态页） | **已实施，待整批签收**：11 个公开静态页全部有实现；首页仍为占位；B2 未启动 | [docs/MIGRATION.md](./docs/MIGRATION.md) |
| **M3.3.2 Stage A / A.1 / B / C** | **Stage A / A.1 与 Stage B 已完成**（仅限隔离环境/版本契约报告声明范围）；**Stage C 尚未执行**，未获生产切换批准 | [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md) |
| **TBD-01 ~ TBD-11** | 保持真实待确认状态，未经项目负责人/后端确认不得擅自决策 | [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) §8 |

---

## 1. 全部文档分类清单（按仓库实查，编号仅排序用）

### 1.1 根目录与协作入口（4 份）

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 1 | [README.md](./README.md) | 项目工程说明：Node 24.24.0 / pnpm 9.15.0 版本契约、目录结构、本地启动、Linux `.output` 部署、多站点/设备/API/SEO 机制与文档入口 | **现行依据**（工程与开发规范） | 全阶段 | **必须引用**：环境与日常开发入口，不改写既有技术规范 |
| 2 | [PROJECT-DOCUMENT-INDEX.md](./PROJECT-DOCUMENT-INDEX.md) | 项目文档索引（本文件）：逐份核查 Git 跟踪 Markdown 的用途、效力与适用阶段 | **现行依据**（文档导航） | 全阶段（本轮文档治理更新） | **引用**：判断文件效力；进度一律看 [docs/MIGRATION.md](./docs/MIGRATION.md) |
| 3 | [AGENTS.md](./AGENTS.md) | AI 协作规则入口：一次只执行一项任务、开发与独测分离、旧站只读、交付边界与交接五项 | **现行依据**（协作规则） | 全阶段（本轮新增） | **必须引用**：开始任务前先读 |
| 4 | [docs/MIGRATION.md](./docs/MIGRATION.md) | SSR 迁移唯一进度表：基准与证据、未结事项、74 条旧路由逐条跟踪（71 叶子 + 11 别名） | **现行依据**（唯一进度表） | 全阶段（本轮新增） | **必须引用**：核对批次状态、路由与证据 |

### 1.2 `docs/architecture/seo/`（1 份）

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 5 | [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./docs/architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) | **M3 SEO 唯一最终批准方案**：Title 后缀、Canonical、12 类 Head 契约、双层 Robots（HTML `noindex` + `robots.txt` 不屏蔽私有页）、`useSiteSeo` / `error.vue` 边界 | **现行依据**（唯一现行 SEO 批准方案，已落地） | M3 / M3.1 ~ M3.3.1 | **必须引用**：所有业务页面 SEO 接入的唯一依据 |

### 1.3 `docs/plans/`（2 份）

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 6 | [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) | M3.4 业务迁移总规划：旧 `shop` 181 视图/74 路由/28 处 `exNation`/9 Store 审计、F3 与私有路径规则、登录态候选链路、风险登记册、§7.2 框架整体验收门禁、§7.3 A~F 业务组路线图与 TBD-01~11 | **执行计划**（0.2/0.3.1 已完成、B1 已实施待签收；后续批次未获准启动） | M3.4 | **必须引用**：评估业务迁移与后续批次准入前必读；未获批准不得据此直接编码 |
| 7 | [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md) | Linux `.output` 自包含部署、systemd、Nginx 与 Stage A/B/C 总体验收方案 | **执行计划 / 部署边界依据**（Stage A/A.1 与 B 已完成；**Stage C 未执行**） | M3.3.2 | **必须引用**：部署、Nginx 与 Stage C 边界依据（仓库无独立 Stage C Cutover 文件） |

### 1.4 `docs/plans/` · B1 公开布局与 11 页计划（1 份）

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 8 | [B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md](./docs/plans/B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md) | B1 批次实施计划：公共布局、11 个公开静态页逐页规则（Title 后缀、Description、JSON-LD、Canonical/Robots）、Google Translate 兼容、导航与降级策略、验收矩阵 | **实施计划（B1 阶段适用）**：B1.1–B1.6 已按此实施；其中 SEO 全局规则段落为现行依据 | B1（B1.1 ~ B1.6，当前基准 `gemini@2c2e7ae`） | **必须引用**：B1 收尾、复核静态页 SEO 与布局行为时对照；批次完成后转为历史审计 |

### 1.5 `docs/testing/`（9 份）

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 9 | [TEST-REPORT.md](./docs/testing/TEST-REPORT.md) | `tests/run-all.mjs` 自动化套件结构与 M3.3.1 历史执行实测记录（不拆分、不删减历史内容） | **验收证据 / 测试参考**（历史轮次记录；最新基线以各轮独立报告为准） | M3.3 ~ M3.3.1 | **引用**：新增测试须登记并接入 `run-all.mjs` |
| 10 | [B1.1-LAYOUT-SSR-TEST-REPORT.md](./docs/testing/B1.1-LAYOUT-SSR-TEST-REPORT.md) | B1.1 公共布局 SSR 测试报告（布局首屏、导航、双异步请求） | **验收证据**（历史轮次：B1.1） | B1.1 | **审计参考**：追溯 B1.1 当时证据 |
| 11 | [B1.2-POLICY-PAGES-SSR-TEST-REPORT.md](./docs/testing/B1.2-POLICY-PAGES-SSR-TEST-REPORT.md) | B1.2 七个纯文本政策页 SSR/SEO 测试报告 | **验收证据**（历史轮次：B1.2） | B1.2 | **审计参考**：追溯 B1.2 当时证据 |
| 12 | [B1.3-CERTIFICATIONS-LEVEL-RULES-TEST-REPORT.md](./docs/testing/B1.3-CERTIFICATIONS-LEVEL-RULES-TEST-REPORT.md) | B1.3 Certifications / Level Rules 两页测试报告 | **验收证据**（历史轮次：B1.3） | B1.3 | **审计参考**：追溯 B1.3 当时证据 |
| 13 | [B1.4-ABOUT-CONTACT-TEST-REPORT.md](./docs/testing/B1.4-ABOUT-CONTACT-TEST-REPORT.md) | B1.4 About / Contact 两页功能与 SSR 测试报告 | **验收证据**（历史轮次：B1.4） | B1.4 | **审计参考**：追溯 B1.4 当时证据 |
| 14 | [B1.5-CATEGORY-CURRENCY-GOOGLE-TRANSLATE-TEST-REPORT.md](./docs/testing/B1.5-CATEGORY-CURRENCY-GOOGLE-TRANSLATE-TEST-REPORT.md) | B1.5 分类导航、币种与 Google Translate 测试报告 | **验收证据**（历史轮次：B1.5） | B1.5 | **审计参考**：追溯 B1.5 当时证据 |
| 15 | [B1.6-FULL-REGRESSION-TEST-REPORT.md](./docs/testing/B1.6-FULL-REGRESSION-TEST-REPORT.md) | B1.6 全量回归测试报告 | **验收证据**（历史轮次：B1.6 回归） | B1.6 | **审计参考**：追溯 B1.6 回归当时证据 |
| 16 | [B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md](./docs/testing/B1.6-KIMI3-INDEPENDENT-TEST-REPORT.md) | Kimi 3 对 B1.6 的独立测试报告：冻结基线 `develop@1892cd7`，`typecheck`/`build`/`test:site` 163/163 一次通过，结论**有条件通过**（§十一；旧站快照 4 项指纹断言待裁定） | **验收证据**（历史轮次：B1.6 独立测试；本轮 B1.6-SEO 修复后其有条件结论已被 [QA-REPORT-2c2e7ae](https://github.com/sumorang/medwish-nuxt-shop/blob/90553bcaba9045f41689c0423a0ab2b0af8d3f0d/evidence/QA-REPORT-2c2e7ae.md) 的两页验收结论替代） | B1.6（基线 `1892cd7`） | **审计参考**：追溯当时证据与快照指纹问题来源 |
| 17 | [B1.6-STATIC-PAGES-LEGACY-CONTENT-PARITY-CHECKLIST.md](./docs/testing/B1.6-STATIC-PAGES-LEGACY-CONTENT-PARITY-CHECKLIST.md) | B1.6 静态页旧站内容一致性对照清单 | **验收证据 / 对照清单**（B1.6 内容比对依据） | B1.6 | **引用**：静态页内容比对与快照指纹问题核对 |
| 18 | [M3.4.1-INDEPENDENT-ACCEPTANCE-REPORT.md](./docs/testing/M3.4.1-INDEPENDENT-ACCEPTANCE-REPORT.md) | M3.4.1 阶段独立验收报告 | **验收证据**（历史轮次：M3.4.1） | M3.4.1 | **审计参考**：追溯 M3.4.1 当时验收结论 |

### 1.6 `docs/acceptance/M3.3/`（1 份）

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 19 | [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./docs/acceptance/M3.3/M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) | M3.3 + M3.3.1 验收状态基准：请求级 `logicalPath` 与 `requestBasePath` 解耦、SPA/SSR 不变量、40 路并发口径 | **验收证据**（代码 `c7328e2` / `074b3de`，归档 `5988554`） | M3.3 / M3.3.1 | **必须引用**：改动多站点路由、站点上下文前必读 |

### 1.7 `docs/acceptance/M3.3.1/`（1 份）

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 20 | [M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md](./docs/acceptance/M3.3.1/M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md) | MX 独立域名逻辑路径归一化修复方案（解耦入口前缀与物理路由前缀） | **验收证据**（已实施，Commit `074b3de`） | M3.3.1 | **参考**：理解 MX `/mx/` 逻辑路径修复背景，勿重复实施 |

### 1.8 `docs/acceptance/M3.3.2/`（3 份）

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 21 | [M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md) | WSL2 隔离环境 Linux `.output` 独立运行与本地隔离 Nginx/Mock 上游 15/15 验收（含 `NGX-HOST-01` 修复） | **验收证据**（`03b640d`、`923f6b9`；**非**公网生产/staging 切换，未接真实 Java 后端） | M3.3.2 Stage A / A.1 | **引用**：Linux 部署与 Nginx 代理头缺陷取证参考 |
| 22 | [M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md) | Node 24.24.0 版本契约统一与干净目录 `typecheck`/`build`/`test:site` 80/80 验证 | **验收证据**（`4cfa5fa`、`60502d2`；**非** Linux/Nginx/Chromium 14/14 部署验收） | M3.3.2 Stage B | **引用**：Node/pnpm 版本契约依据 |
| 23 | [M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md) | Kimi 3 对 Stage B 的独立黑盒复测：**PASS WITH LIMITATIONS**（80/80 通过；Node 26 拒绝未执行；指出 `.npmrc` 未持久化 `engine-strict=true`） | **验收证据**（入库 `e447646`） | M3.3.2 Stage B | **引用**：了解 Stage B 验证边界与 `.npmrc` 遗留项（R-06） |

### 1.9 `docs/acceptance/M3.4/`（4 份）

> **阅读顺序与效力区分**：前两份为 **M3.4-0.1 / 0.1.1 规划阶段的历史独立审查报告**；后两份为 **M3.4-0.2 与 M3.4-0.3.1 工程任务的独立测试报告（结论均为 PASS）**。不同轮次报告完整保留了审查意见、修订与独立复测过程，旧报告中的限制项不得被误读为当前仍未修复，也不得将旧报告标为当前最新结论。

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 / Commit | 后续开发是否引用 |
|---|---|---|---|---|---|
| 24 | [M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md](./docs/acceptance/M3.4/M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md) | Kimi 3 对 M3.4-0.1 迁移规划的独立审查：提出 I-01（`PRIVATE_FIRST_SEGMENTS` 失实）、I-02（索引计数）及 11 项 P2 细节；总体 **PASS WITH LIMITATIONS** | **历史审查报告**（问题已在 `43921bd`/`33db6fd`/`f050357` 修订，以最终复核与现行计划为准） | M3.4-0.1（审查 `7b65fdc`） | **审计参考**：追溯规划修订依据；不单独作为当前实施结论 |
| 25 | [M3.4-0.1.1-FINAL-INDEPENDENT-REVIEW-REPORT.md](./docs/acceptance/M3.4/M3.4-0.1.1-FINAL-INDEPENDENT-REVIEW-REPORT.md) | Kimi 3 对 M3.4-0.1.1 的最终独立复核：确认 I-01/I-02 及 10 项 P2 已纠正，残留 1 处轻微路径错误（§6 `shop/track.ts` → `src/api/track.ts`）；**PASS WITH LIMITATIONS** | **历史审查报告**（最终复核；§6 残留路径错误已在 `f050357` 及本轮计划中修正） | M3.4-0.1.1（复核 `33db6fd`） | **审计参考**：追溯 P2 修订闭环与 `track.ts` 勘误来源 |
| 26 | [M3.4-0.2-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.2-INDEPENDENT-TEST-REPORT.md) | Kimi 3 对 F3 `//mx/` 修复的独立黑盒 + 源码测试：62/62 边界断言、单测 9/9、`build`、`test:site` **83/83**、`typecheck` 全绿；**PASS** | **独立测试报告（PASS）**：M3.4-0.2 有效结论 | M3.4-0.2（`8e394b1aaaea628a2ef978379caef2f4408c9af1`） | **必须引用**：F3 路径修复完成状态与测试基线（83 项）依据 |
| 27 | [M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md) | Kimi 3 对 `vue-tsc` SFC 类型门禁的独立测试：干净安装、`typecheck`（含变异实证）、`build`、`test:site` **83/83** 全通过；**PASS**（记录 L1 低风险提示） | **独立测试报告（PASS）**：M3.4-0.3.1 有效结论 | M3.4-0.3.1（`b94df3822e66b780e38e2586cb721cc3db8f4e14`） | **必须引用**：SFC 类型检查门禁与 83 项测试基线依据 |

### 1.10 `docs/archive/plans/`（10 份，仅历史审计，禁止作为新任务实施依据）

#### A. `docs/archive/plans/M3-SEO/`（6 份）

> **归档声明**：以下 6 份 M3 SEO 方案历史版本**仅用于历史审计**，文件名与内容保持不变。后续 SEO 开发一律以 [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./docs/architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) 为准。

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 28 | [M3-SEO-IMPLEMENTATION-PLAN.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN.md) | M3 SEO 初稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 29 | [M3-SEO-IMPLEMENTATION-PLAN-REVISED.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-REVISED.md) | M3 SEO 第 1 次修订稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 30 | [M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md) | M3 SEO 第 2 次修订稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 31 | [M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md) | M3 SEO 第 3 次修订稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 32 | [M3-SEO-IMPLEMENTATION-PLAN-FINAL.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-FINAL.md) | M3 SEO 终审前定稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 33 | [M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md) | M3 SEO 早期批准版（基线 `ff98386`） | **历史归档**（仅审计；唯一现行版本为 `-FINAL-APPROVED`） | M3 方案演进 | **否**（冲突时以 `FINAL-APPROVED` 为准） |

#### B. `docs/archive/plans/M3.3-SPA-SEO/`（4 份）

> **归档声明**：SPA SEO 测试已落地于 `tests/seo-spa.test.mjs` 并在 `c7328e2` 验收。以下 4 份均为**历史方案**，不再作为新任务的实施依据。

| # | 文档 | 文档用途 | 当前效力 | 适用阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 34 | [M3.3-SPA-SEO-TEST-PLAN.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN.md) | M3.3 SPA SEO 浏览器测试初稿 | **历史归档**（仅审计） | M3.3 测试方案演进 | **否** |
| 35 | [M3.3-SPA-SEO-TEST-PLAN-REVISED.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN-REVISED.md) | M3.3 SPA SEO 测试方案修订稿 | **历史归档**（仅审计） | M3.3 测试方案演进 | **否** |
| 36 | [M3.3-SPA-SEO-TEST-PLAN-FINAL.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN-FINAL.md) | M3.3 SPA SEO 测试方案终稿（提交批准用） | **历史归档**（仅审计） | M3.3 测试方案演进 | **否** |
| 37 | [M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md) | M3.3 SPA SEO 测试批准候选稿（基线 `477dc28`） | **历史归档**（仅审计；实际已在 `c7328e2` 落地） | M3.3 测试方案演进 | **否** |

> **数量校验**：根目录与协作入口 4 + `architecture/seo` 1 + `plans`（含 B1 计划）3 + `testing` 9 + `acceptance/M3.3` 1 + `acceptance/M3.3.1` 1 + `acceptance/M3.3.2` 3 + `acceptance/M3.4` 4 + `archive/plans/M3-SEO` 6 + `archive/plans/M3.3-SPA-SEO` 4 = **36 份**。以 `git ls-files "*.md"` 实查为准，正文不硬编码总数。

---

## 2. 历史资料处理边界（不纳入仓库）

以下资料虽已在历史协作中提供给 ChatGPT 或存在于本地其他目录，但**不属于当前 `gemini@2c2e7ae` 已跟踪文件**，**不新增、不删除、不修改**，文件名带 `(1)`、`(2)`、`(3)` 的历史副本同样不在范围内：

- `PHASE2-AUDIT.md`、`SSR-RISK-LIST.md`、`ROUTE-MIGRATION-MAP.md`
- `MIGRATION-ROADMAP`、`MULTI-SITE-RISK`、`MULTI-SITE-ARCHITECTURE` / `MULTI-SITE-PLAN`、`MULTI-SITE-API-EXNATION-MAP` 的历史副本
- `MULTI-SITE-DECISION-RECORD.md`、早期 `shop-nuxt` 迁移审计报告等

此外，经 Git 全历史核实，以下 3 份文件在仓库中**从未存在**，索引不保留失效链接：

| 文件名 | 核实结果 | 现行替代依据 |
|---|---|---|
| `M3.3.2-STAGE-C-CUTOVER-PLAN.md` | 当前分支未收录 | [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md)（Stage C 执行前须另行编制 Cutover 清单并报批） |
| `M3.1-ARCHITECTURE-REVISION-PLAN.md` | 当前分支未收录 | 实际源码（`server/middleware/site.ts`、`utils/site.ts`、`types/site.ts`）及 [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./docs/acceptance/M3.3/M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) |
| `M3-MX-DUAL-SITE-PLAN.md` | 当前分支未收录 | `config/sites.ts`、`config/mx-routes.ts`、[M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md](./docs/acceptance/M3.3.1/M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md) 及 [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) |

---

## 3. 后续开发任务“看哪份文件”速查

1. **开始任何新任务**：先读 [AGENTS.md](./AGENTS.md)（协作规则），再读本索引确认文件效力；进度与批次状态一律看 [docs/MIGRATION.md](./docs/MIGRATION.md)。
2. **评估 M3.4 后续批次启动条件**：读 [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) §1.5（已完成前置任务）、§6（风险）、§7.2（框架整体验收门禁）、§7.3（A~F 业务组路线图）、§8（TBD-01~11）。**B1 已实施待整批签收，B2 及以后批次未获准启动**。
3. **核对 B1 批次状态与逐路由进度**：读 [docs/MIGRATION.md](./docs/MIGRATION.md)（唯一进度表，含 74 条旧路由逐条跟踪）；B1 实施细节对照 [B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md](./docs/plans/B1-PUBLIC-LAYOUT-AND-11-PAGES-PLAN.md)，各 B1.x 轮次证据见 `docs/testing/B1.1 ~ B1.6` 各报告。
4. **做 SEO / 私有页面 `noindex`**：只读唯一现行方案 [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./docs/architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) + `utils/site.ts` 的 `PRIVATE_FIRST_SEGMENTS`；`docs/archive/plans/M3-SEO/` 下 6 份旧稿仅作审计。
5. **改多站点路由 / 路径拼接**：读 [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./docs/acceptance/M3.3/M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) + `composables/useSitePath.ts` + [M3.4-0.2-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.2-INDEPENDENT-TEST-REPORT.md)；所有站内跳转必须使用 `sitePath()`。
6. **部署 / Nginx / Stage C**：读 [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md)、[M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md)；隔离环境验收**不等于**生产上线验收，Stage C 须单独报批。
7. **跑测试 / 类型检查 / 写验收**：读 [TEST-REPORT.md](./docs/testing/TEST-REPORT.md)；最新整轮独立测试基线为 B1.6 独立报告 163/163（`develop@1892cd7`）及本轮 B1.6-SEO 验收（`gemini@2c2e7ae`，专项 3/3、SSR 组合 12/12、默认回归 163/163）；`typecheck` 必须同时通过 `tsc --noEmit && vue-tsc --noEmit`；严禁对线上后端 `43.130.53.83:8080` 发起写测试。
