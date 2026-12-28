// B1-SNAPSHOT-01(-R2)：统一旧站静态源码来源识别。
// 同一实际目录（内置默认、测试覆盖、独立外部）无论路径写法如何，识别结果必须一致：
//   按文件系统实际语义（realpath + 规范化）比较存在的目录，不做字符串全等，也不无条件转小写。
// 内置样本严格按原始字节校验；外部目录仅接受精确 LF 或 CRLF，混合换行直接报错。
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'

export const LEGACY_STATIC_EOL = 'CRLF'

// file -> { bytes, sha256 }，对应旧站固定提交 10733e0af12cd3d5d6d153ae0355d40d6abd74ac
// 的原文经 LF->CRLF 统一后的指纹；行数按 split(/\r?\n/).length 统计见各测试。
export const LEGACY_STATIC_FINGERPRINTS = {
  'about.vue': { bytes: 21914, sha256: '44676485eab35316f96324a8565dfa9ef7166b162b867aae3f072f3252f841e6' },
  'certifications.vue': { bytes: 13895, sha256: '6bac143da2d55da12134b6afc00d4e882f676d55a4f6ebc30c213d0b25a12ad6' },
  'components/messageForm.vue': { bytes: 6827, sha256: '319d87eaf4e251550cafa072738388bcdb465eed885587090e8702dcdd0de504' },
  'components/messageFormWrap.vue': { bytes: 8591, sha256: '03c94822740d31aae65dd0e686b6f3d7322f03c13a3b6c3971a5fbdd62ece44e' },
  'contactUs.vue': { bytes: 14939, sha256: '288a700896264b47847a2f1f4900c90d0a4c54ce9f6f420da77b4364f397a580' },
  'levelRules.vue': { bytes: 29841, sha256: '8c531939e7c603e1837464a14a07eee6026d49774394e069e9be9a290bca7561' },
  'logisticsTerms.vue': { bytes: 12066, sha256: 'cbc05bb14eac8af30e73af1b14781666bb22bedf00205ffc2cc032c599eb2958' },
  'pntellectualPropertyPolicy.vue': { bytes: 9642, sha256: '9a81c4075acc70018a446a5d0129834023a80ebe4e5122bd87da51f628b4932d' },
  'privacyPolicy.vue': { bytes: 15050, sha256: '73481ef8c2f775517da6e8e1c41ab86537192db78303007ac0a14a9e6255124d' },
  'returnAndRefundPolicy.vue': { bytes: 15791, sha256: '4bf8bbce63dd3e8908a163aeda5887a3cb18cd4a5dc8feed378d2e4e8e373a3b' },
  'shippingPolicy.vue': { bytes: 15243, sha256: 'db8c23c89255bd6feb6c25184f21aad3c731e580ec9f9dcf54583723114cefe2' },
  'termsConditions.vue': { bytes: 14466, sha256: '9b38a74075499da065f89f7e1f013fd9d1254a737afff1e53521ee09ff82f794' },
  'transactionRules.vue': { bytes: 16162, sha256: '70250ae19d3bec4d0ec459ca530f5a036732dd3fcaa051793639f15638f60b4b' },
}

// 拒绝孤立 CR 与 LF/CRLF 混合；返回 'CRLF' | 'LF'
export function detectLegacyEol(buf, label) {
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0x0d) {
      assert.ok(buf[i + 1] === 0x0a, `${label} 存在孤立 CR（非 CRLF），拒绝混排换行`)
      i++
    }
  }
  const hasCRLF = buf.includes('\r\n')
  const bareLF = /(?<!\r)\n/.test(buf.toString('latin1'))
  assert.ok(!(hasCRLF && bareLF), `${label} 同时存在 CRLF 与 LF，拒绝混排换行`)
  return hasCRLF ? 'CRLF' : 'LF'
}

// 统一为 CRLF 计量形式；仅接受精确 LF 或精确 CRLF 输入
export function toLegacyCrlf(buf, label) {
  const eol = detectLegacyEol(buf, label)
  const lf = eol === 'LF' ? buf.toString('utf8') : buf.toString('utf8').replace(/\r\n/g, '\n')
  return Buffer.from(lf.replace(/\n/g, '\r\n'), 'utf8')
}

