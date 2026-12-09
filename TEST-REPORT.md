# Phase 1 实际测试报告

> 测试环境：Windows 11 / Node 20.20.0 / pnpm 9.15.0
> 测试方式：实际运行 `pnpm dev`（开发）与 `pnpm build && node .output/server/index.mjs`（生产），通过 HTTP 请求验证。
> 所有结果均为实际执行结果，未伪造。

---

## A. 项目基础

| 项 | 结果 | 证据 |
|---|---|---|
| 项目名称为 medwish-nuxt-shop | ✅ | package.json `name: medwish-nuxt-shop` |
| Node 版本选择合理且实际运行通过 | ✅ | Node 20.20.0，Nuxt 3.21.11 engines `^20.19.0` 满足，dev/build/start 均通过 |
| pnpm 版本明确 | ✅ | pnpm 9.15.0，`packageManager: pnpm@9.15.0` |
| package.json 依赖版本锁定 | ✅ | 全部精确版本（无 `^`/`~`）：nuxt 3.21.11, vue 3.5.13, pinia 3.0.4, @pinia/nuxt 0.11.3, entities 6.0.1 |
| pnpm-lock.yaml 已生成 | ✅ | 存在并已提交 |
| .nvmrc 与实际 Node 一致 | ✅ | `.nvmrc: 20.20.0` |
| pnpm install 成功 | ✅ | `Done in 6.1s` |
| 开发环境启动成功 | ✅ | `pnpm dev` → Nuxt 3.21.11, Vite client/server built |
| 生产构建成功 | ✅ | `pnpm build` → `✨ Build complete!`，产物 `.output` 1.15 MB |
| 生产模式 SSR 启动成功 | ✅ | `node .output/server/index.mjs` → `Listening on http://[::]:PORT` |

---

## B. SSR 页面（生产模式实测）

| 路径 | HTTP 状态 | 结果 |
|---|---|---|
| `/` | 200 | ✅ |
| `/index` | 200 | ✅ |
| `/mx` | 200 | ✅ |
| `/mx/` | 200 | ✅ |
| `/mx/index` | 200 | ✅ |
| `/ssr-test` | 200 | ✅ |
| `/api/health` | 200 | ✅ |
| `/fake-404`（不存在页面） | **404** | ✅ 真实 404，非 200 |

**SSR HTML 源码验证**（`Invoke-WebRequest` 直接读取 HTTP 返回 HTML，非浏览器渲染后 DOM）：
- ✅ HTML 含完整 `<div id="__nuxt">` 及渲染后内容
- ✅ 服务端输出页面标题、站点信息、Pinia 实例 ID、请求路径
- ✅ 非整页 ClientOnly（HTML 源码含实际文本"当前请求路径"等）
- ✅ payload 中 `serverRendered: true`

---

## C. 多站点（生产模式实测）

| 测试 | 结果 |
|---|---|
| 主站 `/` 识别为 Medwish/main/USD/en | ✅ |
| MX 站 `/mx/` 识别为 Medwish Mexico/mx/MXN/es | ✅ |
| `/mx` 无尾斜杠正确处理 | ✅ 200，无错误跳转循环 |
| `/mx/index` 正确处理 | ✅ 200（alias 实现） |
| **并发隔离：10 主站 + 10 MX 站同时请求** | ✅ 主站 10/10 正确，MX 10/10 正确，**串站 0** |
| 模块级站点状态污染 | ✅ 无（站点信息存 event.context + useState） |

---

## D. 设备识别（生产模式实测）

| UA | 识别结果 | 预估宽度 | 结果 |
|---|---|---|---|
| Windows Chrome（PC） | pc | 1920px | ✅ |
| iPhone | mobile | 375px | ✅ |
| iPad | pc | 768px | ✅（按旧项目 winW>750 规则归 PC） |
| Android 手机（含 Mobile） | mobile | 375px | ✅ |
| SSR 与客户端首次水合一致 | — | — | ✅（useState 序列化同一值） |
| mounted 后读取真实宽度 | — | — | ✅（app.vue resize 监听） |

---

## E. API 与 Store

| 项 | 结果 |
|---|---|
| 服务端 API 地址用私有 `runtimeConfig.apiInternalBase` | ✅ nuxt.config.ts 顶层私有键 |
| 客户端 API 用 `/prod-api` | ✅ `runtimeConfig.public.apiBase` |
| 后端内网地址未泄露到客户端 | ✅ `apiInternalBase` 不在 public 中 |
| 请求头按请求隔离 | ✅ plugins/api.ts 每次请求构建 headers，仅透传不存全局 |
| Pinia SSR 水合正常 | ✅ payload 含 `requestCount`/`instanceId`，水合后保留 |
| 不同请求 Store 状态互不污染 | ✅ Nuxt 每请求独立 Pinia 实例（并发测试验证） |

