import { Pencil, Shuffle } from 'lucide-react'
import { useRef, useState } from 'react'
import { avatarFor } from './avatar'
import './bot.css'

const shapes = [
  ['Orbit', 'M9 2h2v3h4v2h2v2h1v4h-2v2h-3v2h-2v-2H9v2H7v-2H4v-2H2V9h1V7h2V5h4Z'],
  ['Kit', 'M3 4h2v1h2v1h6V5h2V4h2v10h-2v2H5v-2H3Z'],
  ['Bloom', 'M6 2h3v1h2V2h3v2h-3v2h4v1h2v7h-2v1h-2v2h-2v-2H9v2H7v-2H5v-1H3V7h2V6h4V4H6Z'],
  ['Nova', 'M8 2h4v2h2v2h2v2h2v4h-2v2h-2v2h-2v2H8v-2H6v-2H4v-2H2V8h2V6h2V4h2Z'],
  ['Echo', 'M6 4h8v2h2v2h2v5h-2v3H4v-3H2V8h2V6h2Z'],
  ['Wisp', 'M7 3h6v1h2v2h1v2h1v8h-3v-2h-2v2H8v-2H6v2H3V8h1V6h1V4h2Z'],
]
const faces = [
  ['Bright', 'M6 8h2v4H6zM12 8h2v4h-2z'],
  ['Happy', 'M5 10h1V8h3v2h1v1H8v-1H7v1H5zM11 10h1V8h3v2h1v1h-2v-1h-1v1h-2z'],
  ['Visor', 'M5 8h10v3h-1v1h-3v-2H9v2H6v-1H5z'],
  ['Wink', 'M6 8h2v4H6zM11 10h4v2h-4z'],
  ['Calm', 'M5 9h4v2H5zM11 9h4v2h-4z'],
]
const colors = [
  ['Lime', '#cbf371', '#303c21'],
  ['Sky', '#84caff', '#203750'],
  ['Rose', '#ff9fb9', '#482637'],
  ['Apricot', '#ffac71', '#492e24'],
  ['Lilac', '#c2a6ff', '#362b51'],
  ['Mint', '#71e1c5', '#193e39'],
  ['Honey', '#ffda68', '#473820'],
  ['Pearl', '#e3e6ed', '#343942'],
]

export function Bot({ code, plain = false }: { code: string; plain?: boolean }) {
  const [body, eyes, tint] = code.slice(5).split('').map(Number)
  const [, fill, base] = colors[tint]
  return (
    <svg className="ro-bot" aria-hidden="true" data-avatar={code} viewBox="0 0 20 20">
      {!plain && <circle cx="10" cy="10" r="10" fill={base} />}
      <path fill={fill} d={shapes[body][1]} />
      <path fill="#14151a" d={faces[eyes][1]} />
    </svg>
  )
}

export function BotPicker({
  seed,
  value,
  onChange,
}: {
  seed: string
  value?: string
  onChange: (code: string) => void
}) {
  const current = avatarFor(value, seed)
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(current)
  const groups = [shapes, faces, colors]
  function change(slot: number, choice: number) {
    return draft.slice(0, 5 + slot) + choice + draft.slice(6 + slot)
  }
  return (
    <div className="bot-picker">
      <button
        className="bot-edit"
        type="button"
        title="Customize avatar"
        aria-label="Customize avatar"
        onClick={() => {
          setDraft(current)
          dialog.current?.showModal()
        }}
      >
        <Bot code={current} />
        <span>
          <Pencil size={12} />
        </span>
      </button>
      <dialog ref={dialog} aria-label="Customize avatar" onKeyDown={(e) => e.stopPropagation()}>
        <h2>Customize avatar</h2>
        <div className="bot-stage">
          <Bot code={draft} />
          <button
            type="button"
            title="Shuffle avatar"
            aria-label="Shuffle avatar"
            onClick={() => {
              const next = groups.map((g) => Math.floor(Math.random() * g.length)).join('')
              setDraft(
                'bot1:' + next === draft ? change(0, (Number(next[0]) + 1) % shapes.length) : 'bot1:' + next,
              )
            }}
          >
            <Shuffle size={16} />
          </button>
        </div>
        {groups.map((options, i) => (
          <fieldset key={i}>
            <legend>{['Shape', 'Expression', 'Color'][i]}</legend>
            <div>
              {options.map(([name, color], j) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  aria-label={name}
                  aria-pressed={draft[5 + i] === String(j)}
                  onClick={() => setDraft(change(i, j))}
                >
                  {i === 2 ? <span style={{ background: color }} /> : <Bot code={change(i, j)} plain />}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="bot-actions">
          <button type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onChange(draft)
              dialog.current?.close()
            }}
          >
            Use avatar
          </button>
        </div>
      </dialog>
    </div>
  )
}
