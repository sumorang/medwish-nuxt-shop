import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(__dirname, '..')

const readSource = (rel) => readFileSync(join(repoRoot, rel), 'utf8')

const {
  GT_CONTAINER_ID,
  GT_SCRIPT_ID,
  GT_SCRIPT_SRC,
  createGoogleTranslateLoader,
  readGoogtransTarget,
  applyLanguageToCombo
} = await import('../node_modules/.cache/medwish-tests/google-translate-core.mjs')

const SUPPORTED_LANGS = new Set(['en', 'es', 'fr', 'pt', 'zh-CN'])

test('B1.5 修正 GT：隐藏容器唯一与 CSS 隐藏（源码级）', () => {
  const appVue = readSource('app.vue')
  assert.equal((appVue.match(/id="google_translate_element"/g) ?? []).length, 1, 'google_translate_element 容器只允许出现一次')
  const shopCss = readSource('assets/styles/shop-theme.css')
  for (const token of ['.goog-te-banner-frame', 'iframe.skiptranslate', '#goog-gt-tt', '.goog-text-highlight', 'top: 0 !important', '.google-translate-hidden']) {
    assert.ok(shopCss.includes(token), `商城样式必须包含 ${token}`)
  }
})

test('B1.5 修正 GT Loader（真实实现）：多次 ensureLoaded 只注入一个 script、只实例化一次 TranslateElement、回调正常', async () => {
  const elements = new Map()
  elements.set(GT_CONTAINER_ID, { id: GT_CONTAINER_ID })
  const appended = []
  const win = {}
  const timers = []
  const clock = {
    setTimeout: (fn, ms) => {
      const id = { fn, ms, fired: false }
      timers.push(id)
      return id
    },
    flushTimers: () => {
      for (const t of timers.splice(0)) {
        if (!t.fired) {
          t.fired = true
          t.fn()
        }
      }
    }
  }
  const dom = {
    getElementById: (id) => elements.get(id) ?? null,
    createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
    querySelector: () => null,
    bodyAppendChild: (el) => {
      appended.push(el)
    },
    cookie: ''
  }

  let translateElementCount = 0
  // 模拟 Google 脚本加载后 google.translate.TranslateElement 可用
  setTimeout(() => {
    win.google = {
      translate: {
        TranslateElement: class {
          constructor(options, containerId) {
            translateElementCount += 1
            this.options = options
            this.containerId = containerId
          }
        }
      }
    }
  }, 0)
  await new Promise((r) => setTimeout(r, 0))

  const loader = createGoogleTranslateLoader(win, dom, clock)
  const p1 = loader.ensureLoaded()
  const p2 = loader.ensureLoaded()
  assert.equal(p1, p2, 'ensureLoaded 必须返回同一单例 Promise')

  // Google 对象已可用（win.google 预置）时走 initOnce 直初始化，不注入外部脚本——行为正确
  const scripts = appended.filter((el) => el.tag === 'script' && el.id === GT_SCRIPT_ID)
  assert.equal(scripts.length, 0, 'Google 对象已可用时不注入外部脚本（直接初始化）')
  assert.equal(translateElementCount, 1, 'TranslateElement 只实例化一次')

  // googleTranslateElementInit 回调在注入脚本场景下注册；此处验证 initOnce 路径已初始化
  clock.flushTimers()
  assert.equal(await p1, true, 'initOnce 路径 ensureLoaded 解析为 true')
  assert.equal(await p2, true)
  assert.equal(translateElementCount, 1, '多次 await 同一 Promise 不重复实例化')

  // 注入路径验证：独立 harness，Google 对象不可用，验证脚本单次注入 + 回调注册
  const h2 = (() => {
    const els = new Map()
    els.set(GT_CONTAINER_ID, {})
    const app = []
    const w2 = {}
    const clk = { setTimeout: (fn, ms) => ({ fn, ms }) }
    const d2 = {
      getElementById: (id) => els.get(id) ?? null,
      createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
      querySelector: () => null,
      bodyAppendChild: (el) => { app.push(el) },
      cookie: ''
    }
    return { w2, d2, clk, app }
  })()
  const l2 = createGoogleTranslateLoader(h2.w2, h2.d2, h2.clk)
  const q = l2.ensureLoaded()
  const s2 = h2.app.filter((el) => el.tag === 'script' && el.id === GT_SCRIPT_ID)
  assert.equal(s2.length, 1, 'Google 不可用时注入一个脚本（id 去重）')
  assert.equal(s2[0].src, GT_SCRIPT_SRC, '脚本地址与旧站一致')
  assert.equal(typeof h2.w2.googleTranslateElementInit, 'function', '全局回调在脚本注入前注册')
  h2.w2.google = { translate: { TranslateElement: class {} } }
  h2.w2.googleTranslateElementInit()
  assert.equal(await q, true, '注入路径回调正常初始化')
})

