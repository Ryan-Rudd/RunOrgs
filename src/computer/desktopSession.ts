import { useCallback, useEffect, useRef, useState } from 'react'
import { computer, type ComputerCommand, type ComputerResult, type ComputerStatus } from '../runtime/computer'

export type InputEvent = Omit<Extract<ComputerCommand, { op: 'input' }>, 'op' | 'lease'>
export type Quality = 'Auto' | 'Low' | 'High'
export type Session = ReturnType<typeof useDesktop>
const humanError = (e: unknown) => (e instanceof Error ? e.message.slice(0, 300) : 'Computer service unavailable.')
const controls = (state: ComputerStatus) => state.running && state.state === 'Owner controlling'
export function useDesktop(orgId: string, employeeId: string, view: 'full' | 'thumbnail' | 'status') {
  const lastPreview = useRef<number>(0)
  const area = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<ComputerStatus>()
  const [quality, setQuality] = useState<Quality>('Auto')
  const [frame, setFrame] = useState<{ src: string; width: number; height: number; at: number }>()
  const [lease, setLease] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [offline, setOffline] = useState('')
  const session = useRef({
    mounted: false,
    generation: 0,
    lease: '',
    busy: false,
    running: false,
    private: false,
    headless: false,
  })
  const inputTail = useRef(Promise.resolve())
  const waiting = useRef(0)
  const refresh = useRef(() => {})
  const call = useCallback((command: ComputerCommand) => computer(orgId, employeeId, command), [orgId, employeeId])
  const clear = useCallback(() => {
    const s = session.current
    s.lease = ''
    setLease('')
    lastPreview.current = 0
    setFrame(undefined)
  }, [])
  const apply = useCallback(
    (result: ComputerResult) => {
      const s = session.current
      const next = result.status
      if (next.employeeId !== employeeId) throw Error('Computer identity changed. Reconnect.')
      s.running = next.running
      s.headless = next.plan?.resolved?.desktop === 'none'
      s.private = next.private
      if (s.lease && !controls(next)) clear()
      setStatus(next)
      setOffline('')
      const saved = view === 'thumbnail' && next.state === 'Stopped' && !!next.lastFrame && !next.private
      if (s.headless || (!next.running && !saved) || (next.private && !s.lease)) {
        lastPreview.current = 0
        setFrame(undefined)
      } else if (result.image && (saved || (result.width && result.height)))
        setFrame({
          src: 'data:image/jpeg;base64,' + result.image,
          width: result.width ?? 1280,
          height: result.height ?? 800,
          at: result.at || next.lastFrame || Date.now(),
        })
    },
    [clear, employeeId, view],
  )
  useEffect(() => {
    const s = session.current
    s.mounted = true
    return () => {
      s.mounted = false
      s.generation++
      // Closing a viewer never hands a private session back to automation.
      // Without heartbeats the coordinator expires the lease into a paused state.
      s.lease = ''
    }
  }, [])
  useEffect(() => {
    let alive = true,
      visible = true,
      pending = false,
      again = false,
      timer = 0,
      latency = 0
    const s = session.current
    function schedule(ms = 0) {
      clearTimeout(timer)
      if (alive && visible && !document.hidden) timer = window.setTimeout(poll, ms)
    }
    async function poll() {
      if (!alive || document.hidden || !visible) return
      if (pending) {
        again = true
        return
      }
      if (s.busy) {
        schedule(180)
        return
      }
      const rev = s.generation
      const begin = performance.now()
      pending = true
      let wait = 1800
      try {
        const thumbnail = view === 'thumbnail'
        const width = area.current?.clientWidth || 900
        const adapted = Math.round(
          Math.min(1280, Math.max(480, width * Math.min(1.5, window.devicePixelRatio || 1))),
        )
        const low = quality === 'Low' || (quality === 'Auto' && latency > 600)
        const request: ComputerCommand =
          s.running && !s.headless && view !== 'status' && (!s.private || s.lease)
            ? {
                op: 'frame',
                width: thumbnail ? 320 : low ? 640 : quality === 'High' ? 1280 : adapted,
                quality: thumbnail ? 40 : low ? 48 : quality === 'High' ? 90 : 73,
                ...(s.lease ? { lease: s.lease } : {}),
              }
            : { op: 'status' }
        const result = await call(request)
        if (!alive || rev !== s.generation) return
        apply(result)
        const state = result.status
        if (
          thumbnail &&
          !s.headless &&
          state.state === 'Stopped' &&
          state.lastFrame &&
          !state.private &&
          lastPreview.current !== state.lastFrame
        ) {
          const cached = await call({ op: 'frame', width: 360, quality: 40 })
          if (!alive || rev !== s.generation) return
          lastPreview.current = state.lastFrame
          apply(cached)
        }
        latency = (performance.now() - begin) * 0.35 + latency * 0.65
        if (s.running && !s.headless && view !== 'status' && (!s.private || s.lease))
          wait = request.op === 'status' ? 0 : thumbnail ? 3600 : s.lease ? 70 : 280
        else if (view !== 'full') wait = 5000
      } catch (error) {
        if (alive && rev === s.generation) {
          const sensitive = s.private
          clear()
          s.running = false
          setStatus(undefined)
          setOffline(
            sensitive ? 'Private session disconnected. Verify control before continuing.' : humanError(error),
          )
          wait = 3500
        }
      } finally {
        pending = false
        schedule(again ? 0 : wait)
        again = false
      }
    }
    refresh.current = () => schedule()
    const visibility = () => schedule()
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            visible = !!entries[0]?.isIntersecting
            schedule()
          })
        : undefined
    if (view !== 'full' && area.current) observer?.observe(area.current)
    document.addEventListener('visibilitychange', visibility)
    schedule()
    return () => {
      alive = false
      clearTimeout(timer)
      observer?.disconnect()
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [apply, call, clear, view, quality])
  useEffect(() => {
    if (!lease) return
    let alive = true,
      pending = false
    const timer = window.setInterval(async () => {
      const s = session.current
      if (pending || s.lease !== lease) return
      pending = true
      try {
        await call({ op: 'heartbeat', lease })
      } catch {
        if (alive && s.lease === lease) {
          s.generation++
          clear()
          setError('Control could not be verified. Take control again before sending input.')
          refresh.current()
        }
      } finally {
        pending = false
      }
    }, 10000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [lease, call, clear])
  const submit = useCallback(
    async (command: ComputerCommand) => {
      const s = session.current
      if (!s.mounted || s.busy) return
      s.busy = true
      s.generation++
      setBusy(command.op)
      setError('')
      try {
        // Drop outstanding owner input for an emergency stop. A normal return
        // still waits for the owner's last edits to reach the guest.
        if (command.op === 'forceStop') clear()
        else await inputTail.current
        if (!s.mounted) return
        const result = await call(command)
        if (!s.mounted) return
        if (command.op === 'take') {
          if (!result.lease || !controls(result.status)) throw Error('Control transfer was not confirmed.')
          s.lease = result.lease
          setLease(result.lease)
        }
        if (command.op === 'return') clear()
        if (command.op === 'private') setFrame(undefined)
        apply(result)
        return result
      } catch (e) {
        if (s.mounted)
          setError(
            s.private ? 'Private action was not confirmed. Check the desktop and try again.' : humanError(e),
          )
      } finally {
        s.busy = false
        if (s.mounted) {
          setBusy('')
          refresh.current()
        }
      }
    },
    [call, clear, apply],
  )
  const send = useCallback(
    (event: InputEvent) => {
      const s = session.current
      if (!s.lease || s.busy || !s.mounted) return
      if (event.kind === 'move' && waiting.current > 0) return
      if (waiting.current > 96 && event.kind !== 'up') {
        setError('Input queue full. Wait for the desktop to catch up.')
        return
      }
      const token = s.lease
      waiting.current++
      inputTail.current = inputTail.current.then(async () => {
        try {
          if (s.mounted && s.lease === token) await call({ op: 'input', lease: token, ...event })
        } catch {
          if (s.mounted && s.lease === token) {
            setError('Input interrupted. Verify the desktop before trying again.')
            s.generation++
            clear()
          }
        } finally {
          waiting.current--
          if (s.mounted && event.kind !== 'move' && !waiting.current) refresh.current()
        }
      })
    },
    [call, clear],
  )
  return {
    area,
    status,
    quality,
    setQuality,
    frame,
    lease,
    busy,
    issue: offline || error || status?.error,
    submit,
    send,
    reconnect: () => refresh.current(),
  }
}
