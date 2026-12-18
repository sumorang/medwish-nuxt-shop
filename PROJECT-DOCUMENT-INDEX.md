# Medwish Nuxt Shop 项目文档索引

> **用途**：本文件是 **Kimi 及所有开发人员开始任何新任务时的第一份文档入口**，用于快速判断“当前应该看哪份文件、哪份仅作历史审计、当前阶段门禁与未决事项”。
> **代码与整理基线**：本轮文档整理前的代码基线为 `b94df3822e66b780e38e2586cb721cc3db8f4e14`（M3.4-0.3.1）；执行整理时 `github/develop` HEAD 为 `c60e7604c1e0d99a7575cbce468878f2b9d54deb`（较 `b94df38` 仅新增 4 份 M3.4 独立报告原文，代码零差异）。本索引不虚构未来 Commit SHA。
> **收录范围**：经 `git ls-files "*.md"` 核对，当前 Git 已跟踪 **25 份 Markdown 文档（含本索引自身）**：原有 21 份 + 正式归档的 4 份 M3.4 独立审查/测试报告。
> **维护规则**：历史方案与验收报告不删除、不改写原文；已归档至 `docs/archive/` 或属于历史轮次的报告**不得作为新任务的实施依据或当前最新结论**。

---

## 0. 当前关键状态与边界速览

| 事项 | 当前真实状态 | 依据 / 入口 |
|---|---|---|
| **M3.4-0.2**（F3 `//mx/` 路径修复） | **已完成**：Commit `8e394b1aaaea628a2ef978379caef2f4408c9af1`；Kimi 3 独立测试 **PASS**，`test:site` **83/83** 通过 | [M3.4-0.2-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.2-INDEPENDENT-TEST-REPORT.md) |
| **M3.4-0.3.1**（Vue SFC 类型检查门禁） | **已完成**：Commit `b94df3822e66b780e38e2586cb721cc3db8f4e14`；新增 `vue-tsc@2.2.12`，`typecheck` 为 `tsc --noEmit && vue-tsc --noEmit`；Kimi 3 独立测试 **PASS**，`typecheck`、`build`、`test:site`（83/83）均通过 | [M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md) |
| **B1 前置强制门禁** | **Nuxt SSR 框架整体质量验收（业务页面迁移前）尚未执行**。验收须覆盖迁移计划 §7.2 的 9 个维度，并依次通过 **ChatGPT 审查、Kimi 3 独立复测、项目负责人最终批准** | [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) §7.2 |
| **M3.4-B1**（共享公共布局 + 11 个公开静态页） | **尚未获准启动**。框架整体质量验收未完成并获最终批准前，不得开始 B1；本轮文档整理不构成业务页面迁移授权 | [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) |
| **M3.3.2 Stage A / A.1 / B / C** | **Stage A / A.1 与 Stage B 已完成**（仅限隔离环境/版本契约报告声明范围）；**Stage C 尚未执行**，未获生产切换批准 | [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md) |
| **TBD-01 ~ TBD-11** | 保持真实待确认状态，未经项目负责人/后端确认不得擅自决策 | [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) §8 |

---

## 1. 全部 25 份文档分类清单（按新目录结构）

### 1.1 根目录（2 份）

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 1 | [README.md](./README.md) | 项目工程说明：Node 24.24.0 / pnpm 9.15.0 版本契约、目录结构、本地启动、Linux `.output` 部署、多站点/设备/API/SEO 机制与文档入口 | **现行依据**（工程与开发规范） | 全阶段（更新至 Stage B / M3.4 文档入口） | **必须引用**：环境与日常开发入口，不改写既有技术规范 |
| 2 | [PROJECT-DOCUMENT-INDEX.md](./PROJECT-DOCUMENT-INDEX.md) | 项目文档总索引（本文件）：维护 25 份文档的用途、效力、阶段、门禁与引用规则 | **现行依据**（文档导航总入口） | 全阶段（本轮文档整理更新） | **必须首先引用**：开始任何新任务前先读本索引 |