export function assertLegacyFingerprint(buf, label, { bytes, sha256 }) {
  const actualBytes = buf.length
  const actualSha256 = createHash('sha256').update(buf).digest('hex')
  assert.equal(actualBytes, bytes, `${label} 字节数指纹不一致（实际 ${actualBytes}，期望 ${bytes}）`)
  assert.equal(actualSha256, sha256, `${label} SHA256 指纹不一致（实际 ${actualSha256}）`)
}

// 文件系统实际语义的路径身份：以 realpath 解析结果为准（Windows 下同目录不同写法
// 会被解析到同一实际路径；区分大小写的文件系统上不同目录保持独立）。不做无条件小写。
export function sameLegacyDir(a, b) {
  if (a === b) return true
  let ra
  let rb
  try {
    ra = realpathSync.native(a)
  } catch {
    return false
  }
  try {
    rb = realpathSync.native(b)
  } catch {
    return false
  }
  return ra === rb
}

// 按存在性解析候选目录（原规则：目录本身含静态文件，或为其下 src/views/shop/static）。
// 显式指定但缺失时抛错，绝不退回内置样本。
export function resolveLegacyCandidateDir(rootDir, override) {
  const candidate = isAbsolute(override) ? override : resolve(rootDir, override)
  if (existsSync(resolve(candidate, 'about.vue'))) return candidate
  const nested = resolve(candidate, 'src/views/shop/static')
  if (existsSync(resolve(nested, 'about.vue'))) return nested
  throw new Error(`LEGACY_SHOP_DIR 指定的旧站静态目录不存在: ${candidate}`)
}

// 内置/覆盖样本严格按原始字节校验：不解码、不转换换行。label 标记实际身份。
export function readBundledLegacyStatic(bundledDir, file, kind = 'bundled') {
  const buf = readFileSync(resolve(bundledDir, file))
  const label = `${file} (${kind})`
  assertLegacyFingerprint(buf, label, LEGACY_STATIC_FINGERPRINTS[file])
  return buf
}

// 外部旧站目录读取：纯 LF 或纯 CRLF，统一为 CRLF 计量后校验指纹。
export function readExternalLegacyStatic(externalDir, file, sourceLabel) {
  const buf = readFileSync(resolve(externalDir, file))
  const label = `${file} (${sourceLabel})`
  const crlf = toLegacyCrlf(buf, label)
  assertLegacyFingerprint(crlf, label, LEGACY_STATIC_FINGERPRINTS[file])
  return crlf
}

// 集中来源识别并读取：唯一判定规则为 —— 先按 E > O > B 选读取目录 D，
// 再独立判定 D 的实际身份（bundled / override / external），读取、错误与诊断共用该结果。
export function readLegacyStaticSource({ rootDir, bundledDir, overrideDir, file }) {
  // 保留原始 B 与解析后的 O
  const B = bundledDir
  const O = overrideDir?.trim() ? resolve(rootDir, overrideDir.trim()) : null
  // 选 D：E 优先，其次 O，最后 B；E 显式指定但缺失/缺文件必须报错，绝不退回内置
  let D = B
  const external = process.env.LEGACY_SHOP_DIR?.trim()
  if (external) {
    D = resolveLegacyCandidateDir(rootDir, external)
  } else if (O) {
    D = O
  }
  // 独立判定身份：依次比较 D 与 B、D 与 O
  if (sameLegacyDir(D, B)) {
    return readBundledLegacyStatic(D, file, 'bundled')
  }
  if (O && sameLegacyDir(D, O)) {
    return readBundledLegacyStatic(D, file, 'override')
  }
  return readExternalLegacyStatic(D, file, 'external')
}

// 返回本次实际选择的来源身份（bundled / override / external），供诊断使用。
export function resolveLegacySourceKind({ rootDir, bundledDir, overrideDir }) {
  const B = bundledDir
  const O = overrideDir?.trim() ? resolve(rootDir, overrideDir.trim()) : null
  let D = B
  const external = process.env.LEGACY_SHOP_DIR?.trim()
  if (external) {
    D = resolveLegacyCandidateDir(rootDir, external)
  } else if (O) {
    D = O
  }
  if (sameLegacyDir(D, B)) return 'bundled'
  if (O && sameLegacyDir(D, O)) return 'override'
  return 'external'
}
