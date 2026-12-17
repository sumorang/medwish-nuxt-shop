# Medwish Nuxt Shop 项目文档索引

> **维护说明**：本索引用于区分仓库内多份 M3 / M3.3 系列文档的效力，防止历史草稿被误用为新任务实施依据。
> **索引基线**：任务指定基线 `4c4b56bf7c8e4d7ceb0846eb259c6ee2baf135b6`；编制时分支 `hub-develop`（对应 GitHub `develop`）实际 HEAD 为 `e447646eee4f97b8c2e458ffd442fba54d80a866`（仅比指定基线多出 `M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md` 一份文档）。
> **重要规则**：历史修订稿、候选稿与未采用方案**仅作历史记录保留**，不得删除、重命名，也不得继续作为新开发任务的实施依据。

---

## 1. 当前有效的批准方案与实施计划

| 文档 | 适用范围 | 效力说明 | 后续任务是否引用 |
|---|---|---|---|
| [M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md](./M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md) | M3 SEO 架构（Title 后缀、Canonical、Robots 双层控制、`useSiteSeo` / `error.vue` / `robots.txt` 边界） | **最终批准版**（2026-12-12，批准实施 M3.1~M3.3）。已按此完成 M3.1/M3.2/M3.3 实施与验收 | **必须引用**：所有业务页面的 SEO 接入必须遵循此文件 |
| [M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md](./M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md) | M3.3 与 M3.3.1（MX 逻辑路径 `/mx/` 根因修复）验收摘要 | **已批准验收摘要**（基线 `ce40bc2`），含 13 项验收清单全通过结论 | **引用**：了解当前多站点行为与回归基线 |
| [M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md](./M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md) | MX `/mx/` 逻辑路径修复（`RequestSiteContext.logicalPath`、`useSitePath` 重写） | **已批准并已实施完成**的方案（对应提交 `6f2a150`） | **参考**：理解 `logicalPath` / `requestBasePath` 不变量；勿重复实施 |
| [M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md](./M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md) | Linux 自包含部署、systemd、Nginx 及 Stage A/B/C 总体验收方案 | **现行部署验收方案**（Stage A/A.1 已完成，Stage B 已验收，Stage C 待单独批准） | **必须引用**：后续部署与 Stage C 准备依据 |
| [M3.3.2-STAGE-C-CUTOVER-PLAN.md](./M3.3.2-STAGE-C-CUTOVER-PLAN.md) | 生产环境切换（Cutover）方案 | **现行待执行方案（未获执行批准）**。明确禁止在 M3.4 阶段启动 Stage C 或操作生产服务器 | **仅作边界约束引用**：生产切换前单独报批 |
| [M3.4-BUSINESS-MIGRATION-PLAN.md](./M3.4-BUSINESS-MIGRATION-PLAN.md) | 旧商城全量页面/API/Store/组件审计、Nuxt 架构剩余风险、A~F 分阶段路线图与首批任务推荐 | **本次新增，待审查批准**（需经 ChatGPT 总体审查、Kimi 3 独立复核、项目负责人批准后方可启动编码） | **业务迁移主依据**：批准后作为所有业务编码任务的拆分来源 |

---

## 2. 已完成阶段的验收与独立复检报告

| 文档 | 对应阶段 / Commit | 结论 | 后续任务是否引用 |
|---|---|---|---|
| [M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md](./M3.3.2-STAGE-A-ACCEPTANCE-REPORT.md) | Stage A：Linux 自包含构建产物（`node .output/server/index.mjs`）验收 | 通过（Nitro `node-server` preset、`public` 与 `server/node_modules` 自包含） | 参考，不作为未解决问题重复提出 |
| [M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md](./M3.3.2-STAGE-B-ACCEPTANCE-REPORT.md) | Stage B：Linux 真实运行 + Nginx 等效反向代理 + Chromium 浏览器验收（`ce40bc2`） | 通过（14/14 测试文件全绿） | 参考 |
| [M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md](./M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md) | Kimi 3 对 Stage B 的独立黑盒复检（基线 `ce40bc2`） | 通过（8 项独立黑盒检查全 PASS，确认 F1~F3 边界） | 参考 |

> **关于 Stage A.1 与 Kimi 3 独立复检报告的归档状态说明**：
> - **Stage A.1（staging 公网入口切换）**：已执行并验收，相关结论已并入 Stage A/B 验收链路与 `nginx/staging.conf` 注释；仓库中无单独的 `STAGE-A1-ACCEPTANCE-REPORT.md` 文件。
> - **Kimi 3 对 M3.4-0 总计划的独立复核报告**：截至本索引生成时（Commit `4c4b56b`），**尚未产生、未进入 Git 仓库**。后续 Kimi 3 的复核报告默认存放于评审对话/附件渠道，如需正式归档，须经项目负责人确认后作为新文件单独提交，不得视为已入库文档。
> - 已入库的 Kimi 3 历史复检报告仅为 `M3.3.2-STAGE-B-INDEPENDENT-RETEST-REPORT.md`。

---

## 3. 当前项目说明与测试报告

