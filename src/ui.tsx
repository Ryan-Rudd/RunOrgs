import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Dialog as RD, Tooltip, ContextMenu, DropdownMenu } from 'radix-ui'
import { X, type LucideIcon, Building2 } from 'lucide-react'
import { close } from './store'
import type { Org, Owner } from './model'

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg
      className="ro-logo"
      aria-label="RunOrgs"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
    >
      <path fillRule="evenodd" d="M3 2h14a10 10 0 0 1 4 19.17L30 30h-9.8L10 19.4V30H3zm7 4.2v12l10-6z" />
    </svg>
  )
}
export function OrgIcon({ org, size = 20 }: { org: Org; size?: number }) {
  const paths: Record<string, string> = {
    stride: 'M1 20 11 3h5L6 20zM9 20l8-14 2.6 4.5L14 20zm8 0 4-7 3 7z',
    statkin: 'M1 19 6 9h4L5 19zm7 0 8-16h4l-8 16zm7 0 5-10h4l-5 10z',
    games: 'M2 3h6v12l4 3 4-3V3h6v14l-10 6L2 17zM10 3h4v11l-2 1.5-2-1.5z',
    srdreams: 'M12 0q0 12 12 12-12 0-12 12Q12 12 0 12 12 12 12 0Z',
  }
  if (org.logo?.startsWith('data:image/'))
    return (
      <img className="ro-org-icon" style={{ width: size, height: size, borderRadius: 4 }} src={org.logo} alt="" />
    )
  return paths[org.id] ? (
    <svg className="ro-org-icon" width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d={paths[org.id]} />
    </svg>
  ) : (
    <Building2 size={size} style={{ width: size, height: size }} />
  )
}
export function Avatar({ person, size = 32, status }: { person: Owner; size?: number; status?: string }) {
  const [broken, set] = useState('')
  const src = person.photo?.replace(/^\/avatars\//, './avatars/')
  return (
    <span
      className="ro-avatar"
      style={{ width: size, height: size, fontSize: size * 0.365 }}
      title={status ? person.name + ' · ' + status : person.name}
    >
      {src && src !== broken && /^(data:image\/|\.\/avatars\/)/.test(src) ? (
        <img src={src} alt="" onError={() => set(src)} />
      ) : (
        person.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((x) => x[0])
          .join('')
          .toUpperCase()
      )}
      {status && <span className="ro-dot" role="img" aria-label={status} data-state={status} />}
    </span>
  )
}
export function IconButton({
  label,
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button type="button" aria-label={label} className={'ro-icon ' + className} {...p} />
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="ro-tooltip" sideOffset={6}>
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
export function Dialog({
  title,
  description,
  width = 520,
  children,
  onClose = close,
}: {
  title: ReactNode
  description?: ReactNode
  width?: number
  children: ReactNode
  onClose?: () => void
}) {
  return (
    <RD.Root
      open
      onOpenChange={(v) => {
        if (!v) onClose()
      }}
    >
      <RD.Portal>
        <RD.Overlay className="ro-backdrop" />
        <RD.Content
          className="ro-dialog"
          onOpenAutoFocus={(e) => {
            const input = (e.target as HTMLElement).querySelector<HTMLElement>('[data-initial-focus]')
            if (input) {
              e.preventDefault()
              input.focus()
            }
          }}
          style={{ width }}
          {...(!description ? { 'aria-describedby': undefined } : {})}
        >
          <div className="row ro-dialog-heading">
            <RD.Title>{title}</RD.Title>
            <RD.Close asChild>
              <button aria-label="Close" className="ro-icon">
                <X />
              </button>
            </RD.Close>
          </div>
          {description && <RD.Description className="ro-dialog-desc">{description}</RD.Description>}
          {children}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
export type MenuItem =
  'separator' | { label: string; icon?: LucideIcon; onSelect: () => void; danger?: boolean; disabled?: boolean }
export function Menu({
  trigger,
  items,
  context = false,
}: {
  trigger: ReactNode
  items: MenuItem[]
  context?: boolean
}) {
  const M = context ? ContextMenu : DropdownMenu
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content
          className="ro-menu"
          collisionPadding={8}
          {...(context ? {} : { sideOffset: 5, align: 'start' as const })}
        >
          {items.map((i, n) =>
            i === 'separator' ? (
              <hr key={n} />
            ) : (
              <M.Item
                key={n}
                className={'ro-menu-item ' + (i.danger ? 'danger' : '')}
                disabled={i.disabled}
                onSelect={() => {
                  i.onSelect()
                }}
              >
                {i.icon && <i.icon />}
                <span className="truncate">{i.label}</span>
              </M.Item>
            ),
          )}
        </M.Content>
      </M.Portal>
    </M.Root>
  )
}
export function PageView({
  title,
  actions,
  children,
}: {
  title: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="ro-page">
      <div className="ro-page-inner">
        <div className="row ro-page-title">
          <h1>{title}</h1>
          {actions && <div className="row">{actions}</div>}
        </div>
        {children}
      </div>
    </main>
  )
}
