# Medwish Nuxt Shop 项目文档索引

> **用途**：帮助开发人员快速判断“当前应该看哪份文件、哪份仅作历史参考、哪些文档当前仓库并未收录”。
> **索引基线**：`7b65fdcbdfb905ce0ad26f7e4e1f05c0a79a270d`（M3.4-0.1.1 修订前 HEAD，本地分支 `hub-develop` 跟踪 `github/develop`）。
> **收录范围**：经 `git ls-files "*.md"` 与磁盘双重核对，当前 Git 已跟踪 **21 份 Markdown 文档（含本索引自身）**。此外，工作区存在 1 份未跟踪文件 `M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md`（Kimi 3 独立审查报告，见 §3 说明），若计入工作区共 22 份；本索引按 Git 已跟踪的 21 份分类列出。
> **维护规则**：历史文档不删除、不重命名、不移动；已被替代或处于候选状态的文档**不得作为新任务的实施依据**。

---

## 0. 文件存在性与 Commit 纠偏（重要）

### 0.1 历史索引误列、当前仓库**未收录**的文件

以下 3 份文件在当前 `github/develop`（含全部 Git 历史）与工作区中**均不存在**，本版已移除失效链接：

| 文件路径 | 核实结果 | 说明 |
|---|---|---|
| `M3.3.2-STAGE-C-CUTOVER-PLAN.md` | **当前 GitHub 分支未收录** | Stage C 切换要求现载于 `M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md`（§2 阶段 C 定义及后续待执行清单）；如需独立 Cutover 手册，须另行编制并获批 |
| `M3.1-ARCHITECTURE-REVISION-PLAN.md` | **当前 GitHub 分支未收录** | M3.1 已落地架构以实际源码（`server/middleware/site.ts`、`utils/site.ts`、`types/site.ts`）及 `M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md` 为准 |
| `M3-MX-DUAL-SITE-PLAN.md` | **当前 GitHub 分支未收录** | MX 双站点现行规则以 `config/sites.ts`、`config/mx-routes.ts`、`M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md` 及 `M3.4-BUSINESS-MIGRATION-PLAN.md` 为准 |

### 0.2 初版索引 Commit 引用纠偏

| 项目 | 初版索引误写 | 实际核实 Commit |
|---|---|---|
| M3.3 / M3.3.1 代码实施 | `ce40bc2` / `6f2a150`（不存在） | M3.3：`c7328e2`；M3.3.1：`074b3de`；验收摘要归档：`5988554` |
| Stage B 验收基线 | `ce40bc2`（不存在） | 实施：`4cfa5fa`；报告回填：`60502d2` |
| Stage A / A.1 | 未列准确提交 | Stage A：`03b640d`；Stage A.1：`923f6b9` |
| Stage B 独立复测报告入库 | 未列提交 | `e447646` |
| M3.4-0 初版规划与索引 | 未列提交 | `6b2933b` |

---

## 1. 当前权威基准（后续开发必须遵循）

| 文档 | 效力与适用范围 | 对应代码 / 状态 | 后续任务是否引用 |
|---|---|---|---|
| [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) | **M3 SEO 唯一最终批准方案**（2026-12-15）：Title 后缀、Canonical、双层 Robots（HTML `noindex` + `robots.txt` 不屏蔽私有页）、`useSiteSeo` / `error.vue` 边界 | 已落地于 M3.1~M3.3.1 | **必须引用**：所有业务页面的 SEO 接入唯一依据 |
| [M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md](./M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md) | **M3 SEO 早期批准版**（基线 `ff98386`，2026-12-15）：内容与 `-FINAL-APPROVED` 同源，明确 `PRIVATE_FIRST_SEGMENTS` 首段精确匹配与 robots 分工 | 已落地 | 辅助参考；条款冲突时以 `-FINAL-APPROVED.md` 为准 |
| [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) | **M3.3 + M3.3.1 验收状态基准**：请求级 `logicalPath` 与 `requestBasePath` 解耦、SPA/SSR 不变量 | 代码 `c7328e2` / `074b3de`，归档 `5988554` | **必须引用**：改动多站点路由前必读 |
| [README.md](./README.md) | **现行项目工程说明**：Node 24.24.0 / pnpm 9.15.0、脚本、目录结构、多站点与 SEO 开发规范 | 更新至 `4cfa5fa` | **必须引用**：本地环境与日常开发入口 |
| [TEST-REPORT.md](./TEST-REPORT.md) | **现行自动化测试说明**：`tests/run-all.mjs` 套件结构与历史执行记录 | 更新至 `50775e9`（注：Stage B 最新 `test:site` 为 **80/80**，以 Stage B 报告为准） | **必须引用**：新增测试须登记并接入 `run-all.mjs` |

