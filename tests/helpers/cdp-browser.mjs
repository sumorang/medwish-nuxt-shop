import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import http from 'node:http'

export const waitFor = async (fn, timeoutMs = 8000, intervalMs = 50) => {
  const start = Date.now()
  let last
  while (Date.now() - start < timeoutMs) {
    last = await fn()
    if (last) return last
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  return last
}

export const findChrome = () => [
  process.env.CHROME_PATH,
  `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe`
].find((p) => p && existsSync(p))

export const getBrowserVersion = async (chromePath) => {
  const cdpPort = 20500 + Math.floor(Math.random() * 800)
  const userDataDir = mkdtempSync(join(tmpdir(), 'medwish-chrome-ver-'))
  const child = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank'
  ], { stdio: 'ignore' })
  try {
    const info = await waitFor(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${cdpPort}/json/version`)
        return await res.json()
      } catch {
        return null
      }
    }, 5000)
    if (info?.Browser) return `${info.Browser} (${chromePath})`
  } finally {
    if (child.exitCode === null) {
      child.kill('SIGKILL')
      await Promise.race([once(child, 'exit'), new Promise((r) => setTimeout(r, 2000))])
    }
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
  }
  return chromePath
}

/**
 * 127.0.0.1:80 Host 透传代理：保留浏览器 Host 头，并统计 HTML 主文档请求次数
 */
export const startHostProxy = async (upstreamPort, { onDocumentRequest } = {}) => {
  let documentRequests = 0
  const server = http.createServer((req, res) => {
    const accept = String(req.headers.accept || '')
    const isDocument = req.method === 'GET' && (accept.includes('text/html') || req.headers['sec-fetch-dest'] === 'document')
    if (isDocument) {
      documentRequests += 1
      onDocumentRequest?.(req)
    }
    const upstream = http.request({
      host: '127.0.0.1',
      port: upstreamPort,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: req.headers.host || 'www.medwish.com' }
    }, (upRes) => {
      res.writeHead(upRes.statusCode || 502, upRes.headers)
      upRes.pipe(res)
    })
    upstream.on('error', () => {
      res.writeHead(502)
      res.end()
    })
    req.pipe(upstream)
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(80, '127.0.0.1', resolve)
  })
  return {
    getDocumentRequests: () => documentRequests,
    close: async () => {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    }
  }
}

export const withHostProxy = async (port, fn, options) => {
  const proxy = await startHostProxy(port, options)
  try {
    return await fn(proxy)
  } finally {
    await proxy.close()
  }
}

/**
 * 极早期注入脚本：以 document 为根观察器等待 <head> 创建，再挂载 Head MutationObserver。
 * 同时记录 Vue warn/error 与 console 告警。
 */
const EARLY_INJECT_SOURCE = `(() => {
  if (window.__m33Installed) return;
  window.__m33Installed = true;
  window.__vueWarnings = [];
  window.__spaMarker = 'alive';
  window.__domContentLoadedCount = 0;
  window.__headMutations = [];
  window.__headTimeline = [];

  for (const level of ['warn', 'error']) {
    const orig = console[level].bind(console);
    console[level] = (...args) => {
      if (args.some((a) => /hydration|mismatch|\\[Vue warn\\]|vue-router/i.test(String(a)))) {
        window.__vueWarnings.push(level + ': ' + args.map((a) => String(a)).join(' '));
      }
      orig(...args);
    };
  }

  window.__snapshotHead = function (phase) {
    if (!document.head) return null;
    const head = document.head;
    const pick = (selector, attr) => Array.from(head.querySelectorAll(selector)).map((el) => ({
      value: attr ? (el.getAttribute(attr) ?? '') : (el.textContent ?? ''),
      outerHTML: el.outerHTML
    }));
    return {
      phase,
      at: performance.now(),
      url: location.href,
      counts: {
        title: head.querySelectorAll('title').length,
        description: head.querySelectorAll('meta[name="description"]').length,
        robots: head.querySelectorAll('meta[name="robots"]').length,
        canonical: head.querySelectorAll('link[rel="canonical"]').length,
        'og:title': head.querySelectorAll('meta[property="og:title"]').length,
        'og:description': head.querySelectorAll('meta[property="og:description"]').length,
        'og:url': head.querySelectorAll('meta[property="og:url"]').length,
        'og:site_name': head.querySelectorAll('meta[property="og:site_name"]').length,
        'og:locale': head.querySelectorAll('meta[property="og:locale"]').length,
        'twitter:card': head.querySelectorAll('meta[name="twitter:card"]').length,
        'twitter:title': head.querySelectorAll('meta[name="twitter:title"]').length,
        'twitter:description': head.querySelectorAll('meta[name="twitter:description"]').length
      },
      titleCount: head.querySelectorAll('title').length,
      title: document.title,
      description: pick('meta[name="description"]', 'content'),
      robots: pick('meta[name="robots"]', 'content'),
      canonical: pick('link[rel="canonical"]', 'href'),
      ogTitle: pick('meta[property="og:title"]', 'content'),
      ogDescription: pick('meta[property="og:description"]', 'content'),
      ogUrl: pick('meta[property="og:url"]', 'content'),
      ogSiteName: pick('meta[property="og:site_name"]', 'content'),
      ogLocale: pick('meta[property="og:locale"]', 'content'),
      ogType: pick('meta[property="og:type"]', 'content'),
      twitterCard: pick('meta[name="twitter:card"]', 'content'),
      twitterTitle: pick('meta[name="twitter:title"]', 'content'),
      twitterDescription: pick('meta[name="twitter:description"]', 'content'),
      htmlLang: document.documentElement ? document.documentElement.getAttribute('lang') : null
    };
  };

  const SEO_RE = /^(TITLE|META|LINK)$/;
  let headObserver = null;
  function attachHeadObserver(headEl) {
    if (headObserver || !headEl) return;
    window.__headTimeline.push({ type: 'snapshot', snapshot: window.__snapshotHead('head-attached') });
    headObserver = new MutationObserver((records) => {
      for (const record of records) {
        const entry = { at: performance.now(), type: record.type };
        if (record.type === 'childList') {
          entry.added = Array.from(record.addedNodes).filter((n) => n.nodeType === 1 && SEO_RE.test(n.tagName)).map((n) => n.outerHTML);
          entry.removed = Array.from(record.removedNodes).filter((n) => n.nodeType === 1 && SEO_RE.test(n.tagName)).map((n) => n.outerHTML);
        } else if (record.type === 'attributes') {
          entry.targetTag = record.target.tagName;
          entry.targetOuterHTML = record.target.outerHTML;
          entry.attributeName = record.attributeName;
          entry.oldValue = record.oldValue;
        } else if (record.type === 'characterData') {
          entry.titleText = document.title;
        }
        if ((entry.added && entry.added.length) || (entry.removed && entry.removed.length) || entry.type === 'attributes' || entry.titleText !== undefined) {
          window.__headMutations.push(entry);
          window.__headTimeline.push({ type: 'mutation-snapshot', snapshot: window.__snapshotHead('mutation') });
        }
      }
    });
    headObserver.observe(headEl, { childList: true, attributes: true, characterData: true, subtree: true, attributeOldValue: true });
  }

  const rootObserver = new MutationObserver(() => {
    if (document.head) {
      attachHeadObserver(document.head);
      rootObserver.disconnect();
    }
  });
  rootObserver.observe(document, { childList: true, subtree: true });
  if (document.head) {
    attachHeadObserver(document.head);
    rootObserver.disconnect();
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.__domContentLoadedCount += 1;
    const snap = window.__snapshotHead('DOMContentLoaded');
    if (snap) window.__headTimeline.push({ type: 'snapshot', snapshot: snap });
  }, { capture: true });
})();`

/**
 * 启动 Headless Chrome/Edge CDP 会话，并跟踪主 Frame frameId / loaderId 与文档加载事件
 */
export const launchBrowserSession = async (chromePath, extraMapHosts = [], extraChromeArgs = [], { allowGoogleTranslate = false } = {}) => {
  const cdpPort = 19722 + Math.floor(Math.random() * 800)
  const userDataDir = mkdtempSync(join(tmpdir(), 'medwish-chrome-m33-'))
  const mapRules = [
    'MAP www.medwish.com 127.0.0.1',
    'MAP mx.medwish.test 127.0.0.1',
    'MAP staging.medwish.com 127.0.0.1',
    'MAP unknown.example.com 127.0.0.1',
    // 默认拦截 Google Translate 脚本域：本 helper 驱动的测试验证 SSR/SEO/SPA 站点契约，不验证 GT。
    // 真实 GT 脚本会异步整页重写 DOM（设置 googtrans Cookie、改写 <html lang>、偶发触发隐藏整页刷新），
    // 竞态污染被测页面的 Head/正文并造成偶发失败。仅当 allowGoogleTranslate 时才放行。
    ...(allowGoogleTranslate ? [] : ['MAP translate.google.com 127.0.0.1']),
    ...extraMapHosts
  ]
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    // 仅将测试域名映射到本地；Google Translate 脚本域按 mapRules 默认拦截（避免其异步重写 DOM 污染被测页面）。
    `--host-resolver-rules=${mapRules.join(', ')}`,
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userDataDir}`,
    ...extraChromeArgs,
    'about:blank'
  ], { stdio: 'ignore' })

  let ws
  const consoleErrors = []
  try {
    const target = await waitFor(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`)
        const list = await res.json()
        return list.find((item) => item.type === 'page')
      } catch {
        return null
      }
    })
    assert.ok(target?.webSocketDebuggerUrl, 'Chrome DevTools target must be available')

    const { createRequire } = await import('node:module')
    const require = createRequire(import.meta.url)
    const WebSocket = require('ws')
    ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false })
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP WebSocket open timeout')), 8000)
      ws.once('open', () => { clearTimeout(timer); resolve() })
      ws.once('error', (err) => { clearTimeout(timer); reject(err) })
    })

    let seq = 0
    const pending = new Map()
    const docState = {
      mainFrameId: null,
      loaderId: null,
      mainFrameNavigations: 0,
      mainFrameStartedLoadings: 0,
      loadEvents: 0,
      withinDocumentNavigations: 0
    }
    const eventWaiters = []
    const methodListeners = new Map()

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString())
      if (msg.id && pending.has(msg.id)) {
        const { resolve: ok, reject: fail } = pending.get(msg.id)
        pending.delete(msg.id)
        msg.error ? fail(new Error(msg.error.message)) : ok(msg.result)
        return
      }
      const listeners = methodListeners.get(msg.method)
      if (listeners) {
        for (const listener of [...listeners]) listener(msg.params)
      }
      if (msg.method === 'Page.frameNavigated' && !msg.params.frame.parentId) {
        docState.mainFrameId = msg.params.frame.id
        docState.loaderId = msg.params.frame.loaderId
        docState.mainFrameNavigations += 1
      } else if (msg.method === 'Page.frameStartedLoading' && msg.params.frameId === docState.mainFrameId) {
        docState.mainFrameStartedLoadings += 1
      } else if (msg.method === 'Page.loadEventFired') {
        docState.loadEvents += 1
        for (const w of [...eventWaiters]) {
          if (w.type === 'load') { eventWaiters.splice(eventWaiters.indexOf(w), 1); w.resolve() }
        }
      } else if (msg.method === 'Page.navigatedWithinDocument') {
        docState.withinDocumentNavigations += 1
      } else if (msg.method === 'Runtime.exceptionThrown') {
        consoleErrors.push(msg.params.exceptionDetails?.text || 'exception')
      } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
        const text = msg.params.args?.map((a) => a.value ?? a.description ?? '').join(' ') || ''
        if (/mismatch|hydration|warn|Warn/i.test(text)) consoleErrors.push(text)
      }
    })

    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++seq
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error(`CDP command timeout: ${method}`))
      }, 10000)
      pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value) },
        reject: (err) => { clearTimeout(timer); reject(err) }
      })
      ws.send(JSON.stringify({ id, method, params }))
    })

    const evalInPage = async (expression) => {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (res.exceptionDetails) {
        const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text
        throw new Error(`Page evaluate error: ${desc}`)
      }
      return res.result.value
    }

    const waitOrThrow = async (fn, label) => {
      const safeFn = async () => {
        try {
          return await fn()
        } catch (err) {
          // 整页导航（Page.navigate / location.href）销毁旧执行上下文时，进行中的 Runtime.evaluate 会返回 Promise was collected
          if (/Promise was collected|Execution context was destroyed|Cannot find context/i.test(String(err?.message ?? err))) {
            return null
          }
          throw err
        }
      }
      const value = await waitFor(safeFn)
      if (!value) {
        const state = await evalInPage(`JSON.stringify({ href: location.href, text: document.body?.innerText?.slice(0, 200) })`).catch(() => 'n/a')
        throw new Error(`Browser wait timed out: ${label}; state=${state}; console=${JSON.stringify(consoleErrors)}`)
      }
      return value
    }

    const waitTwoFrames = () => evalInPage(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))`)

    const readTimeOrigin = () => evalInPage(`performance.timeOrigin`)

    const waitForNextLoad = () => new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = eventWaiters.indexOf(w)
        if (idx !== -1) eventWaiters.splice(idx, 1)
        reject(new Error('Timed out waiting for main frame loadEventFired'))
      }, 10000)
      const w = { type: 'load', resolve: () => { clearTimeout(timer); resolve() } }
      eventWaiters.push(w)
    })

    const navigate = async (url) => {
      const loadPromise = waitForNextLoad()
      await send('Page.navigate', { url })
      await loadPromise
      await waitOrThrow(() => evalInPage(`Boolean(document.querySelector('#__nuxt')?.__vue_app__) && window.__domContentLoadedCount >= 1`), `app mounted after navigate ${url}`)
      await waitTwoFrames()
    }

    await send('Runtime.enable')
    await send('Page.enable')
    await send('Page.addScriptToEvaluateOnNewDocument', { source: EARLY_INJECT_SOURCE })

    return {
      send,
      onEvent: (method, handler) => {
        if (!methodListeners.has(method)) methodListeners.set(method, new Set())
        methodListeners.get(method).add(handler)
        return () => methodListeners.get(method)?.delete(handler)
      },
      evalInPage,
      waitOrThrow,
      waitTwoFrames,
      readTimeOrigin,
      waitForNextLoad,
      navigate,
      getDocState: () => ({ ...docState }),
      consoleErrors,
      close: async () => {
        try { ws?.close() } catch {}
        if (chrome.exitCode === null) {
          chrome.kill('SIGKILL')
          await Promise.race([once(chrome, 'exit'), new Promise((resolve) => setTimeout(resolve, 2000))])
        }
        rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
      }
    }
  } catch (err) {
    try { ws?.close() } catch {}
    if (chrome.exitCode === null) chrome.kill('SIGKILL')
    rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    throw err
  }
}

