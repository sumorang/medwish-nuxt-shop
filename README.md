# medwish-nuxt-shop

Medwish 电商网站 Nuxt SSR 改造项目 - 独立 Nuxt 3 SSR 应用。

> 本项目独立于旧 Vue + Vite 项目（`medwish-shop`），不修改、不覆盖旧项目代码。旧站仅作只读对照，固定复核提交 `10733e0af12cd3d5d6d153ae0355d40d6abd74ac`。

---

## 项目文档入口

开始任何新任务前，请先阅读以下三份文件：

- [AGENTS.md](./AGENTS.md) — AI 协作规则入口：任务分工、开始任务流程、实现与复核约定、交付边界。
- [docs/MIGRATION.md](./docs/MIGRATION.md) — 唯一进度表：当前批次状态、基准与证据、逐路由跟踪与未结事项。
- [PROJECT-DOCUMENT-INDEX.md](./PROJECT-DOCUMENT-INDEX.md) — 项目文档导航：逐份核查 Git 跟踪的 Markdown，区分生效规则、实施计划、验收证据与历史资料。

---

## 技术栈与版本

| 项 | 版本 | 说明 |
|---|---|---|
| Node.js | `.nvmrc` 锁定 **24.24.0**，`engines.node` 要求 `>=24.0.0 <25.0.0` | Nuxt 3.21.11 要求 `^20.19.0 \|\| >=22.12.0`；开发与运行环境统一使用 Node 24 |
| 包管理 | **pnpm 9.15.0**（`packageManager` 锁定） | 开发与构建统一使用 pnpm 9.15.0 |
| Nuxt | **3.21.11**（精确锁定） | Nuxt 3 最新稳定版 |
| Vue | 3.5.13 | 随 Nuxt |
| Pinia | 3.0.4 + @pinia/nuxt 0.11.3 | SSR 状态管理 |
| Nitro | 2.14.0 | 服务端引擎（随 Nuxt） |
| 渲染模式 | SSR | 真正的服务端渲染 |

### Node 版本生命周期与当前约定
- **Node 20 已结束官方支持（EOL）**：Node 20 已不再是受官方维护的 LTS 版本，项目开发与运行环境不再支持 Node 20。
- **统一使用 Node 24.24.0**：`.nvmrc` 锁定 `24.24.0`，`package.json` 中 `engines.node` 统一为 `>=24.0.0 <25.0.0`。Node 24 已于 2026-10-20 进入 **Maintenance LTS**，仍处于官方支持期；Node 26 虽已进入 Active LTS，但不在 `>=24.0.0 <25.0.0` 允许范围内，本项目暂不切换至 Node 26。
- **包管理器统一为 pnpm 9.15.0**：以 `package.json` 中 `packageManager: "pnpm@9.15.0"` 为准。
- **安装依赖前先确认版本**：开发人员须先执行 `node -v` 与 `pnpm -v` 确认版本符合要求（Node `24.24.0` / `>=24.0.0 <25.0.0`，pnpm `9.15.0`），再执行 `pnpm install` 安装依赖。

---

## 目录结构