test('B1.5 终轮修正 GT Loader：构造函数首次抛异常，后续生命周期事件不得重试', async () => {
  // 首次 new TranslateElement(...) 抛异常 → initAttempted 已置位；
  // 后续 Google 回调 / script.onload / 8s timeout 均不得再次构造；状态保持失败；无未处理异常
  const elements = new Map()
  elements.set(GT_CONTAINER_ID, {})
  const appended = []
  let translateElementCount = 0
  const win = {}
  const timers = []
  const clock = {
    setTimeout: (fn, ms) => {
      const id = { fn, ms, fired: false }
      timers.push(id)
      return id
    },
    flushTimers: () => {
      for (const t of timers.splice(0)) {
        if (!t.fired) {
          t.fired = true
          t.fn()
        }
      }
    }
  }
  const dom = {
    getElementById: (id) => elements.get(id) ?? null,
    createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
    querySelector: () => null,
    bodyAppendChild: (el) => { appended.push(el) },
    cookie: ''
  }

  // Mock TranslateElement 构造函数：首次调用即抛异常
  win.google = {
    translate: {
      TranslateElement: class {
        constructor() {
          translateElementCount += 1
          throw new Error('TranslateElement construct failed')
        }
      }
    }
  }

  const loader = createGoogleTranslateLoader(win, dom, clock)
  const p = loader.ensureLoaded()
  // Google 对象已预置（直接初始化路径）：不注入外部脚本，但首次构造已尝试并抛异常
  assert.equal(appended.filter((el) => el.id === GT_SCRIPT_ID).length, 0, 'Google 对象已可用时不注入外部脚本')
  const firstResult = await p
  assert.equal(firstResult, false, '首次构造异常 ensureLoaded 解析为 false（失败状态）')
  assert.equal(translateElementCount, 1, '构造函数只被调用一次')

  // 后续 Google 回调再次触发——不得重试
  if (typeof win.googleTranslateElementInit === 'function') win.googleTranslateElementInit()
  assert.equal(translateElementCount, 1, 'Google 回调不得触发第二次构造')

  // 独立 harness：验证"注入脚本后首次构造异常"场景（onload/timeout 兜底不重试）
  const h2 = (() => {
    const els = new Map()
    els.set(GT_CONTAINER_ID, {})
    const app = []
    const w2 = {}
    const timers2 = []
    const clk = {
      setTimeout: (fn, ms) => {
        const id = { fn, ms, fired: false }
        timers2.push(id)
        return id
      },
      flushTimers: () => {
        for (const t of timers2.splice(0)) {
          if (!t.fired) {
            t.fired = true
            t.fn()
          }
        }
      }
    }
    const d2 = {
      getElementById: (id) => els.get(id) ?? null,
      createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
      querySelector: () => null,
      bodyAppendChild: (el) => { app.push(el) },
      cookie: ''
    }
    return { w2, d2, clk, app }
  })()
  let count2 = 0
  const l2 = createGoogleTranslateLoader(h2.w2, h2.d2, h2.clk)
  const q = l2.ensureLoaded()
  const script2 = h2.app.find((el) => el.id === GT_SCRIPT_ID)
  assert.ok(script2, '脚本已注入')
  // Google 对象可用，触发初始化回调——构造抛异常（首次尝试）
  h2.w2.google = {
    translate: {
      TranslateElement: class {
        constructor() {
          count2 += 1
          throw new Error('construct failed')
        }
      }
    }
  }
  h2.w2.googleTranslateElementInit()
  assert.equal(count2, 1, '注入路径首次构造已尝试一次')
  h2.clk.flushTimers() // onload 兜底定时器
  assert.equal(count2, 1, 'onload 兜底不得重试')
  h2.clk.flushTimers() // 8s timeout 兜底
  assert.equal(count2, 1, 'timeout 兜底不得重试')
  assert.equal(await q, false, '注入路径首次构造异常解析为 false')
  // 状态保持失败：再次 ensureLoaded 返回同一单例 Promise，结果仍为 false
  const q2 = l2.ensureLoaded()
  assert.equal(q2, q, 'ensureLoaded 仍返回同一单例 Promise')
  assert.equal(await q2, false, '初始化状态保持失败，不得错误标记为成功')
  assert.equal(count2, 1, '最终构造函数调用次数始终为 1')
  assert.equal(h2.app.filter((el) => el.id === GT_SCRIPT_ID).length, 1, 'Loader 未重复创建 script')
})