### 1.2 `docs/architecture/seo/`（1 份）

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 3 | [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./docs/architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) | **M3 SEO 唯一最终批准方案**：Title 后缀、Canonical、12 类 Head 契约、双层 Robots（HTML `noindex` + `robots.txt` 不屏蔽私有页）、`useSiteSeo` / `error.vue` 边界 | **现行依据**（唯一现行 SEO 批准方案，已落地） | M3 / M3.1 ~ M3.3.1 | **必须引用**：所有业务页面 SEO 接入的唯一依据 |

### 1.3 `docs/plans/`（2 份）

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 4 | [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) | M3.4 业务迁移总规划：旧 `shop` 181 视图/74 路由/28 处 `exNation`/9 Store 审计、F3 与私有路径规则、登录态候选链路、风险登记册、§7.2 框架整体验收门禁、B1~F1 路线图与 TBD-01~11 | **执行计划**（状态已同步：0.2/0.3.1 已完成；框架整体验收未执行；**B1 未获准启动**） | M3.4 | **必须引用**：评估业务迁移与 B1 准入前必读；未获批准不得据此直接编码 |
| 5 | [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md) | Linux `.output` 自包含部署、systemd、Nginx 与 Stage A/B/C 总体验收方案 | **执行计划 / 部署边界依据**（Stage A/A.1 与 B 已完成；**Stage C 未执行**） | M3.3.2 | **必须引用**：部署、Nginx 与 Stage C 边界依据（仓库无独立 Stage C Cutover 文件） |

### 1.4 `docs/testing/`（1 份）

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 6 | [TEST-REPORT.md](./docs/testing/TEST-REPORT.md) | `tests/run-all.mjs` 自动化套件结构与 M3.3.1 历史执行实测记录（本轮仅移动，不拆分、不删减历史内容） | **验收证据 / 测试参考**（最新通过数以 Stage B 80/80 及 M3.4-0.2/0.3.1 的 83/83 独立报告为准） | M3.3 ~ M3.3.1 | **引用**：新增测试须登记并接入 `run-all.mjs`；最新基线结合 M3.4 独立报告阅读 |

### 1.5 `docs/acceptance/M3.3/`（1 份）

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 7 | [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./docs/acceptance/M3.3/M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) | M3.3 + M3.3.1 验收状态基准：请求级 `logicalPath` 与 `requestBasePath` 解耦、SPA/SSR 不变量、40 路并发口径 | **验收证据**（代码 `c7328e2` / `074b3de`，归档 `5988554`） | M3.3 / M3.3.1 | **必须引用**：改动多站点路由、站点上下文前必读 |

### 1.6 `docs/acceptance/M3.3.1/`（1 份）

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 8 | [M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md](./docs/acceptance/M3.3.1/M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md) | MX 独立域名逻辑路径归一化修复方案（解耦入口前缀与物理路由前缀） | **验收证据**（已实施，Commit `074b3de`） | M3.3.1 | **参考**：理解 MX `/mx/` 逻辑路径修复背景，勿重复实施 |

### 1.7 `docs/acceptance/M3.3.2/`（3 份）

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 9 | [M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md) | WSL2 隔离环境 Linux `.output` 独立运行与本地隔离 Nginx/Mock 上游 15/15 验收（含 `NGX-HOST-01` 修复） | **验收证据**（`03b640d`、`923f6b9`；**非**公网生产/staging 切换，未接真实 Java 后端） | M3.3.2 Stage A / A.1 | **引用**：Linux 部署与 Nginx 代理头缺陷取证参考 |
| 10 | [M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md) | Node 24.24.0 版本契约统一与干净目录 `typecheck`/`build`/`test:site` 80/80 验证 | **验收证据**（`4cfa5fa`、`60502d2`；**非** Linux/Nginx/Chromium 14/14 部署验收） | M3.3.2 Stage B | **引用**：Node/pnpm 版本契约依据 |
| 11 | [M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md) | Kimi 3 对 Stage B 的独立黑盒复测：**PASS WITH LIMITATIONS**（80/80 通过；Node 26 拒绝未执行；指出 `.npmrc` 未持久化 `engine-strict=true`） | **验收证据**（入库 `e447646`） | M3.3.2 Stage B | **引用**：了解 Stage B 验证边界与 `.npmrc` 遗留项（R-06） |

### 1.8 `docs/acceptance/M3.4/`（4 份，本轮正式归档，原文未改动）