| [PROJECT-DOCUMENT-INDEX.md](./PROJECT-DOCUMENT-INDEX.md) | **项目文档总索引（本文件）**：维护 21 份文档的分类、效力与 Commit 基准 | 随 M3.4-0.1.1 更新 | **导航入口**：不确定看哪份文件时先查本索引 |

> **21 份已跟踪文档分类合计**：§1（含本索引）6 份 + §2（2 份）+ §3（3 份）+ §4（1 份）+ §5（8 份）+ §6 候选稿（1 份）= **21 份**。

---

## 2. 已完成阶段方案（已实施，供理解架构与边界）

| 文档 | 对应阶段 / Commit | 完成内容（不夸大） | 引用建议 |
|---|---|---|---|
| [M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md](./M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md) | M3.3.1（`074b3de`） | 解耦入口前缀与物理路由前缀，修复 MX 独立域名 `/mx/` 逻辑路径归一化 | 参考，勿重复实施 |
| [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md) | M3.3.2（`d25a283`→`ef39e6a`→`aa13374`） | Linux 自包含部署、systemd、Nginx 及 Stage A/B/C 总体验收方案。**Stage A/A.1 与 B 已完成（限报告声明范围）；Stage C 未执行** | **部署与 Stage C 边界引用**（当前无独立 Stage C 文件） |

---

## 3. 已完成验收报告（事实证据，禁止夸大为生产已上线）

| 文档 | 实际验证环境 / Commit | 真实结论 | 限制说明 |
|---|---|---|---|
| [M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md](./M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md) | **WSL2 隔离环境** + 本地隔离 Nginx/Mock 上游（`03b640d`、`923f6b9`） | Windows `.output` 在 Linux Node 24.24.0 自包含运行通过；修复 `NGX-HOST-01` 代理头继承缺陷，隔离 Nginx 15/15 通过 | **非**公网生产/staging 切换；无真实生产 Nginx reload；未接真实 Java 后端 |
| [M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md](./M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md) | Windows 干净目录 Node 24 契约验证（`4cfa5fa`、`60502d2`） | `.nvmrc`/`engines`/`packageManager` 统一；`typecheck`、`build`、`test:site` **80/80** 通过；Node 20/26 拒绝安装 | **非** Linux/Nginx/Chromium 14/14 部署验收；未变更生产服务器 |
| [M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md](./M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md) | Kimi 3 独立黑盒复测（入库 `e447646`） | **PASS WITH LIMITATIONS**：`typecheck`/`build`/`test:site` 80/80 通过；Node 20 拒绝通过 | Node 26 拒绝测试**未执行**；未做 WSL2/生产回归；未访问真实后端；发现 `.npmrc` 未持久化 `engine-strict=true` |

> **Kimi 3 对 M3.4-0.1 的独立审查报告归档状态**：`M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md`（审查 Commit `7b65fdc`，总体结论 **PASS WITH LIMITATIONS**，提出 I-01/I-02 及 11 项 P2 细节）已随本次任务提供至**本地工作区**，但截至本次提交前在 Git 中处于 **Untracked（未跟踪）** 状态。按任务边界要求，本阶段不修改、不覆盖该报告，也不擅自将其纳入本次提交；索引将其列为“本地已提供、GitHub 待归档”的审查依据，不虚构为已入库正式文件。

---

## 4. 当前实施计划（修订中 / 待批准）

| 文档 | 当前状态 | 内容范围 | 生效条件 |
|---|---|---|---|
| [M3.4-BUSINESS-MIGRATION-PLAN.md](./M3.4-BUSINESS-MIGRATION-PLAN.md) | **M3.4-0.1.1 修订版，待 ChatGPT 审查、Kimi 3 复核确认、负责人批准** | 已按 `M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md` 修正 `PRIVATE_FIRST_SEGMENTS` 17 项实际规则与覆盖分类（I-01）、`sitePath`/`mx-routes`/旧静态页文件名等 11 项细节；含 F3 `//mx/` 修复规则、登录态待确认链路、统一 P0/P1/P2 风险、首批 B1（公共布局 + 11 静态页）方案、TBD-01~11 | 经 ChatGPT 审查 + Kimi 3 复核确认 + 项目负责人书面批准后，方可启动前置任务或 B1 |

