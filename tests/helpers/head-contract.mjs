import assert from 'node:assert/strict'
import { SEO_KEYS } from './head-fixtures.mjs'

const decodeHtml = (text) => text
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&')

const getAttr = (tag, attr) => {
  const m = tag.match(new RegExp(`\\b${attr}="([^"]*)"`))
  return m ? decodeHtml(m[1]) : null
}

const extractHeadHtml = (html) => {
  const match = html.match(/<head>([\s\S]*?)<\/head>/)
  assert.ok(match, 'HTML must contain <head>...</head>')
  return match[1]
}

const extractHtmlLang = (html) => {
  const m = html.match(/<html\b([^>]*)>/)
  return m ? getAttr(m[1], 'lang') : null
}

/**
 * 从 SSR HTML 解析 12 类 SEO 标签快照（与浏览器 __snapshotHead 输出同构）
 */
export const parseHeadFromHtml = (html) => {
  const head = extractHeadHtml(html)
  const titles = [...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/g)].map((m) => decodeHtml(m[1].trim()))
  const metas = [...head.matchAll(/<meta\b[^>]*>/g)].map((m) => m[0])
  const links = [...head.matchAll(/<link\b[^>]*>/g)].map((m) => m[0])

  const metaByName = (name) => metas.filter((tag) => getAttr(tag, 'name') === name).map((tag) => getAttr(tag, 'content') ?? '')
  const metaByProp = (prop) => metas.filter((tag) => getAttr(tag, 'property') === prop).map((tag) => getAttr(tag, 'content') ?? '')
  const canonicals = links.filter((tag) => getAttr(tag, 'rel') === 'canonical').map((tag) => getAttr(tag, 'href') ?? '')

  const singleOrNull = (arr) => (arr.length === 1 ? arr[0] : null)

  return {
    counts: {
      title: titles.length,
      description: metaByName('description').length,
      robots: metaByName('robots').length,
      canonical: canonicals.length,
      'og:title': metaByProp('og:title').length,
      'og:description': metaByProp('og:description').length,
      'og:url': metaByProp('og:url').length,
      'og:site_name': metaByProp('og:site_name').length,
      'og:locale': metaByProp('og:locale').length,
      'twitter:card': metaByName('twitter:card').length,
      'twitter:title': metaByName('twitter:title').length,
      'twitter:description': metaByName('twitter:description').length
    },
    title: singleOrNull(titles),
    description: singleOrNull(metaByName('description')),
    robots: singleOrNull(metaByName('robots')),
    canonical: singleOrNull(canonicals),
    og: {
      title: singleOrNull(metaByProp('og:title')),
      description: singleOrNull(metaByProp('og:description')),
      url: singleOrNull(metaByProp('og:url')),
      type: singleOrNull(metaByProp('og:type')),
      site_name: singleOrNull(metaByProp('og:site_name')),
      locale: singleOrNull(metaByProp('og:locale'))
    },
    twitter: {
      card: singleOrNull(metaByName('twitter:card')),
      title: singleOrNull(metaByName('twitter:title')),
      description: singleOrNull(metaByName('twitter:description'))
    },
    htmlLang: extractHtmlLang(html)
  }
}

/**
 * 将浏览器 window.__snapshotHead 的数组结构归一化为与 parseHeadFromHtml 一致的快照
 */
export const normalizeBrowserSnapshot = (raw) => {
  if (!raw) throw new Error('Browser snapshot is null/undefined')
  if (raw.og && !Array.isArray(raw.ogTitle)) return raw
  const one = (arr) => (arr.length === 1 ? arr[0].value : null)
  return {
    counts: { ...raw.counts },
    title: raw.titleCount === 1 ? raw.title : null,
    description: one(raw.description),
    robots: one(raw.robots),
    canonical: one(raw.canonical),
    og: {
      title: one(raw.ogTitle),
      description: one(raw.ogDescription),
      url: one(raw.ogUrl),
      type: one(raw.ogType),
      site_name: one(raw.ogSiteName),
      locale: one(raw.ogLocale)
    },
    twitter: {
      card: one(raw.twitterCard),
      title: one(raw.twitterTitle),
      description: one(raw.twitterDescription)
    },
    htmlLang: raw.htmlLang
  }
}

/**
 * 12 类标签数量、值一致性、Canonical / Robots / 站点品牌契约断言
 */
