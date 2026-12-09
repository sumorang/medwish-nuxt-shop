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
│   └── api.ts               # API 请求层（SSR 内网 / CSR 代理）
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
│   └── index.ts             # SiteConfig / DeviceInfo 类型
├── nginx/
│   └── staging.conf         # Staging Nginx 配置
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

# 4. 配置环境变量
export NUXT_API_INTERNAL_BASE=http://127.0.0.1:8080   # Java 后端内网地址
export NUXT_PUBLIC_API_BASE=/prod-api
export NUXT_PUBLIC_SITE_ORIGIN=https://www.medwish.com

# 5. 启动 SSR 服务（建议用 pm2 / systemd 守护）
PORT=3000 node .output/server/index.mjs
# 或
pm2 start .output/server/index.mjs --name medwish-nuxt-shop

# 6. Nginx 反向代理（参考 nginx/staging.conf）
```

**部署要点**：
- `.output` 产物**自包含**（服务端依赖已内联，无外部 node_modules 依赖），可直接复制到 Linux 运行。
- 服务端依赖在构建时内联（`nitro.externals.trace: false`），这是为了规避 Windows 构建环境 junction 失效问题，同时让产物可移植。

---

## 核心机制

### 多站点识别
- 服务端中间件 `server/middleware/site.ts` 按请求路径识别：`/mx` 或 `/mx/*` → 墨西哥站，其余 → 主站。
- 站点信息写入 `event.context.site`，经 `useState` 序列化到 payload，客户端水合读取同一值 → SSR/CSR 一致。
- 不使用模块级全局变量保存站点，并发请求隔离（已实测：20 并发 0 串站）。

### PC/H5 设备识别
- 服务端中间件 `server/middleware/device.ts` 按 UA 估算设备类型与预估宽度。
- 与旧项目逻辑对齐：手机（iphone/android mobile）→ mobile(375px)；平板（ipad/android 非 mobile）→ pc(768px)；桌面 → pc(1920px)。
- 组件切换遵循旧项目 `winW > 750 → PC` 规则；SSR 用预估宽度保证与水合一致。
- `mounted` 后读取真实 `window.innerWidth` 更新，跨越阈值时切换。

### API 请求层
- SSR：`runtimeConfig.apiInternalBase`（内网地址，私有，不暴露）。
- CSR：`runtimeConfig.public.apiBase`（`/prod-api` 代理）。
- 请求头按请求隔离（cookie/authorization 仅透传，不存全局状态）。

---

## 测试页面
| 路径 | 说明 |
|---|---|
| `/` `/index` | 主站首页 |
| `/mx` `/mx/` `/mx/index` | 墨西哥站首页 |
| `/ssr-test` | SSR/设备/Pinia 测试页 |
| `/api/health` | 健康检查 JSON |

---

## 防收录（staging）
- Nginx 层：IP 白名单 + Basic Auth（双保险，见 `nginx/staging.conf`）。
- HTTP 头：`X-Robots-Tag: noindex, nofollow`。
- **不使用** `robots.txt Disallow: /`（避免爬虫无法读取 noindex）。