---

## 5. 历史方案 / 已被替代文档（仅存档，禁止作为实施依据）

| 文档 | 历史角色 | 替代 / 落地去向 |
|---|---|---|
| [M3-SEO-IMPLEMENTATION-PLAN.md](./M3-SEO-IMPLEMENTATION-PLAN.md) | M3 SEO 初稿 | `M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md` |
| [M3-SEO-IMPLEMENTATION-PLAN-REVISED.md](./M3-SEO-IMPLEMENTATION-PLAN-REVISED.md) | M3 SEO 第 1 次修订稿 | 同上 |
| [M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md](./M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md) | M3 SEO 第 2 次修订稿 | 同上 |
| [M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md](./M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md) | M3 SEO 第 3 次修订稿 | 同上 |
| [M3-SEO-IMPLEMENTATION-PLAN-FINAL.md](./M3-SEO-IMPLEMENTATION-PLAN-FINAL.md) | M3 SEO 终审前定稿 | 同上 |
| [M3.3-SPA-SEO-TEST-PLAN.md](./M3.3-SPA-SEO-TEST-PLAN.md) | M3.3 SPA SEO 浏览器测试初稿 | 已落地于 `tests/seo-spa.test.mjs` 与 `c7328e2` |
| [M3.3-SPA-SEO-TEST-PLAN-REVISED.md](./M3.3-SPA-SEO-TEST-PLAN-REVISED.md) | M3.3 测试方案修订稿 | 同上 |
| [M3.3-SPA-SEO-TEST-PLAN-FINAL.md](./M3.3-SPA-SEO-TEST-PLAN-FINAL.md) | M3.3 测试方案终稿（提交批准用） | 同上 |

---

## 6. 待确认 / 待执行文档与候选稿

| 文档 / 事项 | 类型 | 当前状态 | 后续动作 |
|---|---|---|---|
| [M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md](./M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md) | 历史批准候选稿 | 自称“最终批准候选稿”（基线 `477dc28`），实际 M3.3 已按修订方案在 `c7328e2` 落地 | **仅存档**，不再作为新测试任务依据 |
| Stage C 生产切换 | 待执行任务（无独立文档） | 未获执行批准，未编制独立 Cutover 文件 | 引用 `M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md`；执行前须单独编制 Cutover 清单并获负责人批准 |
| M3.4-0.2（F3 `//mx/` 修复）、`vue-tsc`（独立任务）、M3.4-B1 | 待批准任务 | 方案已写入 `M3.4-BUSINESS-MIGRATION-PLAN.md`；Kimi 3 建议 F3 与 `vue-tsc` 拆分，`vue-tsc` 先建存量错误基线 | 等待 ChatGPT 审查、Kimi 3 复核确认及负责人批准 |
| `M3.4-0.1-INDEPENDENT-REVIEW-REPORT.md` | 待归档审查报告 | 本地工作区已提供（Untracked），本阶段按边界不修改、不提交 | 由项目负责人决定是否单独提交归档 |
| TBD-01 ~ TBD-11 | 待确认事项 | 集中于 `M3.4-BUSINESS-MIGRATION-PLAN.md` §8 | 由负责人协调后端/ChatGPT 逐项闭环 |

---

## 7. 后续开发任务“看哪份文件”速查

1. **启动 M3.4 业务编码前**：先读 `M3.4-BUSINESS-MIGRATION-PLAN.md`（重点看 §6 风险、§7 范围、§8 待确认项），并确认已获负责人批准。
2. **做 SEO / 私有页面 `noindex`**：读 `M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md` + `utils/site.ts` 的 `PRIVATE_FIRST_SEGMENTS`。
3. **改多站点路由 / 路径拼接**：读 `M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md` + `composables/useSitePath.ts`；严禁假设 `config/mx-routes.ts` 会改写所有 `NuxtLink`。
4. **部署 / Nginx / Stage C**：读 `M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md`、`M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md`；Stage C 须单独报批，仓库无 `M3.3.2-STAGE-C-CUTOVER-PLAN.md`。
5. **跑测试 / 写验收**：读 `TEST-REPORT.md` + `M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md`；严禁对线上后端 `43.130.53.83:8080` 发起写测试。
