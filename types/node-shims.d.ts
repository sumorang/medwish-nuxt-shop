/**
 * 最小 Node 运行时类型声明
 *
 * 当前项目未安装 @types/node（不新增依赖），且 .nuxt/tsconfig.json 中 "types": []。
 * 这里仅声明服务端/构建配置实际使用的 node:* 模块与 process.env 结构，
 * 使 `pnpm typecheck`（tsc --noEmit）在严格模式下可执行；业务代码禁止依赖 any 绕过检查。
 */

declare const process: {
  env: Record<string, string | undefined>
  readonly NODE_ENV?: string
}

declare module 'node:fs' {
  export function existsSync(path: string): boolean
  export function readFileSync(path: string, encoding: 'utf8'): string
  export function statSync(path: string): { mtimeMs: number }
  export function readdirSync(
    path: string,
    options: { recursive: true; withFileTypes: true }
  ): Array<{
    name: string
    isDirectory(): boolean
    parentPath?: string
    path?: string
  }>
}

declare module 'node:path' {
  export function resolve(...segments: string[]): string
  export function dirname(path: string): string
  export function join(...segments: string[]): string
  export function relative(from: string, to: string): string
  export const sep: string
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string
}
