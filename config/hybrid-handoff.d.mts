export const MANIFEST_PATH: string
export const HANDOFF_PATH: string
export const HANDOFF_VERSION: number
export interface HandoffManifest { version: number; enabled: boolean; paths: string[] }
export function splitLogical(input: unknown): { path: string; suffix: string } | null
export function createHandoffManifest(paths: readonly string[], enabled: boolean): HandoffManifest
export function loadHandoffManifest(fetcher?: typeof fetch): Promise<HandoffManifest | null>
export function legacyTarget(input: string, manifest: HandoffManifest | null, allowDynamic?: boolean): { path: string; suffix: string; input: string; guest: boolean } | null
export function makeLegacyDocument(input: string, options: { base: '' | '/mx'; manifest: HandoffManifest | null; allowDynamic?: boolean; returnTo?: string }): string | null
export function ssrDocumentFor(input: string, base: string, manifest: HandoffManifest | null, initial?: boolean): string | null
export function safeReturnTarget(input: unknown, manifest: HandoffManifest | null): string | null
export function readLegacyToken(storage?: Pick<Storage, 'getItem'>): string