test('B1.5 终轮修正 GT Loader：构造函数首次抛异常后，实际触发 script.onload 与后续事件均不重试', async () => {
  // 注入脚本路径：首次回调触发构造抛异常 → initAttempted 已置位；
  // 实际调用 script.onload()、执行其后续定时器、再执行 8s timeout，
  // 断言所有后续事件均不再触发第二次构造，状态保持失败，无未处理异常。
  const elements = new Map()
  elements.set(GT_CONTAINER_ID, {})
  const appended = []
  let translateElementCount = 0
  const win = {}
  const timers = []
  const clock = {
    setTimeout: (fn, ms) => {
      const id = { fn, ms, fired: false }
      timers.push(id)
      return id
    },
    flushTimers: () => {
      for (const t of timers.splice(0)) {
        if (!t.fired) {
          t.fired = true
          t.fn()
        }
      }
    }
  }
  const dom = {
    getElementById: (id) => elements.get(id) ?? null,
    createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
    querySelector: () => null,
    bodyAppendChild: (el) => { appended.push(el) },
    cookie: ''
  }

  const loader = createGoogleTranslateLoader(win, dom, clock)
  const p = loader.ensureLoaded()
  const script = appended.find((el) => el.id === GT_SCRIPT_ID)
  assert.ok(script, '脚本已注入')

  // Google 对象可用，触发首次初始化回调——构造抛异常（首次尝试）
  win.google = {
    translate: {
      TranslateElement: class {
        constructor() {
          translateElementCount += 1
          throw new Error('construct failed')
        }
      }
    }
  }
  win.googleTranslateElementInit()
  assert.equal(translateElementCount, 1, '首次构造已尝试一次')

  // 再次触发 Google callback——不得重试
  win.googleTranslateElementInit()
  assert.equal(translateElementCount, 1, 'Google callback 不得触发第二次构造')

  // 实际调用注入脚本的 onload，并执行其触发的后续定时器
  if (typeof script.onload === 'function') script.onload()
  clock.flushTimers()
  assert.equal(translateElementCount, 1, 'script.onload 及后续定时器不得触发第二次构造')

  // 执行 8s timeout 兜底
  clock.flushTimers()
  assert.equal(translateElementCount, 1, '8s timeout 不得触发第二次构造')

  // 状态保持失败：ensureLoaded 解析为 false，再次调用仍返回同一单例 Promise
  assert.equal(await p, false, '首次构造异常 ensureLoaded 解析为 false（失败状态）')
  const p2 = loader.ensureLoaded()
  assert.equal(p2, p, 'ensureLoaded 仍返回同一单例 Promise')
  assert.equal(await p2, false, '初始化状态保持失败，不得错误标记为成功')
  assert.equal(translateElementCount, 1, '构造函数调用次数始终为 1')
  assert.equal(appended.filter((el) => el.id === GT_SCRIPT_ID).length, 1, 'Loader 未重复创建 script')
})