> **阅读顺序与效力区分**：前两份为 **M3.4-0.1 / 0.1.1 规划阶段的历史独立审查报告**；后两份为 **M3.4-0.2 与 M3.4-0.3.1 工程任务的最新独立测试报告（当前最新结论均为 PASS）**。不同轮次报告完整保留了审查意见、修订与独立复测过程，旧报告中的限制项不得被误读为当前仍未修复，也不得将旧报告标为当前最新结论。

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 / Commit | 后续开发是否引用 |
|---|---|---|---|---|---|
| 12 | [M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md](./docs/acceptance/M3.4/M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md) | Kimi 3 对 M3.4-0.1 迁移规划的独立审查：提出 I-01（`PRIVATE_FIRST_SEGMENTS` 失实）、I-02（索引计数）及 11 项 P2 细节；总体 **PASS WITH LIMITATIONS** | **历史审查报告**（问题已在 `43921bd`/`33db6fd`/`f050357` 修订，以最终复核与现行计划为准） | M3.4-0.1（审查 `7b65fdc`） | **审计参考**：追溯规划修订依据；不单独作为当前实施结论 |
| 13 | [M3.4-0.1.1-FINAL-INDEPENDENT-REVIEW-REPORT.md](./docs/acceptance/M3.4/M3.4-0.1.1-FINAL-INDEPENDENT-REVIEW-REPORT.md) | Kimi 3 对 M3.4-0.1.1 的最终独立复核：确认 I-01/I-02 及 10 项 P2 已纠正，残留 1 处轻微路径错误（§6 `shop/track.ts` → `src/api/track.ts`）；**PASS WITH LIMITATIONS** | **历史审查报告**（最终复核；§6 残留路径错误已在 `f050357` 及本轮计划中修正） | M3.4-0.1.1（复核 `33db6fd`） | **审计参考**：追溯 P2 修订闭环与 `track.ts` 勘误来源 |
| 14 | [M3.4-0.2-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.2-INDEPENDENT-TEST-REPORT.md) | Kimi 3 对 F3 `//mx/` 修复的独立黑盒 + 源码测试：62/62 边界断言、单测 9/9、`build`、`test:site` **83/83**、`typecheck` 全绿；**PASS** | **最新独立测试报告（PASS）**：M3.4-0.2 当前有效结论（不构成 B1 批准） | M3.4-0.2（`8e394b1aaaea628a2ef978379caef2f4408c9af1`） | **必须引用**：F3 路径修复完成状态与测试基线（83 项）依据 |
| 15 | [M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md) | Kimi 3 对 `vue-tsc` SFC 类型门禁的独立测试：干净安装、`typecheck`（含变异实证）、`build`、`test:site` **83/83** 全通过；**PASS**（记录 L1 低风险提示） | **最新独立测试报告（PASS）**：M3.4-0.3.1 当前有效结论（不启动 B1） | M3.4-0.3.1（`b94df3822e66b780e38e2586cb721cc3db8f4e14`） | **必须引用**：SFC 类型检查门禁与 83 项测试基线依据 |

### 1.9 `docs/archive/plans/`（10 份，仅历史审计，禁止作为新任务实施依据）

#### A. `docs/archive/plans/M3-SEO/`（6 份）

> **归档声明**：以下 6 份 M3 SEO 方案历史版本**仅用于历史审计**，文件名与内容保持不变。后续 SEO 开发一律以 [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./docs/architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) 为准。

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 16 | [M3-SEO-IMPLEMENTATION-PLAN.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN.md) | M3 SEO 初稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 17 | [M3-SEO-IMPLEMENTATION-PLAN-REVISED.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-REVISED.md) | M3 SEO 第 1 次修订稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 18 | [M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md) | M3 SEO 第 2 次修订稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 19 | [M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md) | M3 SEO 第 3 次修订稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 20 | [M3-SEO-IMPLEMENTATION-PLAN-FINAL.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-FINAL.md) | M3 SEO 终审前定稿 | **历史归档**（仅审计） | M3 方案演进 | **否** |
| 21 | [M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md](./docs/archive/plans/M3-SEO/M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md) | M3 SEO 早期批准版（基线 `ff98386`） | **历史归档**（仅审计；唯一现行版本为 `-FINAL-APPROVED`） | M3 方案演进 | **否**（冲突时以 `FINAL-APPROVED` 为准） |