/**
 * Node 控制器侧 SPA 基准与跳转后校验：timeOrigin、主 Frame frameId/loaderId、文档加载事件、HTML 请求数均不得变化
 */
export const captureSpaBaseline = async (browser, proxy) => ({
  timeOrigin: await browser.readTimeOrigin(),
  docState: browser.getDocState(),
  documentRequests: proxy.getDocumentRequests()
})

export const assertSameDocumentSpa = async (browser, proxy, baseline, label) => {
  const currentTimeOrigin = await browser.readTimeOrigin()
  const currentDoc = browser.getDocState()
  const currentDocRequests = proxy.getDocumentRequests()
  assert.equal(currentTimeOrigin, baseline.timeOrigin, `[${label}] performance.timeOrigin must not change during same-origin SPA navigation`)
  assert.equal(currentDoc.mainFrameId, baseline.docState.mainFrameId, `[${label}] main frameId must not change`)
  assert.equal(currentDoc.loaderId, baseline.docState.loaderId, `[${label}] main frame loaderId must not change`)
  assert.equal(currentDoc.mainFrameNavigations, baseline.docState.mainFrameNavigations, `[${label}] must not trigger new main frame navigation`)
  assert.equal(currentDoc.loadEvents, baseline.docState.loadEvents, `[${label}] must not trigger new main frame loadEventFired`)
  assert.equal(currentDocRequests, baseline.documentRequests, `[${label}] must not issue new HTML document request`)
}

export const getSettledHeadSnapshot = async (browser) => {
  await browser.waitTwoFrames()
  return browser.evalInPage(`window.__snapshotHead('settled')`)
}