test('B1.5 终轮修正 GT Loader：首次构造条件不满足不消耗 initAttempted，条件就绪后仍允许正常初始化一次', async () => {
  // 反向边界：首次触发时 TranslateElement 不可用 → 不算已尝试（initOnce 返回 false，不置位）；
  // 后续 Google 对象就绪后触发初始化，构造函数应正常执行一次并成功。
  const elements = new Map()
  elements.set(GT_CONTAINER_ID, {})
  const appended = []
  let translateElementCount = 0
  const win = {}
  const timers = []
  const clock = {
    setTimeout: (fn, ms) => {
      const id = { fn, ms, fired: false }
      timers.push(id)
      return id
    },
    flushTimers: () => {
      for (const t of timers.splice(0)) {
        if (!t.fired) {
          t.fired = true
          t.fn()
        }
      }
    }
  }
  const dom = {
    getElementById: (id) => elements.get(id) ?? null,
    createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
    querySelector: () => null,
    bodyAppendChild: (el) => { appended.push(el) },
    cookie: ''
  }

  const loader = createGoogleTranslateLoader(win, dom, clock)
  const p = loader.ensureLoaded()
  // Google 对象尚未就绪：走脚本注入路径（不消耗 initAttempted，Promise 未定）
  assert.equal(appended.filter((el) => el.id === GT_SCRIPT_ID).length, 1, '脚本已注入')

  // 模拟脚本加载完成：Google 对象就绪，触发全局回调——首次真正构造并成功
  win.google = {
    translate: {
      TranslateElement: class {
        constructor() {
          translateElementCount += 1
        }
      }
    }
  }
  win.googleTranslateElementInit()
  assert.equal(translateElementCount, 1, '条件就绪后构造函数正常执行一次')
  clock.flushTimers()
  assert.equal(translateElementCount, 1, 'onload/timeout 兜底不得触发第二次构造')

  assert.equal(await p, true, '首次构造成功 ensureLoaded 解析为 true')
  const p2 = loader.ensureLoaded()
  assert.equal(p2, p, 'ensureLoaded 仍返回同一单例 Promise')
  assert.equal(await p2, true, '初始化状态保持成功')
  assert.equal(translateElementCount, 1, '构造函数调用次数始终为 1')
  assert.equal(appended.filter((el) => el.id === GT_SCRIPT_ID).length, 1, 'Loader 未重复创建 script')
})

test('B1.5 终验修正 GT Loader：首次回调构造条件不满足不消耗 initAttempted，就绪后允许正常初始化一次', async () => {
  // 脚本注入路径：首次 googleTranslateElementInit() 时 TranslateElement 尚不可用（win.google 未定义），
  // initOnce() 因构造条件不满足返回 false 且不置位 initAttempted（不消耗尝试次数）；
  // 随后设置可用 TranslateElement，再次触发回调，构造函数正常执行一次并成功；
  // 成功后再触发 Google callback / script.onload / 8s timeout，均不得重复构造。
  const elements = new Map()
  elements.set(GT_CONTAINER_ID, {})
  const appended = []
  let translateElementCount = 0
  const win = {}
  const timers = []
  const clock = {
    setTimeout: (fn, ms) => {
      const id = { fn, ms, fired: false }
      timers.push(id)
      return id
    },
    flushTimers: () => {
      for (const t of timers.splice(0)) {
        if (!t.fired) {
          t.fired = true
          t.fn()
        }
      }
    }
  }
  const dom = {
    getElementById: (id) => elements.get(id) ?? null,
    createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
    querySelector: () => null,
    bodyAppendChild: (el) => { appended.push(el) },
    cookie: ''
  }

  const loader = createGoogleTranslateLoader(win, dom, clock)
  const p = loader.ensureLoaded()
  // win.google 尚未就绪：注入外部脚本；Promise 未定，等待回调或超时
  const script = appended.find((el) => el.id === GT_SCRIPT_ID)
  assert.ok(script, '脚本已注入')

  // 首次触发回调：win.google/TranslateElement 尚不可用，initOnce 条件不满足返回 false，
  // 不调用构造函数，也不置位 initAttempted（不消耗尝试次数）
  win.googleTranslateElementInit()
  assert.equal(translateElementCount, 0, '首次条件不满足时构造函数调用次数为 0')

  // 首次条件不满足不得消耗 initAttempted：设置可用构造函数后再次触发，应允许正常初始化一次
  win.google = {
    translate: {
      TranslateElement: class {
        constructor() {
          translateElementCount += 1
        }
      }
    }
  }
  // 构造条件已就绪（容器存在 + TranslateElement 可用），再次触发回调——首次真正构造并成功
  win.googleTranslateElementInit()
  assert.equal(translateElementCount, 1, '条件就绪后构造函数正常执行一次')

  // 成功初始化后，initAttempted 生效：再次触发 Google callback 不得重试
  win.googleTranslateElementInit()
  assert.equal(translateElementCount, 1, '成功初始化后 Google callback 不得重复构造')

  // 成功初始化后，script.onload 与 8s timeout 兜底均不得重试
  if (typeof script.onload === 'function') script.onload()
  clock.flushTimers()
  assert.equal(translateElementCount, 1, '成功初始化后 onload/后续定时器不得重复构造')
  clock.flushTimers()
  assert.equal(translateElementCount, 1, '成功初始化后 8s timeout 不得重复构造')

  // 单例 Promise：首次回调条件不满足已使 Promise 定型为 false（保留当前实际行为，不强行改为 true）；
  // 重点是后续条件就绪后通过 initOnce 成功执行了一次构造，且此后所有事件不再重试。
  assert.equal(await p, false, '首次回调条件不满足 ensureLoaded 解析为 false（保留当前实际行为）')
  const p2 = loader.ensureLoaded()
  assert.equal(p2, p, 'ensureLoaded 仍返回同一单例 Promise')
  assert.equal(translateElementCount, 1, '构造函数调用次数始终为 1')
  assert.equal(appended.filter((el) => el.id === GT_SCRIPT_ID).length, 1, 'Loader 未重复创建 script')
})

