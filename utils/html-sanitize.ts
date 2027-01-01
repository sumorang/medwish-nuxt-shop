import { decodeHTML } from 'entities'

const MAX_RAW_HTML_LENGTH = 200_000

const ALLOWED_TAGS = new Set([
  'p', 'br', 'div', 'span', 'section', 'article',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'pre', 'code', 'hr',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col', 'caption',
  'a', 'img', 'figure', 'figcaption'
])

const VOID_TAGS = new Set(['br', 'hr', 'img', 'col'])

const DROP_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed',
  'applet', 'svg', 'math', 'template', 'noscript', 'form', 'input',
  'textarea', 'select', 'button', 'meta', 'link', 'base', 'title', 'head'
])

const escapeText = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

const escapeAttr = (value: string): string =>
  escapeText(value)
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

/**
 * Validate a URL attribute strictly after HTML entity decoding and whitespace/control stripping.
 * Allows only safe http(s), relative /path (not //), and (for anchors only) mailto/tel.
 */
export function sanitizeRichUrl(raw: string, kind: 'href' | 'src'): string {
  const decoded = decodeHTML(raw).trim()
  if (!decoded) return ''
  // Strip ASCII control characters & whitespace that browsers ignore inside scheme names (e.g. java\tscript:)
  const compact = decoded.replace(/[\u0000-\u0020\u007f]+/g, '')
  if (!compact) return ''
  if (compact.startsWith('#') && kind === 'href') {
    return /^#[a-zA-Z0-9_-]{1,120}$/.test(compact) ? compact : ''
  }
  if (/^\/(?![/\\])/.test(decoded)) {
    return /[\u0000-\u001f\u007f]/.test(decoded) ? '' : decoded
  }
  try {
    const parsed = new URL(compact)
    if (parsed.username || parsed.password) return ''
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href
    if (kind === 'href' && (parsed.protocol === 'mailto:' || parsed.protocol === 'tel:')) return parsed.href
    return ''
  } catch {
    return ''
  }
}

const parsePositiveIntAttr = (raw: string, max: number): string => {
  const decoded = decodeHTML(raw).trim()
  if (!/^\d+$/.test(decoded)) return ''
  const num = Number(decoded)
  return num >= 1 && num <= max ? String(num) : ''
}

