import { existsSync, readdirSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import type { NuxtPage } from 'nuxt/schema'

const MX_ROUTE_PREFIX = '/mx'
const MX_HOME_ALIAS = '/mx/index'
const MX_NAME_PREFIX = 'mx-'

const isMxSegmentPath = (value: string): boolean => {
  return value === MX_ROUTE_PREFIX || value.startsWith(`${MX_ROUTE_PREFIX}/`)
}

const prefixMxName = (name?: string): string | undefined => {
  if (!name) return name
  if (name.startsWith(MX_NAME_PREFIX)) {
    throw new Error(`[pages:extend] Route name "${name}" must not start with reserved prefix "${MX_NAME_PREFIX}"`)
  }
  return `${MX_NAME_PREFIX}${name}`
}

const collectRouteEntries = (
  routes: NuxtPage[],
  parentPath = '',
  entries: Array<{ fullPath: string, route: NuxtPage }> = []
): Array<{ fullPath: string, route: NuxtPage }> => {
  for (const route of routes) {
    const fullPath = parentPath
      ? `${parentPath.replace(/\/+$/, '')}/${route.path.replace(/^\/+/, '')}`
      : route.path
    entries.push({ fullPath, route })
    if (route.children?.length) {
      collectRouteEntries(route.children, fullPath, entries)
    }
  }
  return entries
}

/**
 * 强校验 pages/mx/ 目录：
 * 实施迁移后 pages/mx/index.vue 必须已删除，且 pages/mx/ 下不允许残留任何其他页面/子目录文件。
 * 若目录存在且包含文件，立即列出完整清单并抛错中断构建，要求人工确认清理，绝不静默忽略。
 */
export const assertLegacyMxPagesRemoved = (rootDir: string): void => {
  const mxDir = resolve(rootDir, 'pages', 'mx')
  if (!existsSync(mxDir)) return
  const entries = readdirSync(mxDir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(rootDir, join(entry.parentPath ?? entry.path ?? mxDir, entry.name)).split(sep).join('/'))
  if (entries.length > 0) {
    throw new Error(
      `[pages:extend] Legacy pages/mx/ directory still contains files and must be removed manually:\n  - ${entries.join('\n  - ')}`
    )
  }
}

/**
 * 克隆主站路由为 MX 路由（不复制 Vue 源码，复用同一 file）：
 * - 顶层 '/' -> '/mx'，name 'index' -> 'mx-index'，alias 仅 ['/mx/index']
 * - 顶层 '/xxx' -> '/mx/xxx'，name 'xxx' -> 'mx-xxx'，不继承主站 alias（避免 alias 冲突）
 * - 子路由保持相对 path，name 加 'mx-' 前缀，不继承主站 alias
 * - 克隆表内完整 path 与 name 唯一，冲突立即抛错中断构建
 */
/** 纯测试用途路由（不克隆为 MX 子路径入口） */
const NON_CLONED_TEST_ROUTES = new Set(['/ssr-test', '/site-only', '/ssr-error-test'])

export const cloneMxRoutes = (routes: NuxtPage[]): NuxtPage[] => {
  const mainRoutes = routes.filter((route) => !NON_CLONED_TEST_ROUTES.has(route.path))
  const cloned = mainRoutes.map((route) => cloneTopLevelMxRoute(route))
  assertUniqueRoutes(cloned, 'MX cloned routes')
  return cloned
}

const cloneTopLevelMxRoute = (route: NuxtPage): NuxtPage => {
  const isRoot = route.path === '/'
  const nextPath = isRoot
    ? MX_ROUTE_PREFIX
    : `${MX_ROUTE_PREFIX}${route.path.startsWith('/') ? route.path : `/${route.path}`}`
  const nextName = isRoot && !route.name ? 'mx-index' : prefixMxName(route.name)
  const cloned: NuxtPage = {
    ...route,
    path: nextPath,
    meta: { ...route.meta, site: 'mx' },
    ...(nextName ? { name: nextName } : {}),
    ...(isRoot ? { alias: [MX_HOME_ALIAS] } : {}),
    ...(route.children ? { children: cloneMxChildren(route.children) } : {})
  }
  if (!isRoot) {
    delete (cloned as { alias?: unknown }).alias
  }
  return cloned
}

const cloneMxChildren = (children: NuxtPage[]): NuxtPage[] => {
  return children.map((child) => {
    const nextName = prefixMxName(child.name)
    const cloned: NuxtPage = {
      ...child,
      path: child.path,
      meta: { ...child.meta, site: 'mx' },
      ...(nextName ? { name: nextName } : {}),
      ...(child.children ? { children: cloneMxChildren(child.children) } : {})
    }
    delete (cloned as { alias?: unknown }).alias
    return cloned
  })
}

const assertUniqueRoutes = (routes: NuxtPage[], label: string): void => {
  const paths = new Set<string>()
  const names = new Set<string>()
  for (const { fullPath, route } of collectRouteEntries(routes)) {
    if (paths.has(fullPath)) {
      throw new Error(`[${label}] Duplicate route path "${fullPath}"`)
    }
    paths.add(fullPath)
    if (route.name) {
      if (names.has(route.name)) {
        throw new Error(`[${label}] Duplicate route name "${route.name}"`)
      }
      names.add(route.name)
    }
  }
}

/**
 * pages:resolved 构建期强断言（任何一条不满足即 throw，中断构建）：
 * 1. 主站 '/'(index) 与 MX '/mx'(mx-index) 同时存在，且 file 绝对路径相同（源码复用）
 * 2. 全表仅 mx-index 的 alias 包含 '/mx/index'；主站 index 等其他路由不得包含 '/mx/index'
 * 3. 非 mx- 路由的 path 与 alias 不得以 '/mx' 或 '/mx/' 开头（段边界，/mxshop 不误判）
 * 4. 全表完整 path 与所有非空 name 唯一，无 'mx-mx-' 双重前缀
 */
export const assertResolvedMxRoutes = (routes: NuxtPage[]): void => {
  const entries = collectRouteEntries(routes)
  const mainIndex = entries.find((item) => item.fullPath === '/' && item.route.name === 'index')
  const mxIndex = entries.find((item) => item.fullPath === MX_ROUTE_PREFIX && item.route.name === 'mx-index')

  if (!mainIndex || !mxIndex) {
    throw new Error('[pages:resolved] Missing main "/" (index) or MX "/mx" (mx-index) route')
  }
  if (!mainIndex.route.file || mainIndex.route.file !== mxIndex.route.file) {
    throw new Error(
      `[pages:resolved] MX home must reuse main page source file: main=${mainIndex.route.file}, mx=${mxIndex.route.file}`
    )
  }

  const paths = new Set<string>()
  const names = new Set<string>()

  for (const { fullPath, route } of entries) {
    if (paths.has(fullPath)) {
      throw new Error(`[pages:resolved] Duplicate route path "${fullPath}"`)
    }
    paths.add(fullPath)

    const isMxRoute = route.name?.startsWith(MX_NAME_PREFIX) ?? false
    if (route.name?.startsWith(`${MX_NAME_PREFIX}${MX_NAME_PREFIX}`)) {
      throw new Error(`[pages:resolved] Double MX name prefix detected: "${route.name}"`)
    }
    if (route.name) {
      if (names.has(route.name)) {
        throw new Error(`[pages:resolved] Duplicate route name "${route.name}"`)
      }
      names.add(route.name)
    }

    const aliases = Array.isArray(route.alias) ? route.alias : (route.alias ? [route.alias] : [])
    if (isMxRoute) {
      if (fullPath !== MX_ROUTE_PREFIX && isMxSegmentPath(fullPath)) {
        // 子路由完整路径天然带父级 /mx 前缀，仅允许 MX 命名空间下的路由
        if (!route.file) {
          throw new Error(`[pages:resolved] MX route "${fullPath}" missing source file`)
        }
      }
      continue
    }

    if (isMxSegmentPath(fullPath)) {
      throw new Error(`[pages:resolved] Main route "${route.name || fullPath}" must not own MX path "${fullPath}"`)
    }
    for (const alias of aliases) {
      if (alias === MX_HOME_ALIAS) {
        throw new Error(`[pages:resolved] Only mx-index may declare alias "${MX_HOME_ALIAS}", found on "${route.name}"`)
      }
      if (isMxSegmentPath(alias)) {
        throw new Error(`[pages:resolved] Main route "${route.name || fullPath}" must not inherit MX alias "${alias}"`)
      }
    }
  }

  const mxIndexAliases = Array.isArray(mxIndex.route.alias)
    ? mxIndex.route.alias
    : (mxIndex.route.alias ? [mxIndex.route.alias] : [])
  if (!mxIndexAliases.includes(MX_HOME_ALIAS)) {
    throw new Error(`[pages:resolved] MX home route must declare alias "${MX_HOME_ALIAS}"`)
  }
}