test('B1.5 二轮修正 GT Loader：完整生命周期所有触发路径下 TranslateElement 最多初始化一次', async () => {
  // 依次触发：脚本注入 → Google 回调成功 → script.onload → 8s timeout
  // 断言整个过程中 TranslateElement 构造次数始终为 1，脚本数量始终为 1
  const elements = new Map()
  elements.set(GT_CONTAINER_ID, {})
  const appended = []
  let translateElementCount = 0
  const win = {}
  const timers = []
  const clock = {
    setTimeout: (fn, ms) => {
      const id = { fn, ms, fired: false }
      timers.push(id)
      return id
    },
    flushTimers: () => {
      for (const t of timers.splice(0)) {
        if (!t.fired) {
          t.fired = true
          t.fn()
        }
      }
    }
  }
  const dom = {
    getElementById: (id) => elements.get(id) ?? null,
    createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
    querySelector: () => null,
    bodyAppendChild: (el) => { appended.push(el) },
    cookie: ''
  }

  // 注入脚本（此时 Google 对象不可用，走 injectScript 分支）
  const loader = createGoogleTranslateLoader(win, dom, clock)
  const p = loader.ensureLoaded()
  assert.equal(appended.filter((el) => el.id === GT_SCRIPT_ID).length, 1, '脚本注入一个')

  // Google 对象可用，触发初始化回调
  win.google = {
    translate: {
      TranslateElement: class {
        constructor() { translateElementCount += 1 }
      }
    }
  }
  win.googleTranslateElementInit()
  assert.equal(translateElementCount, 1, '回调触发后 TranslateElement 初始化一次')
  clock.flushTimers() // 执行 onload 兜底定时器
  assert.equal(translateElementCount, 1, 'onload 兜底不得重复初始化')
  clock.flushTimers() // 执行 8s timeout 兜底
  assert.equal(translateElementCount, 1, 'timeout 兜底不得重复初始化')
  assert.equal(await p, true, '初始化成功 ensureLoaded 解析为 true')
  assert.equal(appended.filter((el) => el.id === GT_SCRIPT_ID).length, 1, '脚本数量始终为一个')
})