```
medwish-nuxt-shop/
├── app.vue                  # 根组件（含客户端设备宽度监听）
├── error.vue                # 错误页（真实 404/500）
├── nuxt.config.ts           # Nuxt 配置（SSR/runtimeConfig/Nitro 内联）
├── package.json
├── pnpm-lock.yaml           # 依赖锁定（提交）
├── .nvmrc                   # Node 版本锁定
├── .npmrc                   # pnpm hoist 配置
├── .env.example             # 环境变量示例
├── tsconfig.json
├── pages/
│   ├── index.vue            # 主站首页 /（alias /index）
│   ├── mx/
│   │   └── index.vue        # 墨西哥站首页 /mx（alias /mx/index）
│   └── ssr-test.vue         # SSR 测试页
├── components/
│   └── SiteInfoCard.vue     # 站点信息展示组件
├── composables/
│   ├── useSite.ts           # 站点识别（SSR/CSR 一致）
│   └── useDevice.ts         # 设备识别（SSR/CSR 一致）
├── layouts/
│   └── default.vue
├── middleware/              # （预留）路由中间件
├── plugins/
│   └── api.ts               # API 请求层（SSR 直连 / CSR 代理，请求级隔离）
├── stores/
│   └── app.ts               # 最小化 app Store（测试用）
├── server/
│   ├── middleware/
│   │   ├── site.ts          # 服务端站点识别（/ 与 /mx）
│   │   └── device.ts        # 服务端设备识别（UA 估算）
│   └── api/
│       └── health.get.ts    # 健康检查 /api/health
├── assets/
│   └── styles/
│       └── main.css         # 全局基础样式
├── public/                  # 静态资源
├── types/
│   ├── index.ts             # SiteConfig / DeviceInfo 类型
│   └── api.ts               # API 请求 / 响应 / ApiError 类型（无 any）
├── nginx/
│   └── staging.conf         # Staging Nginx 配置（/dev-api/ 代理）
├── scripts/
│   └── postbuild.mjs        # 构建后验证脚本
├── tests/
│   ├── helpers/             # 12 类 Head 契约、CDP 浏览器会话、HTTP/产物解析、40 路 Socket 并发屏障
│   ├── seo-spa.test.mjs     # M3.3 浏览器 SPA SEO 专项（A–E、C1–C6、C5-a/b-1/b-2/c、M33-D1 复现）
│   ├── seo-concurrency.test.mjs # M3.3 40 路真实重叠并发 SSR（连续 3 轮 + X-Forwarded-Host 伪造）
│   └── run-all.mjs          # pnpm test:site 串行入口
├── AGENTS.md                # AI 协作规则入口（任务分工、边界、交接）
├── docs/MIGRATION.md        # SSR 迁移唯一进度表（批次状态与逐路由跟踪）
└── PROJECT-DOCUMENT-INDEX.md # 项目文档索引（导航，不维护进度）
```

---

## 本地启动

```bash
# 1. 切换并确认 Node 与 pnpm 版本（建议使用 nvm，须先确认版本再安装依赖）
nvm use 24.24.0
node -v   # 应为 v24.24.0（符合 >=24.0.0 <25.0.0）
pnpm -v   # 应为 9.15.0

# 2. 安装依赖
pnpm install

# 3. 复制环境变量（可选，默认即可）
cp .env.example .env

# 4. 开发模式启动
pnpm dev
# 访问 http://localhost:3000/

# 5. 生产构建
pnpm build

# 5.1 TypeScript 类型检查（不依赖 nuxt.config 的 typeCheck 开关）
pnpm typecheck

# 6. 生产模式启动
pnpm start          # 默认端口 3000，可用 PORT=3200 pnpm start 指定
```

`pnpm dev` 默认开启商品列表 SSR，本地直接访问 `/product`、`/ce-product`、`/fda-product` 及对应 `/mx/` 路径即可查看，无需额外配置 `.env`。需要核对未启用状态时，可以显式设置 `NUXT_PUBLIC_CATALOG_ENABLED=false` 或 `NUXT_PUBLIC_HYBRID_HANDOFF_ENABLED=false` 并重启。生产构建和启动的默认开关仍关闭，商品分类 slug 清单仍须显式审核配置；完整新旧站交接须使用混合网关，非单独 Nuxt 开发服务。

---

## Linux 生产部署

### 方式一：构建机产出 `.output` 后直接交付（推荐）

构建产物 `.output` 已完全自包含（所有服务端 JS 依赖均已内联，**不需要在服务器上安装 `node_modules` 或任何额外 Runtime Dependencies**）：

