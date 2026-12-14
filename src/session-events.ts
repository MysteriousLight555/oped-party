/** 轻量 SSE 订阅客户端（基于 fetch + ReadableStream）：
 *  - 通过标准 authHeaders() 携带 x-host-key / x-participant-token，不把凭证放进 URL query；
 *  - 401/403/404 视为鉴权或期次失效，停止重连并回调 onAuthError；
 *  - 网络抖动/隧道断开时指数退避重连（1.5s ~ 30s），dispose() 时主动中止。
 */
import { authHeaders } from './auth'
import type { StageState } from './types'

export interface SessionEventPayload {
  rev: number
  stage: StageState | null
  done: boolean
  partsCount: number
  kind?: string
}

export interface SubscribeOptions {
  sessionId: string
  onUpdate: (payload: SessionEventPayload) => void
  onDeleted?: () => void
  onAuthError?: (status: number) => void
}

const RETRY_MIN = 1500
const RETRY_MAX = 30000

export function subscribeSession(opts: SubscribeOptions) {
  let disposed = false
  let ctrl: AbortController | null = null
  let timer: number | undefined
  let attempt = 0

  function scheduleReconnect() {
    if (disposed) return
    window.clearTimeout(timer)
    attempt += 1
    const delay = Math.min(RETRY_MAX, RETRY_MIN * Math.pow(1.6, Math.min(attempt - 1, 6)))
    timer = window.setTimeout(() => {
      void connect()
    }, delay)
  }

  function dispatchBlock(block: string) {
    let eventName = 'message'
    const dataLines: string[] = []
    for (const rawLine of block.split(/\r?\n/)) {
      if (!rawLine || rawLine.startsWith(':')) continue
      if (rawLine.startsWith('event:')) {
        eventName = rawLine.slice(6).trim()
      } else if (rawLine.startsWith('data:')) {
        dataLines.push(rawLine.slice(5).trimStart())
      }
    }
    if (!dataLines.length) return
    if (eventName === 'deleted') {
      opts.onDeleted?.()
      dispose()
      return
    }
    if (eventName !== 'update' && eventName !== 'ready') return
    try {
      const payload = JSON.parse(dataLines.join('\n')) as SessionEventPayload
      if (typeof payload?.rev === 'number') opts.onUpdate(payload)
    } catch {
      /* 忽略异常帧 */
    }
  }

  async function connect() {
    if (disposed) return
    if (typeof document !== 'undefined' && document.hidden) {
      scheduleReconnect()
      return
    }
    ctrl?.abort()
    const current = new AbortController()
    ctrl = current
    const path = `/sessions/${encodeURIComponent(opts.sessionId)}/events`
    try {
      const res = await fetch('/api' + path, {
        headers: {
          Accept: 'text/event-stream',
          ...authHeaders(path)
        },
        cache: 'no-store',
        signal: current.signal
      })
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        opts.onAuthError?.(res.status)
        dispose()
        return
      }
      if (!res.ok || !res.body) {
        scheduleReconnect()
        return
      }
      attempt = 0
      const reader = res.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''
      while (!disposed && !current.signal.aborted) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split(/\r?\n\r?\n/)
        buffer = parts.pop() || ''
        for (const block of parts) {
          if (block.trim()) dispatchBlock(block)
        }
      }
      if (!disposed) scheduleReconnect()
    } catch {
      if (!disposed && !current.signal.aborted) scheduleReconnect()
    }
  }

  function onVisible() {
    if (disposed || document.hidden) return
    if (!ctrl || ctrl.signal.aborted) {
      attempt = 0
      void connect()
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisible)
  }
  void connect()

  function dispose() {
    if (disposed) return
    disposed = true
    window.clearTimeout(timer)
    ctrl?.abort()
    ctrl = null
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisible)
    }
  }

  return { dispose }
}