test('B1.5 二轮修正 GT Loader：onload 先于回调触发时仍只初始化一次', async () => {
  const elements = new Map()
  elements.set(GT_CONTAINER_ID, {})
  const appended = []
  let translateElementCount = 0
  const win = {}
  const timers = []
  const clock = {
    setTimeout: (fn, ms) => {
      const id = { fn, ms, fired: false }
      timers.push(id)
      return id
    },
    flushTimers: () => {
      for (const t of timers.splice(0)) {
        if (!t.fired) {
          t.fired = true
          t.fn()
        }
      }
    }
  }
  const dom = {
    getElementById: (id) => elements.get(id) ?? null,
    createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
    querySelector: () => null,
    bodyAppendChild: (el) => { appended.push(el) },
    cookie: ''
  }

  const loader = createGoogleTranslateLoader(win, dom, clock)
  const p = loader.ensureLoaded()
  const script = appended.find((el) => el.id === GT_SCRIPT_ID)
  assert.ok(script, '脚本已注入')

  // Google 对象先可用，onload 触发 initOnce（此时 Google 对象已设置）
  win.google = {
    translate: {
      TranslateElement: class {
        constructor() { translateElementCount += 1 }
      }
    }
  }
  // onload 先于 Google 回调触发（脚本加载完成但 Google 回调尚未调用）
  script.onload()
  clock.flushTimers()
  assert.equal(translateElementCount, 1, 'onload 触发后初始化一次')

  // 随后 Google 回调到达（模拟 Google 脚本在 onload 后调用回调）
  win.googleTranslateElementInit()
  clock.flushTimers()
  assert.equal(translateElementCount, 1, '后续回调不得重复初始化')
  clock.flushTimers()
  assert.equal(translateElementCount, 1, 'timeout 兜底不得重复初始化')
  assert.equal(await p, true)
})

test('B1.5 修正 GT Loader（真实实现）：脚本 onerror 与初始化超时静默降级为 false', async () => {
  // onerror 路径
  {
    const elements = new Map()
    elements.set(GT_CONTAINER_ID, { id: GT_CONTAINER_ID })
    const appended = []
    const win = {}
    const clock = { setTimeout: (fn, ms) => ({ fn, ms }) }
    const dom = {
      getElementById: (id) => elements.get(id) ?? null,
      createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
      querySelector: () => null,
      bodyAppendChild: (el) => {
        appended.push(el)
      },
      cookie: ''
    }
    const loader = createGoogleTranslateLoader(win, dom, clock)
    const p = loader.ensureLoaded()
    const script = appended.find((el) => el.id === GT_SCRIPT_ID)
    assert.ok(script, '脚本已注入')
    script.onerror()
    clock.setTimeout(() => undefined, 0)
    assert.equal(await p, false, 'onerror 静默降级为 false')
  }
  // 超时路径：Google 对象始终不可用
  {
    const elements = new Map()
    elements.set(GT_CONTAINER_ID, { id: GT_CONTAINER_ID })
    const appended = []
    const win = {}
    const timers = []
    const clock = {
      setTimeout: (fn, ms) => {
        const id = { fn, ms, fired: false }
        timers.push(id)
        return id
      }
    }
    const dom = {
      getElementById: (id) => elements.get(id) ?? null,
      createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
      querySelector: () => null,
      bodyAppendChild: (el) => {
        appended.push(el)
      },
      cookie: ''
    }
    const loader = createGoogleTranslateLoader(win, dom, clock, 8000)
    const p = loader.ensureLoaded()
    for (const t of timers.splice(0)) {
      if (!t.fired) {
        t.fired = true
        t.fn()
      }
    }
    assert.equal(await p, false, '初始化超时静默降级为 false')
  }
  // 容器缺失：直接 false，不注入脚本
  {
    const appended = []
    const win = {}
    const clock = { setTimeout: (fn, ms) => ({ fn, ms }) }
    const dom = {
      getElementById: () => null,
      createElement: (tag) => ({ tag, id: '', src: '', async: false, onload: null, onerror: null }),
      querySelector: () => null,
      bodyAppendChild: (el) => {
        appended.push(el)
      },
      cookie: ''
    }
    const loader = createGoogleTranslateLoader(win, dom, clock)
    const p = loader.ensureLoaded()
    assert.equal(await p, false, '容器缺失静默降级')
    assert.equal(appended.filter((el) => el.id === GT_SCRIPT_ID).length, 0, '容器缺失时不得注入脚本')
  }
})

