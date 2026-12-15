# medwish-nuxt-shop

Medwish 电商网站 Nuxt SSR 改造项目 - 独立 Nuxt 3 SSR 应用（Phase 1 基础框架）。

> 本项目独立于旧 Vue + Vite 项目（`shop`），不修改、不覆盖旧项目代码。
> 项目位置：`D:\git\1medwish\medwish-nuxt-shop`（与旧项目 `shop` 平级）。

---

## 技术栈与版本

| 项 | 版本 | 说明 |
|---|---|---|
| Node.js | **20.20.0**（`.nvmrc` 锁定） | Nuxt 3.21.11 要求 `^20.19.0 \|\| >=22.12.0`，当前环境 20.20.0 满足 |
| 包管理 | **pnpm 9.15.0**（`packageManager` 锁定） | — |
| Nuxt | **3.21.11**（精确锁定） | Nuxt 3 最新稳定版 |
| Vue | 3.5.13 | 随 Nuxt |
| Pinia | 3.0.4 + @pinia/nuxt 0.11.3 | SSR 状态管理 |
| Nitro | 2.14.0 | 服务端引擎（随 Nuxt） |
| 渲染模式 | SSR | 真正的服务端渲染 |

### Node 版本选择说明
- **选择 Node 20.20.0**：Nuxt 3.21.11 engines 要求 `^20.19.0 || >=22.12.0`，当前开发/构建环境 Node 20.20.0 满足 `^20.19.0`。
- **不选 Node 22/24/26**：当前环境为 20，且 20 是维护期 LTS，生产稳定；为避免开发/构建/生产环境不一致风险，统一使用 20。
- **不选 Node 26**：Node 26 目前不是 LTS（Node 偶数版本发布后次年 10 月才转 LTS），不满足生产环境用 LTS 的原则。
- 版本一致性：`.nvmrc`、`package.json` `engines`、`packageManager` 三处一致，开发/构建/生产统一。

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
└── scripts/
    └── postbuild.mjs        # 构建后验证脚本
```

---

## 本地启动

```bash
# 1. 切换 Node 版本（建议使用 nvm）
nvm use 20.20.0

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

---

## Linux 生产部署

```bash
# 1. 安装 Node 20（与 .nvmrc 一致）和 pnpm 9
# 2. 拉取代码
git clone <repo> medwish-nuxt-shop && cd medwish-nuxt-shop

# 3. 安装依赖 + 构建
pnpm install
pnpm build

# 4. 配置环境变量（默认值已统一，不配置亦可运行）
export NUXT_API_INTERNAL_BASE=http://43.130.53.83:8080   # 服务端私有：Java 后端地址
export NUXT_PUBLIC_API_BASE=/dev-api                     # 客户端公开：固定 /dev-api
export NUXT_PUBLIC_API_TIMEOUT=30000                     # 客户端公开：请求超时（毫秒）
export NUXT_PUBLIC_SITE_ORIGIN=https://www.medwish.com   # 客户端公开：站点正式域名
export NUXT_PUBLIC_SITE_ENV=prod                         # 首选：站点环境 prod / staging / dev（启动时注入即生效，无需重新 build）
export NUXT_MX_HOSTS=                                    # 可选：MX 独立域名白名单（逗号分隔或 JSON 数组）

# 5. 启动 SSR 服务（建议用 pm2 / systemd 守护）
PORT=3000 node .output/server/index.mjs
# 或
pm2 start .output/server/index.mjs --name medwish-nuxt-shop

# 6. Nginx 反向代理（参考 nginx/staging.conf）
```

**部署要点**：
- `.output` 产物**自包含**（服务端依赖已内联，无外部 node_modules 依赖），可直接复制到 Linux 运行。
- 服务端依赖在构建时内联（`nitro.externals.trace: false`），这是为了规避 Windows 构建环境 junction 失效问题，同时让产物可移植。
- **多站点运行时环境**：`NUXT_PUBLIC_SITE_ENV`（首选）或兼容别名 `NUXT_SITE_ENV` 在启动 Nitro 进程时读取；服务端启动时即按最终环境对完整 MX Host 白名单执行 `assertDevMxHosts`（dev 环境注入正式 MX Host 会拒绝启动），请求期间保持 `runtimeConfig` 只读，通过 `event.context` → `useState('site-env')` / `useState('mx-allowed-hosts')` 序列化下发客户端，保证服务端响应头（`X-Robots-Tag`）与客户端 SPA 路由切换读取同一环境。构建默认 prod 时，启动 staging 只需在启动命令前设置 `NUXT_PUBLIC_SITE_ENV=staging`，无需重新构建。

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
| `NUXT_PUBLIC_API_TIMEOUT` | `30000` | 客户端公开 | 默认请求超时时间（毫秒），可在单次请求 `options.timeout` 覆盖 |
| `NUXT_PUBLIC_SITE_ORIGIN` | `https://www.medwish.com` | 客户端公开 | 站点正式域名（Canonical 等用途） |
| `NUXT_PUBLIC_SITE_ENV` | `dev`（dev）/ `prod`（build） | 客户端公开 | **首选**站点环境变量（`prod` / `staging` / `dev`），启动 Nitro 时读取并同步至客户端；兼容别名 `NUXT_SITE_ENV`（同时设置时 `NUXT_PUBLIC_SITE_ENV` 优先） |
| `NUXT_PUBLIC_MX_ALLOWED_HOSTS` / `NUXT_MX_HOSTS` | 空 | 客户端公开 | MX 独立域名白名单，启动 Nitro 时读取，SSR 经 `useState('mx-allowed-hosts')` 下发客户端 |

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
