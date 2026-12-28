import { useLayoutEffect } from 'react'
import { current, edit, useApp } from '../store'

// Only an explicit close in this window can return its control lease.
// Unmounts, navigation and connection loss must keep the runtime's pause behavior.
let viewer: { orgId: string; pcId: string; release: () => Promise<boolean> } | undefined
export function usePanelReturn(enabled: boolean, orgId: string, pcId: string, release: () => Promise<boolean>) {
  useLayoutEffect(() => {
    if (!enabled) return
    const entry = { orgId, pcId, release }
    viewer = entry
    return () => {
      if (viewer === entry) viewer = undefined
    }
  }, [enabled, orgId, pcId, release])
}

export async function closeComputerPanel() {
  const org = current(useApp.getState().ws)
  if (!org?.panel) return
  const active = viewer
  if (active && active.orgId === org.id && active.pcId === org.computerId && !(await active.release())) return
  edit((o) => {
    if (o.id === org.id && o.computerId === org.computerId) o.panel = false
  })
}