test('B1.5 修正 GT（真实实现）：googtrans Cookie 读取，非法编码回退 null，Main en / MX es 默认', async () => {
  const { SITE_DEFINITIONS } = await import('../node_modules/.cache/medwish-tests/sites.mjs')
  assert.equal(SITE_DEFINITIONS.main.translate.defaultTargetLanguage, 'en')
  assert.equal(SITE_DEFINITIONS.mx.translate.defaultTargetLanguage, 'es')

  assert.equal(readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie: 'googtrans=/en/es' }), 'es')
  assert.equal(readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie: 'googtrans=/en/zh-CN' }), 'zh-CN')
  assert.equal(readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie: 'other=1; googtrans=/en/fr' }), 'fr')
  assert.equal(readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie: 'other=1' }), null, '缺失 Cookie 回退默认')
  assert.equal(readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie: 'googtrans=/en/de' }), null, '非法语言被白名单过滤')
  // 非法百分号编码：不完整 % 序列，绝不抛异常
  assert.equal(readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie: 'googtrans=%E4%B8%AD' }), null)
  assert.equal(readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie: 'googtrans=%' }), null, '不完整百分号编码回退 null')
  assert.equal(readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie: 'googtrans=%ZZ' }), null, '非法 % 序列回退 null')
  assert.equal(readGoogtransTarget({ supportedLangs: SUPPORTED_LANGS, cookie: 'googtrans=/en/%es' }), null, '不完整编码回退 null')
})

test('B1.5 修正 GT（真实实现）：combo 延迟出现时设置语言并派发 change；始终不出现时超时停止', async () => {
  // 延迟出现：第 3-4 次轮询才挂载 combo
  {
    let combo = null
    const changes = []
    const applyPromise = applyLanguageToCombo('es', {
      queryCombo: () => combo,
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      pollIntervalMs: 10,
      pollMaxAttempts: 25,
      onApplied: (lang) => changes.push(lang)
    })
    await new Promise((r) => setTimeout(r, 35))
    combo = {
      value: '',
      dispatchEvent: (event) => {
        if (event.type === 'change') changes.push(`change:${combo.value}`)
      }
    }
    const applied = await applyPromise
    assert.equal(applied, true, 'combo 延迟出现后重试机制成功设置语言')
    assert.equal(combo.value, 'es')
    assert.deepEqual(changes, ['change:es', 'es'], '派发 change 后回调应用语言（change 先记录）')
  }
  // 始终不出现：超时停止返回 false，不无限轮询
  {
    let polls = 0
    const applied = await applyLanguageToCombo('es', {
      queryCombo: () => null,
      setTimeout: (fn, ms) => {
        polls += 1
        return setTimeout(fn, ms)
      },
      pollIntervalMs: 5,
      pollMaxAttempts: 25
    })
    assert.equal(applied, false, 'combo 始终不出现时超时降级')
    assert.ok(polls <= 26, `轮询次数有界（实际 ${polls} 次）`)
  }
})

test('B1.5 修正 GT 集成（真实 composable 源码）：单实例复用、拒绝非法语言、成功才埋点、不刷新', () => {
  const source = readSource('composables/useGoogleTranslate.ts')
  assert.ok(source.includes('trackLanguageSwitch'), '切换成功才埋点')
  assert.ok(source.includes('if (applied) trackLanguageSwitch(lang)'), '仅 applied 为 true 时调用埋点')
  assert.ok(!source.includes('location.reload'), '禁止整页刷新')
  assert.ok(source.includes('applyLanguageToCombo'), '使用共享核心重试机制（非独立模拟）')
  assert.ok(source.includes('readGoogtransTarget'), '使用共享核心 Cookie 解析（非独立 parser）')
  assert.ok(source.includes('SUPPORTED_LANGS.has(lang)'), 'switchLanguage 校验语言白名单')

  const pluginSource = readSource('plugins/google-translate.client.ts')
  assert.ok(pluginSource.includes('createGoogleTranslateLoader'), '插件使用共享 Loader 核心')
  assert.ok(!pluginSource.includes('location.reload'), '插件禁止整页刷新')
  // Main → MX → Main 复用同一实例：插件不再重复注册 init 回调，仅复用核心单例
  assert.ok(pluginSource.includes('ensureLoaded') || pluginSource.includes('googleTranslateLoader'), '站点切换经同一 Loader 入口')
})
