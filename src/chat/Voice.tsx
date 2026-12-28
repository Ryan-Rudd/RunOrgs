import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'

export function Voice({ cancel, attach }: { cancel: () => void; attach: (file: File) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [seconds, setSeconds] = useState(0)
  const [status, setStatus] = useState('Requesting microphone access…')
  const rec = useRef<MediaRecorder | null>(null)
  const submit = useRef(false)
  useEffect(() => {
    let disposed = false
    let stream: MediaStream | undefined
    let context: AudioContext | undefined
    let ticker: number | undefined
    function release() {
      stream?.getTracks().forEach((track) => track.stop())
      if (context && context.state !== 'closed') void context.close()
      window.clearInterval(ticker)
    }

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
          setStatus('Recording requires a desktop or browser with microphone support.')
          return
        }
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        if (disposed) return release()

        context = new AudioContext()
        const analyser = context.createAnalyser()
        analyser.fftSize = 1024
        context.createMediaStreamSource(stream).connect(analyser)
        const data = new Uint8Array(analyser.fftSize)
        const recorder = new MediaRecorder(stream)
        rec.current = recorder
        const pieces: Blob[] = []
        recorder.ondataavailable = (e) => {
          if (e.data.size) pieces.push(e.data)
        }
        recorder.onerror = () => {
          release()
          if (!disposed) setStatus('Recording stopped. Check your microphone settings and try again.')
        }
        recorder.onstop = () => {
          release()
          if (disposed) return
          if (!pieces.length || !submit.current)
            return setStatus('Recording ended without a clip. Please try again.')
          const type = recorder.mimeType.split(';')[0]
          attach(
            new File(
              pieces,
              `Voice note ${new Date().toISOString().slice(11, 19).replaceAll(':', '-')}.${type === 'audio/mp4' ? 'm4a' : 'webm'}`,
              { type },
            ),
          )
        }
        recorder.start()
        setStatus('')
        const started = performance.now()
        ticker = window.setInterval(() => {
          const elapsed = Math.floor((performance.now() - started) / 1000)
          setSeconds(elapsed)
          if (elapsed >= 60 && recorder.state === 'recording') {
            submit.current = true
            recorder.stop()
            return
          }
          const surface = canvas.current
          const pen = surface?.getContext('2d')
          if (!surface || !pen) return
          analyser.getByteTimeDomainData(data)
          pen.clearRect(0, 0, surface.width, surface.height)
          pen.beginPath()
          pen.strokeStyle = getComputedStyle(surface).color
          pen.lineWidth = 2
          for (let i = 0; i < data.length; i++) {
            pen.lineTo((surface.width * i) / data.length, surface.height / 2 + (data[i] - 128))
          }
          pen.stroke()
        }, 65)
      } catch {
        release()
        if (!disposed)
          setStatus('Microphone unavailable. Allow access in system or browser settings, then try again.')
      }
    }
    void start()
    return () => {
      disposed = true
      if (rec.current?.state === 'recording') rec.current.stop()
      release()
    }
  }, [attach])

  return (
    <div className="ro-voice">
      <button type="button" title="Cancel recording" aria-label="Cancel recording" onClick={cancel}>
        <X size={16} />
      </button>
      {status ? (
        <span role="status">{status}</span>
      ) : (
        <>
          <time>0:{String(seconds).padStart(2, '0')}</time>
          <canvas width={320} height={42} ref={canvas} aria-label="Input waveform" />
          <span>
            Voice note · 60s limit
            <br />
            Transcription unavailable
          </span>
          <button
            type="button"
            title="Attach recording"
            aria-label="Attach recording"
            onClick={() => {
              submit.current = true
              if (rec.current?.state === 'recording') rec.current.stop()
            }}
          >
            <Check size={17} />
          </button>
        </>
      )}
    </div>
  )
}