---

## F. Nginx 与安全

| 项 | 结果 |
|---|---|
| staging Nginx 配置完整 | ✅ `nginx/staging.conf` |
| `/system/` 用 `^~` 独立保护 | ✅ `location ^~ /system/` |
| `/system/` 部署方式 | ⚠️ 已确认为 RuoYi 后台（独立前端项目），staging.conf 提供静态目录/proxy_pass 两种方式，需运维按现网确认后替换 |
| `/prod-api/` 代理路径映射明确 | ✅ `/prod-api/xxx → http://java_api/xxx`（去前缀） |
| staging 访问验证已启用 | ✅ IP 白名单 + Basic Auth（双保险，非注释） |
| staging noindex 已启用 | ✅ `X-Robots-Tag: noindex, nofollow`，未用 robots.txt Disallow |
| 静态资源与 HTML 缓存区分 | ✅ `/_nuxt/` 30d immutable；HTML `no-cache` |
| 未修改生产环境配置 | ✅ 仅提供 staging.conf，未触碰生产 |

---

## 遇到的问题及解决（如实记录）

| 问题 | 原因 | 解决 |
|---|---|---|
| Pinia 水合报错 `obj.hasOwnProperty is not a function` | `@pinia/nuxt 0.9.0` + `pinia 2.3.1` 与 Nuxt 3.21 的 devalue 序列化不兼容 | 升级 `pinia 3.0.4` + `@pinia/nuxt 0.11.3` |
| `/mx/index` 500 | Nuxt `pages/mx/index.vue` 只生成 `/mx`，不匹配 `/mx/index` | `definePageMeta({ alias: ['/mx/index'] })` |
| 不存在页面返回 500 而非 404 | Pinia 水合 bug 导致 error 页渲染失败 | 升级 Pinia 后恢复真实 404 |
| 生产模式 500 `entities/escape` 找不到 | Windows + pnpm 下 Nitro 依赖追踪生成 junction，指向缓存/旧项目，且 entities 版本错乱 | ① `.npmrc` 加 `shamefully-hoist` ② `entities 6.0.1` 加为直接依赖 ③ `nitro.externals.trace: false` 全内联，产物自包含 |

---

## 未完成事项及风险清单

> **说明**：第 2、4、5 项为部署阶段配置，已确认**暂缓处理**，待进入部署/上线阶段（Phase 6）时再根据实际情况补充，不影响 Phase 1 已完成的开发成果。

| # | 事项 | 说明 | 建议 |
|---|---|---|---|
| 1 | **项目位置** | 项目已迁移至独立目录 `D:\git\1medwish\medwish-nuxt-shop`，与旧项目 `shop` 平级，不污染旧项目仓库 | 已在新位置重新 `pnpm install` + `pnpm build` 验证通过，无需其他处理 |
| 2 | **/system/ 部署方式**（暂缓） | 已从源码确认为 ruoyi-vue-plus 后台管理系统（独立前端项目），现网 Nginx 具体映射方式不在前端代码中 | **暂缓**。staging.conf 已给出两种部署方式及确认命令，部署前由运维确认后替换 |
| 3 | **Java 后端内网地址** | `apiInternalBase` 默认 `127.0.0.1:8080` | 生产部署时按实际填写 |
| 4 | **Basic Auth 密码文件**（暂缓） | `/etc/nginx/.htpasswd_staging` 需运维创建 | **暂缓**。部署 staging 时由运维创建 |
| 5 | **staging IP 白名单**（暂缓） | 配置中为占位 IP 段 | **暂缓**。部署 staging 时替换为公司实际出口 IP |
| 6 | **全内联构建的副作用** | `nitro.externals.trace: false` 使产物自包含，但未来若引入原生模块（如 sharp）需改为按需外部化 | 后续按需调整 |
| 7 | **dev 模式 EPERM watch 警告** | Windows 上 Nuxt dev 文件监听偶发 `EPERM: operation not permitted, watch` | 不影响功能，生产无此问题；可忽略或调整编辑器 |
| 8 | **Nuxt 4 升级路径** | 当前用 Nuxt 3（用户指定），Nuxt 4 已发布 | 后续可评估升级，需 Node ≥22 |
