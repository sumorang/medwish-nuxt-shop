# Kimi QA 独立验收报告 ｜ Medwish B1.6-SEO（About/Contact）

候选 SHA：`2c2e7ae55009b014807d23739c14c9854d202951`（`fix/b16-about-contact-seo`，全新独立克隆检出，HEAD 一致、工作区干净）
结论：**通过**
主要原因：隔离构建、typecheck、postbuild、两页专项、12 组合独立抽查、全量回归（163/163）全部通过；真实旧站对照的 4 项失败均为"内置快照 vs 旧站固定版本"的行数/字节指纹差异（旧站自身将 vue-meta 改写为 fnUpsertMeta 所致），不影响正文与 SEO 载荷，已按要求独立核验两页实际输出。

## 结果总表

| 项目 | 命令/方式 | 结果 | 说明 |
|---|---|---|---|
| 安装 | `pnpm install --frozen-lockfile` | 通过 | 47.5s，锁文件未被修改，postinstall 类型生成正常 |
| 类型检查 | `pnpm typecheck`（tsc + vue-tsc） | 通过 | exit 0，12s |
| 隔离构建 | `NUXT_API_INTERNAL_BASE=http://127.0.0.1:1` 下 `pnpm exec nuxt build` | 通过 | exit 0，28s |
| 产物隔离核实 | 检查 `.output/server` | 通过 | `nitro.mjs` 内联默认 `apiInternalBase=http://127.0.0.1:1`；全产物 medwish URL 仅为 `https://www.medwish.com` 及静态外链（favicon、/gys/login、/index、/system/login、2 个 OSS 静态资源），无 `api.*` 后端地址 |
| postbuild | `node scripts/postbuild.mjs` | 通过 | 静态扫描无构建机绝对路径/无未内联外部依赖；隔离环境 `/`、`/mx/`、MX 独立域名、`/ssr-test` 均 200，不存在页 404，`/api/health` 200 |
| 两页专项 | `node --test --test-concurrency=1 tests/b1-about-contact.test.mjs` | 通过 | 3/3：内容与结构对照旧站指纹；生产 SSR 与 SEO（Main / MX /mx/ / MX 独立 Host）；真实 Chrome 1920/751/750/375 四档、零 Hydration 告警、Mock 表单、零生产写请求 |
| 12 组合独立抽查 | 自写脚本启动构建产物，2 页 × 3 站点形态 × PC/手机 UA | 通过 | ALL 12 COMBOS PASS（首轮 4 项 FAIL 系本人期望误设，见"首轮失败与复测"） |
| 全量回归 | `pnpm test:site`（默认不设 `LEGACY_SHOP_DIR`） | 通过 | 163 tests / 163 pass / 0 fail / 0 skip / 0 cancelled，约 3m35s；首次执行即通过（干净缓存，无 app-store.mjs 缺失问题） |
| 其余 9 页与交互 | 含于全量回归 | 通过 | 政策页 14 URL、认证/等级页、22 URL 静态路由、404 真实 HTTP 404 且输出唯一 SEO、不输出 canonical、保留站点上下文；SPA 套件 12 个子测试（A/B/C1-C2/C3/C4/C5-a/C5-b×2/C5-c/C6/D/E）全部实际执行，E 项记录 Head/Body Hydration 告警 = 0；端口 80 用例通过（普通用户可绑定 127.0.0.1:80 并已释放） |
| 真实旧站对照 | 单独进程 `LEGACY_SHOP_DIR=<10733e0 抽取目录>` 跑 3 个测试 | 4 项指纹失败，按预案完成独立核验 | 13 tests：9 通过、4 失败；日志确认 `Legacy source: LEGACY_SHOP_DIR (...)`，**未回退内置快照** |

## 环境

- Node `v24.24.0`、pnpm `9.15.0`（与 package.json engines/包管理器声明一致）
- 浏览器：Chrome `122.0.6261.129`（`%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe`，测试自动发现）；Edge `msedge.exe` 亦存在（未选用）
- 平台：Windows；`127.0.0.1:80` 普通用户可绑定，测试结束后无遗留监听
- 工作副本：全新 `git clone` 于 `d:\git\1medwish\qa-b16-2c2e7ae\src`，检出 `2c2e7ae`（detached），测试全程未修改/未提交/未推送任何跟踪文件；原工作区 `medwish-nuxt-shop`（600d78a）与旧站 `shop`（6e30292）均未切换、未改动

## 独立期望值（测试前记录，来源：旧站 10733e0 + B1 计划 600d78a）