const parseAttrs = (attrText: string): Array<[string, string]> => {
  const out: Array<[string, string]> = []
  const re = /([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  for (const match of attrText.matchAll(re)) {
    const name = match[1]?.toLowerCase() ?? ''
    const value = match[2] ?? match[3] ?? match[4] ?? ''
    if (name) out.push([name, value])
  }
  return out
}

const buildSafeAttrs = (tag: string, attrText: string): string => {
  const attrs = parseAttrs(attrText)
  const parts: string[] = []
  let hasExternalHref = false

  for (const [name, rawValue] of attrs) {
    // Reject all event handlers, style, srcdoc, xmlns, etc.
    if (name.startsWith('on') || name === 'style' || name === 'srcdoc' || name === 'formaction') continue

    if (tag === 'a') {
      if (name === 'href') {
        const safe = sanitizeRichUrl(rawValue, 'href')
        if (safe) {
          parts.push(`href="${escapeAttr(safe)}"`)
          if (/^https?:\/\//i.test(safe)) hasExternalHref = true
        }
      } else if (name === 'title') {
        const text = decodeHTML(rawValue).trim().slice(0, 200)
        if (text) parts.push(`title="${escapeAttr(text)}"`)
      }
    } else if (tag === 'img') {
      if (name === 'src') {
        const safe = sanitizeRichUrl(rawValue, 'src')
        if (safe) parts.push(`src="${escapeAttr(safe)}"`)
      } else if (name === 'alt' || name === 'title') {
        const text = decodeHTML(rawValue).trim().slice(0, 300)
        if (text) parts.push(`${name}="${escapeAttr(text)}"`)
      } else if (name === 'width' || name === 'height') {
        const n = parsePositiveIntAttr(rawValue, 4000)
        if (n) parts.push(`${name}="${n}"`)
      }
    } else if (tag === 'td' || tag === 'th') {
      if (name === 'colspan' || name === 'rowspan') {
        const n = parsePositiveIntAttr(rawValue, 20)
        if (n) parts.push(`${name}="${n}"`)
      }
    } else if (tag === 'col') {
      if (name === 'span') {
        const n = parsePositiveIntAttr(rawValue, 20)
        if (n) parts.push(`span="${n}"`)
      }
    }
  }

  if (tag === 'img') {
    if (!parts.some(p => p.startsWith('src="'))) return ''
    if (!parts.some(p => p.startsWith('alt="'))) parts.push('alt=""')
    parts.push('loading="lazy"', 'decoding="async"')
  }
  if (tag === 'a' && hasExternalHref) {
    parts.push('target="_blank"', 'rel="noopener noreferrer"')
  }

  return parts.length ? ' ' + parts.join(' ') : ''
}

/**
 * Strict allowlist HTML sanitizer for backend product descriptions (SSR + CSR identical).
 * - Drops dangerous containers (<script>, <style>, <iframe>, <svg>, <object>, <form>, etc.) WITH contents
 * - Strips all event handlers (on*), inline styles, and unsafe URL schemes (javascript:, data:, vbscript:)
 * - Demotes <h1> to <h2> to preserve single-H1 document hierarchy
 * - Plain text without tags is safely escaped
 */
export function sanitizeProductHtml(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const input = raw.slice(0, MAX_RAW_HTML_LENGTH).trim()
  if (!input) return ''

  // Strip HTML comments and CDATA/processing instructions before tokenizing
  const withoutComments = input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/gi, '')

  const out: string[] = []
  const openStack: string[] = []
  let dropDepth = 0
  let dropTag = ''
  let cursor = 0
  const len = withoutComments.length

  while (cursor < len) {
    const lt = withoutComments.indexOf('<', cursor)
    if (lt < 0) {
      if (dropDepth === 0) out.push(escapeText(decodeHTML(withoutComments.slice(cursor))))
      break
    }

    if (lt > cursor && dropDepth === 0) {
      out.push(escapeText(decodeHTML(withoutComments.slice(cursor, lt))))
    }

    // Find matching '>' respecting quoted attribute values
    let gt = -1
    let quote = ''
    for (let i = lt + 1; i < len; i += 1) {
      const ch = withoutComments[i]
      if (quote) {
        if (ch === quote) quote = ''
      } else if (ch === '"' || ch === "'") {
        quote = ch
      } else if (ch === '>') {
        gt = i
        break
      }
    }

    if (gt < 0) {
      if (dropDepth === 0) out.push(escapeText(decodeHTML(withoutComments.slice(lt))))
      break
    }

    const rawToken = withoutComments.slice(lt + 1, gt)
    const token = rawToken.trim()
    cursor = gt + 1

    const tagMatch = /^(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)([\s\S]*?)\/?$/.exec(token)
    if (!tagMatch) {
      // Malformed "< ..." such as "Temp < 40C": emit original slice as escaped text
      if (dropDepth === 0) out.push(escapeText('<' + rawToken + '>'))
      continue
    }

    const isClosing = tagMatch[1] === '/'
    const rawTag = tagMatch[2]!.toLowerCase()
    const attrPart = tagMatch[3] ?? ''

    if (dropDepth > 0) {
      if (rawTag === dropTag) {
        if (isClosing) {
          dropDepth -= 1
          if (dropDepth === 0) dropTag = ''
        } else if (!token.endsWith('/')) {
          dropDepth += 1
        }
      }
      continue
    }

    if (DROP_CONTENT_TAGS.has(rawTag)) {
      if (!isClosing && !token.endsWith('/') && !['meta', 'link', 'base', 'input', 'embed'].includes(rawTag)) {
        dropDepth = 1
        dropTag = rawTag
      }
      continue
    }

    if (!ALLOWED_TAGS.has(rawTag)) continue

    const outTag = rawTag === 'h1' ? 'h2' : rawTag

    if (isClosing) {
      if (VOID_TAGS.has(outTag)) continue
      const idx = openStack.lastIndexOf(outTag)
      if (idx >= 0) {
        while (openStack.length > idx) {
          out.push(`</${openStack.pop()}>`)
        }
      }
      continue
    }

    const safeAttrs = buildSafeAttrs(outTag, attrPart)
    // Skip <img> without a valid safe src
    if (outTag === 'img' && !safeAttrs) continue

    if (VOID_TAGS.has(outTag)) {
      out.push(`<${outTag}${safeAttrs}>`)
    } else {
      out.push(`<${outTag}${safeAttrs}>`)
      openStack.push(outTag)
    }
  }

  while (openStack.length > 0) {
    out.push(`</${openStack.pop()}>`)
  }

  return out.join('').trim()
}

export const sanitizeRichHtml = sanitizeProductHtml

export function extractPlainTextExcerpt(htmlOrText: unknown, limit = 280): string {
  if (typeof htmlOrText !== 'string') return ''
  const cleaned = sanitizeProductHtml(htmlOrText)
    .replace(/<[^>]+>/g, ' ')
  return decodeHTML(cleaned).replace(/\s+/g, ' ').trim().slice(0, limit)
}