```bash
# 1. 在构建机执行生产构建（会自动执行 scripts/postbuild.mjs 静态扫描与隔离目录启动验证）
pnpm install
pnpm build

# 2. 只将 .output 目录复制到 Linux 服务器（例如 /opt/medwish-nuxt-shop/.output）
#    不需要复制源码、package.json、pnpm-lock.yaml 或 node_modules
rsync -az --delete .output/ user@server:/opt/medwish-nuxt-shop/.output/

# 3. 在 Linux 服务器上配置运行时环境变量（运行环境要求 Node >=24.0.0 <25.0.0，统一使用 24.24.0）
cd /opt/medwish-nuxt-shop/.output
export NUXT_API_INTERNAL_BASE=http://43.130.53.83:8080   # 服务端私有：Java 后端地址
export NUXT_PUBLIC_SITE_ORIGIN=https://www.medwish.com   # 客户端公开：站点正式域名（Canonical Origin）
export NUXT_PUBLIC_SITE_ENV=prod                         # 站点环境 prod / staging / dev（启动时注入即生效，无需重新 build）
export NUXT_MX_HOSTS=                                    # 可选：MX 独立域名白名单（逗号分隔或 JSON 数组）

# 4. 启动 SSR 服务（工作目录可为 .output 或任意目录）
PORT=3000 HOST=127.0.0.1 node server/index.mjs
# 或
pm2 start /opt/medwish-nuxt-shop/.output/server/index.mjs --name medwish-nuxt-shop
```

### 方式二：在 Linux 服务器上拉取源码构建

```bash
git clone <repo> medwish-nuxt-shop && cd medwish-nuxt-shop
pnpm install
pnpm build
export NUXT_PUBLIC_SITE_ENV=prod
PORT=3000 node .output/server/index.mjs
```

**部署要点**：
- **交付范围**：仅需 `.output/`（含 `nitro.json`、`public/`、`server/index.mjs`、`server/chunks/**`）。运行时唯一外部依赖是 **Node.js 标准库**（`node:*`），运行环境要求 Node `>=24.0.0 <25.0.0`（统一使用 `24.24.0`，已在 M3.3/M3.3.1/M3.3.2 实测通过）。
- **完全自包含**：Vite SSR（`environments.ssr.resolve.noExternal = true`）与 Nitro Rollup（`externals.trace: false` + 高优先级函数 matcher `inline`）将所有第三方依赖内联到 `server/chunks/**`，产物中不残留 `file://D:/...` 等构建机绝对路径或外部裸包导入。
- **Nginx 与 `/dev-api` 约定不变**：生产环境不启用 Vite 开发代理，浏览器请求固定走同源 `/dev-api/*`，由 Nginx `location /dev-api/` 剥离前缀转发至 `NUXT_API_INTERNAL_BASE`（参考 `nginx/staging.conf`）；Nginx 需通过 `proxy_set_header Host $host;` 传递真实 Host 供多站点识别。
- **多站点运行时环境**：`NUXT_PUBLIC_SITE_ENV`（首选）或兼容别名 `NUXT_SITE_ENV` 在启动 Nitro 进程时读取；服务端启动时即按最终环境对完整 MX Host 白名单执行 `assertMxHostConfig`（`NUXT_MX_HOSTS` 仅支持精确 Host，禁止通配符 `*` 与 URL 格式；dev 环境注入正式 MX Host，或 dev/staging/prod 任意环境下 MX Host 与主站白名单规范化后重复时均拒绝启动），请求期间保持 `runtimeConfig` 只读，通过 `event.context` → `useState('site-env')` / `useState('mx-allowed-hosts')` 序列化下发客户端，保证服务端响应头（`X-Robots-Tag`）与客户端 SPA 路由切换读取同一环境。构建默认 prod 时，启动 staging 只需在启动命令前设置 `NUXT_PUBLIC_SITE_ENV=staging`，无需重新构建。

---

## 核心机制

### 多站点识别
- 服务端中间件 `server/middleware/site.ts` 按请求 Host 白名单与路径段识别：`MX 独立域名` → `requestBasePath=''`；主站 `/mx` 或 `/mx/*` → `requestBasePath='/mx'`；其余主站路径 → `requestBasePath=''`。
- `app.vue` 首行调用 `useSite()` 作为全局唯一初始化入口：SSR 将 `event.context.site` 同步到 `useState('request-site-context')` 与 `useState('site')`，将 `event.context.mxAllowedHosts` 同步到 `useState('mx-allowed-hosts')`，不依赖业务页面是否调用 `useSitePath()`。
- 客户端 `plugins/site.client.ts` 在 `router.afterEach`（仅 `!failure` 时提交，导航取消/失败不污染上下文）与 `page:finish` 兜底中同步站点状态，保证 SPA 切换与 SSR 水合一致。
- 不使用模块级全局变量保存请求站点，并发请求隔离（已实测：40 路混合并发 0 串站）。

