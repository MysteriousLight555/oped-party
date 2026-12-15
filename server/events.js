/** 轻量 SSE（Server-Sent Events）事件中心：
 *  - 只广播期次版本号/现场状态等元数据信号，绝不直接下发他人分数，避免绕过权限与盲评裁剪；
 *  - 内置连接数上限（防多标签页/重连风暴）、150ms 合并广播、25s 保活心跳与断连清理。
 */

const MAX_PER_SESSION = 24
const MAX_PER_IP = 12
const HEARTBEAT_MS = 25000
const COALESCE_MS = 150

/** @type {Map<string, Set<{ res: import('express').Response, ip: string, cleanup: () => void }>>} */
const rooms = new Map()
/** @type {Map<string, number>} */
const ipCounts = new Map()
/** @type {Map<string, { timer: NodeJS.Timeout, payload: object }>} */
const pending = new Map()

function clientIp(req) {
  return String(req.headers['cf-connecting-ip'] || req.socket?.remoteAddress || 'unknown')
}

function metaOf(session, kind = 'update') {
  return {
    rev: Number(session?.rev) || 0,
    stage: session?.stage
      ? {
          currentPage:
            typeof session.stage.currentPage === 'number' ? session.stage.currentPage : null,
          blind: Boolean(session.stage.blind),
          revealed: Boolean(session.stage.revealed),
          source: session.stage.source || 'host',
          updatedAt: session.stage.updatedAt || null
        }
      : null,
    done: Boolean(session?.done),
    partsCount: Array.isArray(session?.parts) ? session.parts.length : 0,
    kind
  }
}

function safeWrite(client, chunk) {
  if (client.res.writableEnded || client.res.destroyed) {
    client.cleanup()
    return false
  }
  try {
    client.res.write(chunk)
    return true
  } catch {
    client.cleanup()
    return false
  }
}

function flushRoom(sessionId, payload) {
  const set = rooms.get(sessionId)
  if (!set || !set.size) return
  const chunk = `event: update\ndata: ${JSON.stringify(payload)}\n\n`
  for (const client of [...set]) {
    safeWrite(client, chunk)
  }
}

/** 订阅某期事件流；若超连接上限返回 false 并由调用方结束响应 */
export function subscribeSessionEvents(req, res, session) {
  const sessionId = String(session.id)
  const ip = clientIp(req)
  const room = rooms.get(sessionId)
  if (room && room.size >= MAX_PER_SESSION) {
    res.status(429).json({ error: '当前房间实时连接数已达上限，请关闭多余标签页后重试' })
    return false
  }
  if ((ipCounts.get(ip) || 0) >= MAX_PER_IP) {
    res.status(429).json({ error: '当前设备打开的连接过多，请关闭多余标签页后重试' })
    return false
  }

  res.status(200)
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  if (typeof res.flushHeaders === 'function') res.flushHeaders()

  let closed = false
  let heartbeat = null
  const client = {
    res,
    ip,
    cleanup() {
      if (closed) return
      closed = true
      if (heartbeat) {
        clearInterval(heartbeat)
        heartbeat = null
      }
      const set = rooms.get(sessionId)
      if (set) {
        set.delete(client)
        if (!set.size) rooms.delete(sessionId)
      }
      const n = (ipCounts.get(ip) || 1) - 1
      if (n <= 0) ipCounts.delete(ip)
      else ipCounts.set(ip, n)
      try {
        if (!res.writableEnded) res.end()
      } catch {
        /* ignore */
      }
    }
  }

  if (!rooms.has(sessionId)) rooms.set(sessionId, new Set())
  rooms.get(sessionId).add(client)
  ipCounts.set(ip, (ipCounts.get(ip) || 0) + 1)

  req.on('close', client.cleanup)
  res.on('close', client.cleanup)
  res.on('error', client.cleanup)

  safeWrite(client, `event: ready\ndata: ${JSON.stringify(metaOf(session, 'ready'))}\n\n`)
  heartbeat = setInterval(() => {
    safeWrite(client, ': ping\n\n')
  }, HEARTBEAT_MS)
  if (typeof heartbeat.unref === 'function') heartbeat.unref()
  return true
}

/** 广播期次变更信号：高频打分默认 150ms 合并，切歌/揭晓/锁定可 immediate 立即推送 */
export function broadcastSession(session, kind = 'update', { immediate = false } = {}) {
  if (!session?.id) return
  const sessionId = String(session.id)
  const set = rooms.get(sessionId)
  if (!set || !set.size) return

  const payload = metaOf(session, kind)
  const existing = pending.get(sessionId)
  if (immediate) {
    if (existing) {
      clearTimeout(existing.timer)
      pending.delete(sessionId)
    }
    flushRoom(sessionId, payload)
    return
  }
  if (existing) {
    existing.payload = payload
    return
  }
  const entry = {
    payload,
    timer: setTimeout(() => {
      pending.delete(sessionId)
      flushRoom(sessionId, entry.payload)
    }, COALESCE_MS)
  }
  if (typeof entry.timer.unref === 'function') entry.timer.unref()
  pending.set(sessionId, entry)
}

/** 期次被删除时主动断开所有订阅连接 */
export function closeSessionEvents(sessionId) {
  const key = String(sessionId || '')
  const existing = pending.get(key)
  if (existing) {
    clearTimeout(existing.timer)
    pending.delete(key)
  }
  const set = rooms.get(key)
  if (!set) return
  for (const client of [...set]) {
    safeWrite(client, 'event: deleted\ndata: {}\n\n')
    client.cleanup()
  }
}