export const assertHeadContract = (snapshot, expected, label = '') => {
  const prefix = label ? `[${label}] ` : ''
  assert.ok(snapshot, `${prefix}snapshot must exist`)

  for (const key of SEO_KEYS) {
    const actualCount = snapshot.counts?.[key]
    const expectedCount = expected.counts[key]
    assert.equal(actualCount, expectedCount, `${prefix}12-key counts mismatch for "${key}": expected ${expectedCount}, got ${actualCount}`)
  }

  assert.equal(snapshot.title, expected.title, `${prefix}title mismatch`)
  assert.equal(snapshot.og.title, expected.og.title, `${prefix}og:title must equal <title>`)
  assert.equal(snapshot.twitter.title, expected.twitter.title, `${prefix}twitter:title must equal <title>`)
  assert.equal(snapshot.title, snapshot.og.title, `${prefix}<title> and og:title must be identical`)
  assert.equal(snapshot.title, snapshot.twitter.title, `${prefix}<title> and twitter:title must be identical`)

  assert.equal(snapshot.description, expected.description, `${prefix}description mismatch`)
  assert.equal(snapshot.og.description, expected.description, `${prefix}og:description mismatch`)
  assert.equal(snapshot.twitter.description, expected.description, `${prefix}twitter:description mismatch`)
  assert.equal(snapshot.description, snapshot.og.description, `${prefix}description and og:description must be identical`)
  assert.equal(snapshot.description, snapshot.twitter.description, `${prefix}description and twitter:description must be identical`)

  assert.equal(snapshot.robots, expected.robots, `${prefix}robots mismatch`)
  assert.equal(snapshot.canonical, expected.canonical, `${prefix}canonical mismatch`)
  assert.equal(snapshot.og.url, expected.canonical, `${prefix}og:url must equal canonical (or both be null)`)
  assert.equal(snapshot.og.site_name, expected.og.site_name, `${prefix}og:site_name mismatch`)
  assert.equal(snapshot.og.locale, expected.og.locale, `${prefix}og:locale mismatch`)
  assert.equal(snapshot.twitter.card, expected.twitter.card, `${prefix}twitter:card mismatch`)
  assert.equal(snapshot.htmlLang, expected.htmlLang, `${prefix}html[lang] mismatch`)

  if (expected.pageType === 'indexable') {
    assert.ok(snapshot.canonical?.startsWith('https://www.medwish.com'), `${prefix}indexable page canonical must use trusted origin`)
    assert.equal(snapshot.robots, null, `${prefix}indexable page must not emit robots meta`)
  } else {
    assert.equal(snapshot.canonical, null, `${prefix}${expected.pageType} must not emit canonical`)
    assert.equal(snapshot.og.url, null, `${prefix}${expected.pageType} must not emit og:url`)
    assert.equal(snapshot.robots, 'noindex, nofollow', `${prefix}${expected.pageType} must emit noindex, nofollow`)
  }
}

export const assertNoStackOrServerPathLeak = (htmlOrText, label = '') => {
  const leakRe = /(file:\/\/[A-Za-z]:\/|[A-Za-z]:[\\/](?:git|Users)[\\/]|\/home\/[^\s<"']+|\/mnt\/[a-z]\/|node_modules[\\/]|ERR_MODULE_NOT_FOUND|Cannot find package|\bat\s+(?:async\s+)?[^\s(]+\s+\([^)]*:\d+:\d+\))/i
  assert.equal(leakRe.test(htmlOrText), false, `${label} must not leak stack traces or server filesystem paths`)
}

/**
 * 校验 MutationObserver 时间线：无错误 Canonical、无 Robots 短暂丢失、无重复 Meta
 */
export const assertHeadTimeline = (timeline, expected, label = '') => {
  const prefix = label ? `[${label}] ` : ''
  assert.ok(Array.isArray(timeline) && timeline.length > 0, `${prefix}MutationObserver timeline must not be empty`)
  const snapshots = timeline.filter((item) => item.type === 'snapshot' || item.type === 'mutation-snapshot').map((item) => item.snapshot)
  assert.ok(snapshots.length >= 2, `${prefix}timeline must include head-attached and DOMContentLoaded/settled snapshots`)

  let domSeen = false
  for (const snap of snapshots) {
    const normalized = normalizeBrowserSnapshot(snap)
    if (snap.phase === 'DOMContentLoaded') domSeen = true
    if (normalized.counts.canonical > expected.counts.canonical) {
      assert.fail(`${prefix}Canonical appeared unexpectedly during ${snap.phase}: ${JSON.stringify(normalized.canonical)}`)
    }
    if (normalized.canonical && normalized.canonical !== expected.canonical) {
      assert.fail(`${prefix}Wrong canonical during ${snap.phase}: ${normalized.canonical}`)
    }
    for (const key of SEO_KEYS) {
      assert.ok(normalized.counts[key] <= expected.counts[key], `${prefix}Duplicate "${key}" during ${snap.phase}: ${normalized.counts[key]}`)
    }
    if (domSeen && expected.robots) {
      assert.equal(normalized.robots, expected.robots, `${prefix}Robots temporarily missing during ${snap.phase}`)
    }
  }
  assert.ok(domSeen, `${prefix}timeline must contain DOMContentLoaded snapshot`)
}