### PC/H5 设备识别
- 服务端中间件 `server/middleware/device.ts` 按 UA 估算设备类型与预估宽度。
- 与旧项目逻辑对齐：手机（iphone/android mobile）→ mobile(375px)；平板（ipad/android 非 mobile）→ pc(768px)；桌面 → pc(1920px)。
- 组件切换遵循旧项目 `winW > 750 → PC` 规则；SSR 用预估宽度保证与水合一致。
- `mounted` 后读取真实 `window.innerWidth` 更新，跨越阈值时切换。

### 环境变量设计
| 环境变量 | 默认值 | 可见性 | 说明 |
|---|---|---|---|
| `NUXT_API_INTERNAL_BASE` | `http://43.130.53.83:8080` | **仅服务端私有** | Java 后端源地址，映射到 `runtimeConfig.apiInternalBase`，供 SSR 直连与 dev 代理使用，绝不暴露到浏览器 |
| `NUXT_PUBLIC_API_BASE` | `/dev-api` | 客户端公开 | 浏览器请求前缀，固定为 `/dev-api`（配置校验强制约束），映射到 `runtimeConfig.public.apiBase` |
| `NUXT_PUBLIC_API_TIMEOUT` | `60000` | 客户端公开 | 默认请求超时时间（毫秒），可在单次请求 `options.timeout` 覆盖；首页 SSR 轮播及顶部广告仍保留独立的 2800ms 渲染预算 |
| `NUXT_PUBLIC_SITE_ORIGIN` | `https://www.medwish.com` | 客户端公开 | 站点正式域名（Canonical 等用途） |
| `NUXT_PUBLIC_SITE_ENV` | `dev`（dev）/ `prod`（build） | 客户端公开 | **首选**站点环境变量（`prod` / `staging` / `dev`），启动 Nitro 时读取并同步至客户端；兼容别名 `NUXT_SITE_ENV`（同时设置时 `NUXT_PUBLIC_SITE_ENV` 优先） |
| `NUXT_PUBLIC_MX_ALLOWED_HOSTS` / `NUXT_MX_HOSTS` | 空 | 客户端公开 | MX 独立域名精确 Host 白名单（禁止通配符与 URL），启动 Nitro 时读取，SSR 经 `useState('mx-allowed-hosts')` 下发客户端 |

### API 请求流程（SSR / CSR 一致）
- **SSR（Nuxt Node 服务端）**：
  1. `plugins/api.ts` 读取私有 `runtimeConfig.apiInternalBase` 作为 `baseURL`。
  2. 业务代码传入相对路径（如 `/shop/pm/productType/44`），直接拼接为 `http://43.130.53.83:8080/shop/pm/productType/44`（不经过 `/dev-api`）。
  3. 每次请求通过 `useRequestEvent()` 读取当前入站请求的 `Cookie` 与 `Authorization`，仅写入本次新建的 `Headers` 实例（`withToken: false` 时不透传 `Authorization`），严禁存入模块级或插件闭包变量，保证并发隔离。
- **CSR（浏览器端）**：
  1. `plugins/api.ts` 读取公开 `runtimeConfig.public.apiBase`（`/dev-api`）作为 `baseURL`。
  2. 请求发送至同源相对路径 `/dev-api/shop/pm/productType/44`。
  3. 开发环境由 `nuxt.config.ts` 中 `vite:extendConfig` 注册的 Vite 代理转发至 `NUXT_API_INTERNAL_BASE` 并剥离 `/dev-api` 前缀；测试/生产环境由 Nginx `location /dev-api/` 剥离前缀后转发至 Java 后端。
  4. Token 优先读取 `sessionStorage['shop_Admin-Token']`（兼容旧站），为空时回退读取同名 Cookie；Cookie 由浏览器同源自动携带。
