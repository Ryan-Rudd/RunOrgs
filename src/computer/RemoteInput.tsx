import { useEffect, useRef, useState } from 'react'
import { LockKeyhole } from 'lucide-react'
import { Dialog } from '../ui'
import type { Session, InputEvent } from './desktopSession'

export function location(
  x: number,
  y: number,
  box: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  frame: { width: number; height: number },
) {
  const scaled = (n: number, origin: number, size: number, total: number) =>
    Math.min(total - 1, Math.max(0, Math.floor(((n - origin) * total) / Math.max(1, size))))
  return { x: scaled(x, box.left, box.width, frame.width), y: scaled(y, box.top, box.height, frame.height) }
}
const controls: Record<string, string> = {
  Enter: 'Return',
  Tab: 'Tab',
  Escape: 'Escape',
  Backspace: 'BackSpace',
  Delete: 'Delete',
  ArrowRight: 'Right',
  ArrowLeft: 'Left',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Home: 'Home',
  End: 'End',
  PageUp: 'Prior',
  PageDown: 'Next',
  Insert: 'Insert',
}
const names: Record<string, string> = {
  ' ': 'space',
  '+': 'plus',
  '-': 'minus',
  '=': 'equal',
  '.': 'period',
  ',': 'comma',
  '/': 'slash',
  '[': 'bracketleft',
  ']': 'bracketright',
  ';': 'semicolon',
}
export function guestKey({
  key,
  shiftKey,
  ctrlKey,
  altKey,
  metaKey,
}: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey'>): InputEvent | undefined {
  if (!ctrlKey && !metaKey && !altKey && [...key].length === 1) return { kind: 'text', text: key }
  const code =
    controls[key] ||
    names[key] ||
    (/^F([1-9]|1[0-2])$/.test(key) ? key : /^[a-zA-Z0-9]$/.test(key) ? key.toLowerCase() : '')
  if (!code) return
  return {
    kind: 'key',
    key: [ctrlKey || metaKey ? 'ctrl' : '', altKey ? 'alt' : '', shiftKey ? 'shift' : '', code]
      .filter(Boolean)
      .join('+'),
  }
}

export function RemoteInput({ session, name, actual }: { session: Session; name: string; actual: boolean }) {
  const { lease, frame, send, busy } = session
  const target = useRef<HTMLImageElement>(null)
  const drag = useRef<{ id: number; button: number; x: number; y: number } | undefined>(undefined)
  const active = !!lease && !busy
  const width = frame?.width
  const height = frame?.height
  useEffect(() => {
    const img = target.current
    if (!img || !active || !width || !height) return
    img.focus({ preventScroll: true })
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const point = location(e.clientX, e.clientY, img.getBoundingClientRect(), { width, height })
      send({ kind: 'scroll', ...point, button: e.deltaY < 0 ? 4 : 5 })
    }
    img.addEventListener('wheel', wheel, { passive: false })
    return () => {
      img.removeEventListener('wheel', wheel)
    }
  }, [active, width, height, send])
  if (!frame) return null
  const point = (e: React.PointerEvent<HTMLImageElement>) =>
    location(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), frame)
  const up = (e: React.PointerEvent<HTMLImageElement>) => {
    const held = drag.current
    if (!active || !held || held.id !== e.pointerId) return
    drag.current = undefined
    send({ kind: 'up', ...point(e), button: held.button })
  }
  return (
    <div className="ro-stream ro-desktop-stream" data-actual={actual}>
      <img
        ref={target}
        src={frame.src}
        alt={'Live desktop for ' + name}
        tabIndex={active ? 0 : -1}
        style={
          actual ? { width: frame.width, height: frame.height } : { aspectRatio: frame.width + '/' + frame.height }
        }
        data-mine={active}
        draggable={false}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (!active || e.nativeEvent.isComposing) return
          e.stopPropagation()
          if (e.key === 'Escape' && e.shiftKey) {
            e.preventDefault()
            e.currentTarget.blur()
            return
          }
          const event = guestKey(e)
          if (event) {
            e.preventDefault()
            send(event)
          }
        }}
        onPointerDown={(e) => {
          if (!active || !e.isPrimary || e.button > 2) return
          e.preventDefault()
          e.currentTarget.focus()
          e.currentTarget.setPointerCapture(e.pointerId)
          const button = e.button + 1
          drag.current = { id: e.pointerId, button, ...point(e) }
          send({ kind: 'down', ...point(e), button })
        }}
        onPointerMove={(e) => {
          if (active && e.isPrimary) send({ kind: 'move', ...point(e) })
        }}
        onLostPointerCapture={up}
        onPointerCancel={up}
        onPointerUp={up}
      />
    </div>
  )
}

export function PrivateLogin({ orgId, employeeId, lease }: { orgId: string; employeeId: string; lease: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        <LockKeyhole />
        Use Vault login
      </button>
      {open && <LoginPicker orgId={orgId} employeeId={employeeId} lease={lease} close={() => setOpen(false)} />}
    </>
  )
}

function LoginPicker({
  orgId,
  employeeId,
  lease,
  close,
}: {
  orgId: string
  employeeId: string
  lease: string
  close: () => void
}) {
  const [items, setItems] = useState<{ id: string; name: string }[]>()
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let mounted = true
    void window.desktop!.computerVault({ action: 'list', orgId, employeeId }).then(
      (res) => {
        if (mounted) setItems(res.items)
      },
      () => {
        if (mounted) setError('Private login access unavailable. Check the current grant and computer access.')
      },
    )
    return () => {
      mounted = false
    }
  }, [orgId, employeeId])
  async function fill() {
    if (!selected || busy) return
    setBusy(true)
    try {
      const res = await window.desktop!.computerVault({
        action: 'fill',
        orgId,
        employeeId,
        itemId: selected,
        lease,
      })
      if (res.filled) close()
    } catch {
      setError('Login was not confirmed. Check the grant and take control again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title="Use a Vault login"
      onClose={() => {
        if (!busy) close()
      }}
      description="Verify the site and focus its password field first. Complete MFA manually and leave the sign-in page before returning control."
    >
      {error ? (
        <p role="alert">{error}</p>
      ) : !items ? (
        <p>Checking approved logins…</p>
      ) : !items.length ? (
        <p>No active login grants for this employee. Manage access in Vault.</p>
      ) : (
        <label className="field">
          Approved login
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">Choose a login</option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="dialog-actions">
        <button className="btn" disabled={busy} onClick={close}>
          Cancel
        </button>
        <button className="primary" disabled={busy || !selected || !!error} onClick={fill}>
          Fill password
        </button>
      </div>
    </Dialog>
  )
}
