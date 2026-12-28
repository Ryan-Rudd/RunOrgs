import { Camera, Minus, Plus, RotateCcw } from 'lucide-react'
import { useRef, useState, useEffect } from 'react'
import './picture.css'

interface Props {
  name: string
  value?: string
  onChange: (value: string) => void
  logo?: boolean
}

const SIZE = 256
const CENTER = { x: 0, y: 0, zoom: 1 }
const limit = (value: number, max: number) => Math.max(-max, Math.min(max, value))

/** Decode into a sandboxed image and keep only the rendered PNG. Avoid injecting SVG markup. */
async function decode(file: File, logo: boolean) {
  if (!['image/png', 'image/jpeg', 'image/webp', ...(logo ? ['image/svg+xml'] : [])].includes(file.type)) {
    throw Error('Choose a PNG, JPG or WebP image' + (logo ? ', or an SVG logo.' : '.'))
  }
  if (file.size > 8 * 1024 ** 2) throw Error('Choose an image smaller than 8 MB.')
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    image.src = url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 40e6) {
      throw Error('Choose an image up to 40 megapixels.')
    }
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function Picture({ value, onChange, name, logo = false }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [image, setImage] = useState<HTMLImageElement>()
  const [crop, setCrop] = useState(CENTER)
  const [error, setError] = useState('')
  const label = logo ? 'logo' : 'photo'
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
  const fit = image ? SIZE / (logo ? Math.max : Math.min)(image.naturalWidth, image.naturalHeight) : 1
  const width = (image?.naturalWidth || 0) * fit * crop.zoom
  const height = (image?.naturalHeight || 0) * fit * crop.zoom

  useEffect(() => {
    if (!image || !canvas.current) return
    const context = canvas.current.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, SIZE, SIZE)
    context.drawImage(image, (SIZE - width) / 2 + crop.x, (SIZE - height) / 2 + crop.y, width, height)
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [crop, height, image, width])

  function move(x: number, y: number) {
    setCrop({
      ...crop,
      x: limit(x, Math.abs(width - SIZE) / 2),
      y: limit(y, Math.abs(height - SIZE) / 2),
    })
  }

  return (
    <div className="ob-pic" data-logo={logo}>
      <button
        className="ob-pic-target"
        type="button"
        aria-label={'Upload ' + label}
        title={'Upload ' + label}
        onClick={() => input.current?.click()}
      >
        {value ? (
          <img src={value.replace(/^\/avatars\//, './avatars/')} alt="" />
        ) : (
          initials || <Camera size={20} />
        )}
        {(value || initials) && (
          <span>
            <Camera size={12} />
          </span>
        )}
      </button>
      <input
        type="file"
        ref={input}
        hidden
        accept={'image/jpeg,image/png,image/webp' + (logo ? ',image/svg+xml' : '')}
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (!file) return
          setError('')
          try {
            setCrop(CENTER)
            setImage(await decode(file, logo))
          } catch (err) {
            setError(
              err instanceof Error && err.name === 'Error'
                ? err.message
                : 'Couldn’t read this image. Choose another file.',
            )
          }
        }}
      />
      {value && (
        <button className="ob-pic-remove" type="button" onClick={() => onChange('')}>
          Remove
        </button>
      )}
      {error && <span role="alert">{error}</span>}
      <dialog
        ref={dialog}
        aria-label={'Adjust ' + label}
        onClose={() => setImage(undefined)}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <h2>Adjust {label}</h2>
        <p>Drag or use the arrow keys to reposition.</p>
        <canvas
          ref={canvas}
          tabIndex={0}
          width={SIZE}
          height={SIZE}
          aria-label="Image position"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX - crop.x, y: e.clientY - crop.y }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current) move(e.clientX - drag.current.x, e.clientY - drag.current.y)
          }}
          onLostPointerCapture={() => {
            drag.current = null
          }}
          onKeyDown={(e) => {
            if (!e.key.startsWith('Arrow')) return
            e.preventDefault()
            move(
              crop.x + (e.key === 'ArrowLeft' ? -4 : e.key === 'ArrowRight' ? 4 : 0),
              crop.y + (e.key === 'ArrowUp' ? -4 : e.key === 'ArrowDown' ? 4 : 0),
            )
          }}
        />
        <div>
          <Minus size={14} />
          <input
            type="range"
            aria-label="Zoom"
            min="1"
            max="4"
            step=".01"
            value={crop.zoom}
            onChange={(e) => {
              const zoom = Number(e.target.value)
              const scale = zoom / crop.zoom
              setCrop({
                zoom,
                x: limit(crop.x * scale, Math.abs(width * scale - SIZE) / 2),
                y: limit(crop.y * scale, Math.abs(height * scale - SIZE) / 2),
              })
            }}
          />
          <Plus size={14} />
          <button type="button" title="Reset" aria-label="Reset crop" onClick={() => setCrop(CENTER)}>
            <RotateCcw size={16} />
          </button>
        </div>
        <div>
          <button type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (canvas.current) onChange(canvas.current.toDataURL('image/png'))
              dialog.current?.close()
            }}
          >
            Use {label}
          </button>
        </div>
      </dialog>
    </div>
  )
}
