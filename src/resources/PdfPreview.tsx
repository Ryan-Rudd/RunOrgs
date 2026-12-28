import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButton } from '../ui'
import { dataUrlBytes } from './documentIO'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

/** Rasterize a single page. No forms, scripting, embedded links or external requests. */
export function PdfPreview({ data }: { data: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(0)
  const [status, setStatus] = useState('')
  useEffect(() => {
    let cancelled = false
    let destroy: (() => void) | undefined
    async function renderPage() {
      const pdf = await import('pdfjs-dist')
      if (cancelled) return
      pdf.GlobalWorkerOptions.workerSrc = worker
      const task = pdf.getDocument({
        data: dataUrlBytes(data),
        useWorkerFetch: false,
        useWasm: false,
        maxImageSize: 16e6,
      })
      destroy = () => {
        void task.destroy()
      }
      const doc = await task.promise
      if (cancelled) return
      setPages(doc.numPages)
      const current = await doc.getPage(page)
      const target = canvas.current
      if (cancelled || !target) return
      const size = current.getViewport({ scale: 1 })
      const viewport = current.getViewport({ scale: Math.min(1300 / size.width, 1800 / size.height) })
      target.width = viewport.width
      target.height = viewport.height
      await current.render({ canvas: target, viewport, annotationMode: pdf.AnnotationMode.DISABLE }).promise
      if (!cancelled) setStatus('')
    }
    setStatus('Preparing PDF…')
    renderPage().catch(() => {
      if (!cancelled) setStatus('Cannot open this PDF. Try downloading the original file.')
    })
    return () => {
      cancelled = true
      destroy?.()
    }
  }, [data, page])
  return (
    <div>
      <canvas className="res-media" ref={canvas} hidden={!!status} aria-label={'PDF page ' + page} />
      {status && (
        <p role="status" className="muted">
          {status}
        </p>
      )}
      {pages > 1 && (
        <div className="row" style={{ justifyContent: 'center' }}>
          <IconButton label="Previous page" disabled={page === 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft />
          </IconButton>
          {page} / {pages}
          <IconButton label="Next page" disabled={page === pages} onClick={() => setPage(page + 1)}>
            <ChevronRight />
          </IconButton>
        </div>
      )}
    </div>
  )
}