- About：描述 `Learn about Medwish.com, a leading global B2B medical equipment marketplace. ... hospitals worldwide.`；关键词 `About Medwish.com`；JSON-LD `AboutPage` + `Organization`
- Contact：描述 `Contact Medwish.com for professional B2B medical equipment sourcing, ... customized hospital turnkey project solutions.`；关键词 `Contact Us`；JSON-LD `ContactPage` + `Organization`
- Organization 节点（全部页一致）：url `https://www.medwish.com`、logo `https://www.medwish.com/favicon.ico`、tel `+86-13073336659`、email `info@medwish.com`、sameAs 两项、地址 `Aoyang International Building / Zhangjiagang / Jiangsu / 215600 / CN`
- 标题后缀（底座已批准 D1）：Main `| Medwish`、MX `| Medwish Mexico`（注：旧站为 `| Medwish.com`；B1 计划 D1 决议新站沿用底座后缀，不改 `config/sites.ts`）
- 12 组合抽查全部符合上述期望；title/description/canonical/JSON-LD 标签唯一、不串站

## 隔离证据

- 构建进程环境：`NUXT_API_INTERNAL_BASE=http://127.0.0.1:1`
- 产物内联默认：`.output/server/chunks/_/nitro.mjs` → `"apiInternalBase": "http://127.0.0.1:1"`；消费方 `server.mjs` 以该值作 `$fetch` baseURL
- 测试进程（postbuild / 专项 / 回归 / 对照）同样带该环境变量；测试套件自身亦以 `http://127.0.0.1:1` 启动产物并强制清除 `NUXT_MX_HOSTS` 继承
- 全程未提交任何真实表单：表单用例为 Mock；对照用例断言"零生产写请求"

## 首轮失败与复测

1. **12 组合首轮 4 项 FAIL（MX 独立域名 4 组）**：本人脚本曾断言 MX 独立域名 canonical 应指向 `mx.medwish.test`。查基准提交 `600d78a` 的 `config/sites.ts` 与已批准 M3 SEO 计划：`canonicalUrl` 由静态 `canonicalOrigin`（两站均为 `https://www.medwish.com`）+ `canonicalBasePath`（MX 为 `/mx`）计算，**绝不读取请求 Host/X-Forwarded-Host**。即 MX 独立域名 canonical 指向 `https://www.medwish.com/mx/...` 是平台已批准的归一化策略。修正本人脚本的该项期望后复跑：**ALL 12 COMBOS PASS**。
2. **旧站对照 4 项指纹失败**：`about.vue` 字节数 21914≠20723；`certifications.vue`/`levelRules.vue`/`privacyPolicy.vue` 行数 343≠327、628≠612、359≠341。排查结论：两侧均为 CRLF（非行尾问题）；内置快照捕获的是旧站更早状态（vue-meta 方案），而固定提交 `10733e0` 中旧站自身已将 10 个页面的 SEO 注入改写为 `fnUpsertMeta` 手动插入（+32~34/−16 行，全部位于 `<script>` 段；`logisticsTerms.vue`、`pntellectualPropertyPolicy.vue` 两文件完全一致）。diff 逐项核对：模板正文零改动；`metaDescription`/`keyWords` 等 SEO 载荷逐字一致（已脚本比对为 True）。按任务书预案继续独立核验：12 组合实际输出全部符合旧站派生期望，视为通过。

## 未执行项

无。任务书要求的全部可执行项已执行。

## 可复现步骤

```sh
# 1) 全新独立副本
git clone https://github.com/sumorang/medwish-nuxt-shop.git qa-src
cd qa-src && git checkout 2c2e7ae55009b014807d23739c14c9854d202951

# 2) 隔离环境（构建前设置，后续步骤保持）
export NUXT_API_INTERNAL_BASE=http://127.0.0.1:1   # Windows PowerShell: $env:NUXT_API_INTERNAL_BASE='http://127.0.0.1:1'

pnpm install --frozen-lockfile
pnpm typecheck
pnpm exec nuxt build
# 先核实 .output/server/chunks/_/nitro.mjs 中 apiInternalBase 为 http://127.0.0.1:1 再继续
node scripts/postbuild.mjs
node --test --test-concurrency=1 tests/b1-about-contact.test.mjs
pnpm test:site

# 3) 真实旧站对照（旧站仓库只读 archive 抽取，勿切换原工作区）
git -C <medwish-shop> archive --format=zip -o legacy.zip 10733e0af12cd3d5d6d153ae0355d40d6abd74ac src/views/shop/static
# 解包后：
LEGACY_SHOP_DIR=<解包目录>/src/views/shop/static node --test --test-concurrency=1 \
  tests/b1-policy-pages.test.mjs tests/b1-about-contact.test.mjs tests/b1-certifications-level-rules.test.mjs
```

## 备注

- 任务书引用的 B1 计划 GitHub 行号 L500-510 在提交 `600d78a` 上不存在（该文件共 347 行）；实际 SEO 规则表位于该提交 L108-123，本报告期望值已按实际内容记录。
- 12 组合抽查脚本与全部日志存于 `d:\git\1medwish\qa-b16-2c2e7ae\evidence\`（expectations.md、spot-check-12combos.mjs/.log、b1-about-contact.log、test-site.log、legacy-compare.log、本报告），均位于仓库之外。
- 旧站对照的指纹失配建议项目组知悉：内置快照滞后于固定提交（旧站 SEO 注入机制已重构）。若后续以 `10733e0` 为唯一基准，需同步更新快照或放宽指纹断言；本次未修改任何跟踪文件。