#### B. `docs/archive/plans/M3.3-SPA-SEO/`（4 份）

> **归档声明**：SPA SEO 测试已落地于 `tests/seo-spa.test.mjs` 并在 `c7328e2` 验收。以下 4 份均为**历史方案**，不再作为新任务的实施依据。

| # | 文档 | 文档用途 | 当前效力 | 对应阶段 | 后续开发是否引用 |
|---|---|---|---|---|---|
| 22 | [M3.3-SPA-SEO-TEST-PLAN.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN.md) | M3.3 SPA SEO 浏览器测试初稿 | **历史归档**（仅审计） | M3.3 测试方案演进 | **否** |
| 23 | [M3.3-SPA-SEO-TEST-PLAN-REVISED.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN-REVISED.md) | M3.3 SPA SEO 测试方案修订稿 | **历史归档**（仅审计） | M3.3 测试方案演进 | **否** |
| 24 | [M3.3-SPA-SEO-TEST-PLAN-FINAL.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN-FINAL.md) | M3.3 SPA SEO 测试方案终稿（提交批准用） | **历史归档**（仅审计） | M3.3 测试方案演进 | **否** |
| 25 | [M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md](./docs/archive/plans/M3.3-SPA-SEO/M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md) | M3.3 SPA SEO 测试批准候选稿（基线 `477dc28`） | **历史归档**（仅审计；实际已在 `c7328e2` 落地） | M3.3 测试方案演进 | **否** |

> **数量校验**：根目录 2 + `architecture/seo` 1 + `plans` 2 + `testing` 1 + `acceptance/M3.3` 1 + `acceptance/M3.3.1` 1 + `acceptance/M3.3.2` 3 + `acceptance/M3.4` 4 + `archive/plans/M3-SEO` 6 + `archive/plans/M3.3-SPA-SEO` 4 = **25 份**。

---

## 2. 历史资料处理边界（本轮不纳入仓库）

以下资料虽已在历史协作中提供给 ChatGPT 或存在于本地其他目录，但**不属于当前 `github/develop` 已跟踪文件**，本轮**不新增、不删除、不修改**，文件名带 `(1)`、`(2)`、`(3)` 的历史副本同样不在本轮范围内：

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

1. **开始任何新任务**：先读本索引（`PROJECT-DOCUMENT-INDEX.md`），确认阶段门禁与文件效力。
2. **评估 M3.4 / B1 启动条件**：读 [M3.4-BUSINESS-MIGRATION-PLAN.md](./docs/plans/business-migration/M3.4-BUSINESS-MIGRATION-PLAN.md) §1.5（已完成前置任务）、§6（风险）、§7.2（框架整体质量验收门禁）、§8（TBD-01~11）。**B1 尚未获准启动**，须先完成框架整体验收并经 ChatGPT 审查、Kimi 3 独立复测和项目负责人最终批准。
3. **做 SEO / 私有页面 `noindex`**：只读唯一现行方案 [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./docs/architecture/seo/M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) + `utils/site.ts` 的 `PRIVATE_FIRST_SEGMENTS`；`docs/archive/plans/M3-SEO/` 下 6 份旧稿仅作审计。
4. **改多站点路由 / 路径拼接**：读 [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./docs/acceptance/M3.3/M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) + `composables/useSitePath.ts` + [M3.4-0.2-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.2-INDEPENDENT-TEST-REPORT.md)；所有站内跳转必须使用 `sitePath()`。
5. **部署 / Nginx / Stage C**：读 [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./docs/plans/deployment/M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md)、[M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md](./docs/acceptance/M3.3.2/M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md)；隔离环境验收**不等于**生产上线验收，Stage C 须单独报批。
6. **跑测试 / 类型检查 / 写验收**：读 [TEST-REPORT.md](./docs/testing/TEST-REPORT.md)、[M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md](./docs/acceptance/M3.4/M3.4-0.3.1-INDEPENDENT-TEST-REPORT.md)；当前 `test:site` 基线为 **83/83**，`typecheck` 必须同时通过 `tsc --noEmit && vue-tsc --noEmit`；严禁对线上后端 `43.130.53.83:8080` 发起写测试。
