import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Focus, Minus, Plus, UsersRound } from 'lucide-react'
import { reportingTree } from './hierarchy'

interface ChartProps<T> {
  people: T[]
  owner: ReactNode
  renderEmployee: (employee: T) => ReactNode
}

export function Hierarchy<T extends { id: string; managerId?: string; name: string; archived?: boolean }>({
  people,
  owner,
  renderEmployee,
}: ChartProps<T>) {
  const [zoom, setZoom] = useState(1)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const branches = useMemo(() => reportingTree(people), [people])
  const canvas = useRef<HTMLDivElement>(null)
  const tree = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointerId: number; x: number; y: number } | null>(null)

  function center() {
    const el = canvas.current
    if (el) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
      el.scrollTop = 0
    }
  }

  useLayoutEffect(() => {
    const width = canvas.current?.clientWidth ?? 0
    const content = tree.current?.offsetWidth ?? 0
    if (width && content) setZoom(Math.min(1, Math.max(0.7, Math.floor(((width - 72) / content) * 10) / 10)))
    center()
  }, [])
  useLayoutEffect(center, [zoom])

  function toggle(id: string) {
    setCollapsed((old) => {
      const next = new Set(old)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function branch(employee?: T): ReactNode {
    const id = employee?.id ?? ''
    const direct = branches.get(id) ?? []
    const expanded = !collapsed.has(id)
    const vertical = direct.length > 1 && direct.every((p) => !branches.has(p.id)) && !!employee
    return (
      <li key={id}>
        <div className="pe-node">
          {employee ? renderEmployee(employee) : owner}
          {!!direct.length && (
            <button
              className="pe-reports"
              aria-expanded={expanded}
              aria-label={`${expanded ? 'Collapse' : 'Expand'} ${direct.length} ${direct.length === 1 ? 'report' : 'reports'} for ${employee?.name ?? 'owner'}`}
              onClick={() => toggle(id)}
            >
              <UsersRound size={13} />
              {direct.length} direct {direct.length === 1 ? 'report' : 'reports'}
              {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>
          )}
        </div>
        {!!direct.length && expanded && <ul className={vertical ? 'pe-vertical' : ''}>{direct.map(branch)}</ul>}
      </li>
    )
  }

  return (
    <div className="pe-chart">
      <div className="pe-tools" role="group" aria-label="Chart controls">
        <button
          title="Zoom out"
          aria-label="Zoom out"
          disabled={zoom <= 0.4}
          onClick={() => setZoom((z) => +(z - 0.1).toFixed(1))}
        >
          <Minus size={15} />
        </button>
        <button title="Reset zoom" onClick={() => setZoom(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <button
          title="Zoom in"
          aria-label="Zoom in"
          disabled={zoom >= 1.5}
          onClick={() => setZoom((z) => +(z + 0.1).toFixed(1))}
        >
          <Plus size={15} />
        </button>
        <button title="Center" aria-label="Center" onClick={center}>
          <Focus size={16} />
        </button>
      </div>
      <div
        ref={canvas}
        className="pe-canvas"
        tabIndex={0}
        role="region"
        aria-label="Reporting hierarchy"
        onPointerDown={(e) => {
          if (e.button !== 0 || (e.target as Element).closest('button')) return
          const el = e.currentTarget
          drag.current = { pointerId: e.pointerId, x: el.scrollLeft + e.clientX, y: el.scrollTop + e.clientY }
          el.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drag.current || drag.current.pointerId !== e.pointerId) return
          e.currentTarget.scrollLeft = drag.current.x - e.clientX
          e.currentTarget.scrollTop = drag.current.y - e.clientY
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      >
        <div className="pe-tree" ref={tree} style={{ zoom }}>
          <ul>{branch()}</ul>
        </div>
      </div>
    </div>
  )
}