| 文档 | 内容 | 效力说明 |
|---|---|---|
| [README.md](./README.md) | Nuxt 项目环境要求（Node 24 / pnpm 9）、常用脚本、目录结构、多站点与 SEO 使用规范 | **现行项目说明**；其中业务页面清单会随 M3.4 推进更新 |
| [TEST-REPORT.md](./TEST-REPORT.md) | 自动化测试套件说明与最近一轮执行记录（14 个测试文件、155 项断言） | **现行测试说明**；新增业务测试需同步登记 |

---

## 4. 历史修订稿（仅存档，禁止作为实施依据）

以下文档记录了方案演进过程，**最终有效内容均已合并进对应批准版**，后续开发请勿引用：

| 文档 | 历史角色 | 最终替代文档 |
|---|---|---|
| [M3-SEO-IMPLEMENTATION-PLAN.md](./M3-SEO-IMPLEMENTATION-PLAN.md) | M3 SEO 初稿（2026-12-11） | `M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md` |
| [M3-SEO-IMPLEMENTATION-PLAN-REVISED.md](./M3-SEO-IMPLEMENTATION-PLAN-REVISED.md) | M3 SEO 第 1 次修订稿 | 同上 |
| [M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md](./M3-SEO-IMPLEMENTATION-PLAN-REVISED-2.md) | M3 SEO 第 2 次修订稿 | 同上 |
| [M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md](./M3-SEO-IMPLEMENTATION-PLAN-REVISED-3.md) | M3 SEO 第 3 次修订稿 | 同上 |
| [M3-SEO-IMPLEMENTATION-PLAN-FINAL.md](./M3-SEO-IMPLEMENTATION-PLAN-FINAL.md) | M3 SEO 终审前定稿（待批准状态） | 同上（以 `-FINAL-APPROVED` 为批准生效版） |
| [M3.3-SPA-SEO-TEST-PLAN.md](./M3.3-SPA-SEO-TEST-PLAN.md) | M3.3 SPA SEO 浏览器测试初稿 | 已并入 M3 批准版 §阶段 M3.3 与 `tests/seo-spa.test.mjs` |
| [M3.3-SPA-SEO-TEST-PLAN-REVISED.md](./M3.3-SPA-SEO-TEST-PLAN-REVISED.md) | M3.3 SPA SEO 测试修订稿 | 同上 |

---

## 5. 历史候选稿与未采用方案（仅存档，禁止作为实施依据）

| 文档 | 历史角色 / 未采用原因 | 当前状态 |
|---|---|---|
| [M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md](./M3-SEO-IMPLEMENTATION-PLAN-APPROVED.md) | 早期“已批准”命名稿（基线 `1e6734c`），后续经多轮修订由 `-FINAL-APPROVED.md` 取代 | **历史候选/旧批准稿**，以 `-FINAL-APPROVED.md` 为唯一有效 SEO 方案 |
| [M3.3-SPA-SEO-TEST-PLAN-FINAL.md](./M3.3-SPA-SEO-TEST-PLAN-FINAL.md) | M3.3 测试方案定稿候选 | **历史候选稿**，测试要求已在 M3 批准版与 `tests/` 中落地 |
| [M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md](./M3.3-SPA-SEO-TEST-PLAN-FINAL-APPROVED-CANDIDATE.md) | M3.3 测试方案“批准候选稿”（自我声明为最终版，但未单独获批执行） | **未采用候选稿**，禁止作为新任务依据 |
| [M3.1-ARCHITECTURE-REVISION-PLAN.md](./M3.1-ARCHITECTURE-REVISION-PLAN.md) | M3.1 架构修订方案（状态为“待审查批准”，基线 `b27ec1c`），其请求级站点上下文思想已落地 | **历史方案稿**，当前架构以实际代码与 M3 批准版为准 |
| [M3-MX-DUAL-SITE-PLAN.md](./M3-MX-DUAL-SITE-PLAN.md) | 更早的 MX 双站点设计方案（状态为“待审查批准”，含旧 `site` state 设计） | **历史方案稿**；其中 F4/F5 旧 `site` state 合并已明确不纳入后续业务迁移范围 |

---

## 6. 后续开发任务引用速查

1. **做任何业务页面 / SEO 接入**：引用 `M3-SEO-IMPLEMENTATION-PLAN-FINAL-APPROVED.md` + `M3.4-BUSINESS-MIGRATION-PLAN.md`（批准后）。
2. **改多站点路由 / 路径拼接**：先读 `M3.3-M3.3.1-ACCEPTANCE-SUMMARY.md` 与 `M3.3.1-MX-LOGICAL-PATH-FIX-PLAN.md` 的不变量，再按 `M3.4-BUSINESS-MIGRATION-PLAN.md` §5.1 处理 F3。
3. **部署 / 服务器 / Nginx / Stage C**：引用 `M3.3.2-DEPLOYMENT-RUNTIME-ACCEPTANCE-PLAN.md` 与 `M3.3.2-STAGE-C-CUTOVER-PLAN.md`，必须单独获得项目负责人批准。
4. **写自动化测试 / 验收**：遵循 `TEST-REPORT.md` 与 `tests/run-all.mjs` 规范，参考 Stage B 两份验收报告的黑盒方法。