- **统一规则**：
  - 代理层统一将 `/dev-api/xxx` 重写为 `/xxx`，Nuxt 与代理层均不会重复添加或遗漏前缀。
  - JSON 请求自动设置 `Content-Type: application/json;charset=utf-8`；`FormData` 上传不手动设置 `Content-Type`，由运行时自动生成带 boundary 的头。
  - 统一携带 `Content-Language: en_US`、`Db-Language: en`；HTTP 非 2xx、超时/网络异常、业务 `code !== 200` 分别抛出分类为 `http` / `timeout` / `network` / `business` 的 `ApiError`。

### Nginx 代理规范（`nginx/staging.conf`）
- `location /dev-api/`：`proxy_pass http://java_api_staging/;`（末尾 `/` 剥离 `/dev-api` 前缀），与本地开发代理行为完全一致。
- `location ^~ /system/`：独立保护 RuoYi 后台系统，不被 Nuxt 或 `/dev-api/` 接管。
- 仅修改 staging 配置，不改动现有生产网站 Nginx 配置。

---

## 测试页面
| 路径 | 说明 |
|---|---|
| `/` `/index` | 主站首页 |
| `/mx` `/mx/` `/mx/index` | 墨西哥站首页 |
| `/ssr-test` | SSR/设备/Pinia 测试页（含 Java 后端 SSR 直连与 CSR `/dev-api` 联调验证） |
| `/site-only` | 仅调用 `useSite()`（不调用 `useSitePath()`）的全局上下文与 SPA 同步测试页 |
| `/api/health` | 健康检查 JSON |

---

## 防收录（staging）
- Nginx 层：IP 白名单 + Basic Auth（双保险，见 `nginx/staging.conf`）。
- HTTP 头：`X-Robots-Tag: noindex, nofollow`。
- **不使用** `robots.txt Disallow: /`（避免爬虫无法读取 noindex）。

---

## SEO 与 SPA 自动化测试（M3.3）

所有测试均针对 `pnpm build` 新生成的 `.output/server/index.mjs` 真实 Nitro 子进程执行，零新增 npm 依赖：

```bash
pnpm typecheck
pnpm build
pnpm test:site
```

- **12 类 Head 统一契约**：`title`、`description`、`robots`、`canonical`、`og:title`、`og:description`、`og:url`、`og:site_name`、`og:locale`、`twitter:card`、`twitter:title`、`twitter:description`，以及标签唯一性、三元组逐字一致与 `og:type`。
- **真实浏览器 SPA 验证（`tests/seo-spa.test.mjs`）**：通过 CDP 直连本机 Chrome/Edge（无浏览器时直接失败，不静默跳过），以 `performance.timeOrigin`、主 Frame `frameId`/`loaderId`、主 Frame 导航/加载次数及 HTML 文档请求数证明无整页刷新；MutationObserver 观察 Head 变更时序；覆盖主站/MX 切换、同步/异步导航取消、快速连点与延迟 chunk、SPA 404/500（Nuxt `_middleware.global` fatal 错误链与 `app:error` + `payload.error` 内部错误链）、异步 chunk 加载失败、前进后退与 SSR/Hydration 一致性。
- **40 路并发 SSR 请求验证（`tests/seo-concurrency.test.mjs`）**：使用 `agent: null` + 预建 `net.createConnection` Socket（断言 `req.socket === socket`），40/40 绑定后才释放 Barrier，36 路 prod + 4 路 staging 连续 3 轮达到**客户端在途请求重叠数量峰值 40**（并记录响应头到达重叠窗口），并覆盖 `X-Forwarded-Host` 伪造与 `X-Robots-Tag` 隔离。注：客户端在途重叠用于证明请求同批并发发出且无串站，不直接等同于 Nitro 服务端 SSR 渲染函数的执行并发数。
- **MX 独立域名逻辑路径归一化（M3.3.1 已修复）**：`requestContext.logicalPath` 统一按站点物理路由前缀（`routePrefix`）剥离，与入口前缀 `requestBasePath` 解耦；`useSiteSeo` 与 `error.vue` 直接消费该逻辑路径，MX 独立域名访问 `/mx/` 时 `requestBasePath` 保持 `''`、`logicalPath` 归一为 `'/'`，Title 与 Canonical/`og:url` 正确输出 MX 首页契约（单 `/mx` 前缀）。
