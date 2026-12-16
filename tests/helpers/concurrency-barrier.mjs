import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import { once } from 'node:events'
import { performance } from 'node:perf_hooks'

export const createGate = () => {
  let release
  const promise = new Promise((resolve) => { release = resolve; })
  return { promise, release }
}

/**
 * 在已连接的预建 TCP Socket 上创建 ClientRequest（agent: null + createConnection: () => socket）。
 * 不调用 flushHeaders / end，待 Barrier 统一放行。
 */
export const prepareBoundRequest = async (c) => {
  const socket = net.createConnection({ host: '127.0.0.1', port: c.port })
  socket.setNoDelay(true)
  await once(socket, 'connect')
  assert.equal(socket.remotePort, c.port, 'Socket must connect to expected Nitro port')

  const req = http.request({
    host: '127.0.0.1',
    port: c.port,
    path: c.path,
    method: 'GET',
    headers: { Host: c.host, Connection: 'keep-alive', ...(c.headers || {}) },
    agent: null,
    createConnection: () => socket,
    timeout: 15_000
  })

  await once(req, 'socket')
  assert.equal(req.agent, null, 'req.agent must be null when agent: null is used')
  assert.equal(req.socket, socket, 'req.socket must strictly equal the prebuilt TCP socket')
  assert.ok(!req.destroyed && !socket.destroyed && socket.writable, 'Bound socket must be writable and not destroyed')

  const completion = new Promise((resolve, reject) => {
    req.once('response', (res) => {
      const firstByteTime = performance.now()
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const endTime = performance.now()
        resolve({
          status: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
          startTime: req.__m33StartTime,
          firstByteTime,
          endTime,
          boundSocketMatched: req.socket === socket
        })
      })
    })
    req.once('error', reject)
    req.once('timeout', () => req.destroy(new Error(`Request timeout: ${c.host}${c.path}`)))
  })

  return { c, socket, req, completion }
}

export const computeOverlap = (results) => {
  const starts = results.map((r) => r.startTime)
  const ends = results.map((r) => r.endTime)
  const firstBytes = results.map((r) => r.firstByteTime)
  const maxStart = Math.max(...starts)
  const minEnd = Math.min(...ends)
  const minFirstByte = Math.min(...firstBytes)

  const points = results.flatMap((r) => [
    { t: r.startTime, delta: 1 },
    { t: r.endTime, delta: -1 }
  ]).sort((a, b) => a.t - b.t || b.delta - a.delta)
  let active = 0
  let peakConcurrency = 0
  for (const pt of points) {
    active += pt.delta
    peakConcurrency = Math.max(peakConcurrency, active)
  }
  const sumIndividualMs = results.reduce((sum, r) => sum + (r.endTime - r.startTime), 0)
  return { maxStart, minEnd, minFirstByte, peakConcurrency, overlapMs: minEnd - maxStart, firstByteOverlapMs: minFirstByte - maxStart, sumIndividualMs }
}

/**
 * 一轮真实 40 路并发：预建 40 Socket + 40 ClientRequest，40/40 绑定确认后才释放 Barrier 统一 end()
 */
export const runBoundBatch = async (cases) => {
  const gate = createGate()
  const prepared = await Promise.all(cases.map(prepareBoundRequest))
  for (const p of prepared) {
    assert.equal(p.req.agent, null)
    assert.equal(p.req.socket, p.socket, 'All ClientRequests must be bound to their prebuilt sockets before releasing the barrier')
  }
  assert.equal(prepared.filter((p) => p.req.socket === p.socket && p.req.agent === null).length, cases.length)

  const runners = prepared.map(async (p) => {
    await gate.promise
    p.req.__m33StartTime = performance.now()
    p.req.end()
  })

  const batchStart = performance.now()
  gate.release()
  await Promise.all(runners)
  const results = await Promise.all(prepared.map((p) => p.completion))
  const batchMs = performance.now() - batchStart

  try {
    const overlap = computeOverlap(results)
    assert.equal(overlap.peakConcurrency, cases.length, 'Peak concurrency must reach total request count')
    assert.ok(overlap.maxStart < overlap.minEnd, `Requests must share a common in-flight window: maxStart=${overlap.maxStart} >= minEnd=${overlap.minEnd}`)
    assert.ok(batchMs < overlap.sumIndividualMs * 0.5, `Batch ${batchMs}ms should be far below serial sum ${overlap.sumIndividualMs}ms`)
    return { results, overlap, batchMs, boundCount: prepared.length }
  } finally {
    for (const p of prepared) p.socket.destroy()
  }
}
