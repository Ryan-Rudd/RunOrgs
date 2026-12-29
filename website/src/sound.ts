// All sounds are synthesized locally. No AudioContext, network request or
// scheduling work until the visitor enables sound with a gesture.
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const jitter = (lo: number, hi: number) => lo + Math.random() * (hi - lo)
const seats = [0.35, -0.38, -0.44, 0.47, -0.7, 0.7, 0.3, -0.3]

class Room {
  readonly ctx = new AudioContext({ latencyHint: 'interactive' })
  readonly master = this.ctx.createGain()
  readonly air = this.ctx.createGain()
  private readonly noise: AudioBuffer
  private readonly reflection = this.ctx.createDelay(0.1)

  constructor() {
    const c = this.ctx
    this.master.gain.value = 0
    this.master.connect(c.destination)
    // A single early reflection softens dry mechanical clicks.
    this.reflection.delayTime.value = 0.032
    const wall = c.createBiquadFilter()
    wall.frequency.value = 1700
    const wet = c.createGain()
    wet.gain.value = 0.15
    this.reflection.connect(wall).connect(wet).connect(this.master)

    this.noise = c.createBuffer(1, 3 * c.sampleRate, c.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = jitter(-1, 1)

    this.air.gain.value = 0
    this.air.connect(this.master)
    for (const side of [-1, 1]) {
      const source = this.grain()
      const duct = c.createBiquadFilter()
      duct.frequency.value = 285 + 40 * side
      duct.Q.value = -4
      const pan = c.createStereoPanner()
      pan.pan.value = side * 0.6
      source.connect(duct).connect(pan).connect(this.air)
      source.start(0, 1 + 0.7 * side)
    }
  }

  private grain() {
    const source = this.ctx.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    return source
  }

  // Short filtered noise transients for contact, friction and release.
  private hit(out: AudioNode, delay: number, hz: number, duration: number, level: number, attack = 0.002, q = 1) {
    const c = this.ctx
    const start = c.currentTime + delay
    const source = this.grain()
    const filter = c.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    const gain = c.createGain()
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(level, start + attack)
    gain.gain.exponentialRampToValueAtTime(0.00001, start + duration)
    source.connect(filter).connect(gain).connect(out)
    source.start(start, jitter(0, 2))
    source.stop(start + duration)
  }

  private motor(out: AudioNode, from: number, to: number, duration: number, level: number) {
    const c = this.ctx
    const t = c.currentTime
    const o = c.createOscillator()
    const gain = c.createGain()
    o.frequency.setValueAtTime(from, t)
    o.frequency.exponentialRampToValueAtTime(to, t + duration * 0.7)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(level, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.00001, t + duration)
    o.connect(gain).connect(out)
    o.start(t)
    o.stop(t + duration)
  }

  cue(name: string, side: number, level: number) {
    const c = this.ctx
    const volume = c.createGain()
    volume.gain.value = level
    const out = c.createStereoPanner()
    out.pan.value = Math.max(-1, Math.min(1, side))
    volume.connect(out)
    out.connect(this.master)
    out.connect(this.reflection)
    const strike = this.hit.bind(this, volume)
    switch (name) {
      case 'lamp':
      case 'tap':
        strike(0, 2200, 0.045, 0.12)
        strike(name === 'lamp' ? 0.075 : 0.04, 880, 0.06, 0.15)
        if (name === 'lamp') strike(0.08, 430, 0.14, 0.16)
        break
      case 'type': {
        const key = jitter(0.85, 1.16)
        strike(0, 2900 * key, 0.035, 0.1)
        strike(0.004, 620 * key, 0.09, 0.18)
        strike(jitter(0.048, 0.072), 1450 * key, 0.04, 0.08)
        break
      }
      case 'paper':
        for (let i = 0; i < 5; i++) strike(i * 0.042, jitter(1600, 4500), 0.19, 0.037, 0.028)
        break
      case 'printer':
        this.motor(volume, 162, 213, 1.1, 0.03)
        for (let i = 0; i < 16; i++) strike(i * 0.038, 520, 0.12, 0.074)
        strike(0.31, 1800, 0.44, 0.05, 0.13)
        strike(0.62, 720, 0.08, 0.13)
        break
      case 'drawer':
      case 'chair':
        for (let i = 0; i < 8; i++) strike(i * 0.035, jitter(180, 380), 0.21, 0.14, 0.014)
        if (name === 'drawer') {
          strike(0.3, 1450, 0.05, 0.087)
          strike(0.32, 240, 0.23, 0.24)
        }
        break
      case 'step':
        strike(0, 138, 0.24, 0.28, 0.008)
        strike(0.042, 680, 0.17, 0.09, 0.025)
        break
      case 'approve':
      case 'hire':
        // A damped glass tap, with an inharmonic upper partial.
        this.motor(volume, 934, 932, 0.47, 0.038)
        this.motor(volume, 2190, 2184, 0.19, 0.011)
        break
      case 'murmur':
        // Distant vowels, with no recorded speech or intelligible content.
        for (let i = 0; i < 6; i++) {
          const start = i * 0.18
          strike(start, jitter(240, 420), 0.46, 0.2, 0.085, 5)
          strike(start, jitter(640, 1060), 0.32, 0.067, 0.09, 7)
        }
    }
  }
}

export class OfficeAudio {
  enabled = false
  private room?: Room
  private timer?: number
  private progress = 0
  private night = 0
  private focus = -1
  private explore = false
  private burst = 0
  private seat = 0
  private last = new Map<string, number>()
  private airLevel = 0

  async toggle(): Promise<boolean> {
    try {
      if (!this.room) {
        this.room = new Room()
        document.addEventListener('visibilitychange', this.sync)
      }
      this.enabled = !this.enabled
      await this.sync()
    } catch {
      this.enabled = false
    }
    return this.enabled
  }

  private sync = async () => {
    const room = this.room
    if (!room) return
    window.clearTimeout(this.timer)
    const { ctx, master } = room
    if (document.hidden || !this.enabled) {
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.015)
      this.timer = window.setTimeout(() => {
        if (document.hidden || !this.enabled) void ctx.suspend().catch(() => {})
      }, 95)
      return
    }
    try {
      await ctx.resume()
      if (!this.enabled || document.hidden) return
      master.gain.setTargetAtTime(0.7, ctx.currentTime, 0.05)
      this.update(this.progress, this.night, this.focus, this.explore)
      this.schedule()
    } catch {
      this.enabled = false
    }
  }

  update(progress: number, night: number, focus: number, explore: boolean) {
    this.progress = progress
    this.night = clamp(night)
    this.focus = focus
    this.explore = explore
    if (!this.enabled || !this.room || document.hidden) return
    const level = (0.043 + 0.03 * clamp(progress * 2)) * (1 - 0.64 * this.night)
    if (Math.abs(this.airLevel - level) > 0.001) {
      this.airLevel = level
      this.room.air.gain.setTargetAtTime(level, this.room.ctx.currentTime, 0.38)
    }
  }

  play(event: string, pan = 0) {
    if (!this.room || !this.enabled || document.hidden) return
    const now = this.room.ctx.currentTime
    if (now - (this.last.get(event) ?? -10) < (event === 'type' ? 0.06 : 0.14)) return
    this.last.set(event, now)
    this.room.cue(event, pan, 0.8 - 0.2 * this.night)
  }

  private schedule = () => {
    if (!this.room || !this.enabled || document.hidden) return
    const { progress, night, focus, explore } = this
    const populated = progress > 0.24 || explore
    const busy = clamp((progress - 0.22) * 6)
    let delay = jitter(700, 2100) * (1 + 1.8 * night)
    if (populated) {
      if (this.burst === 0) {
        this.seat = focus >= 0 ? focus : Math.floor(jitter(0, 1 + 7 * busy))
        if (night < 0.4 && busy > 0.4 && Math.random() < 0.22) {
          this.room.cue(Math.random() < 0.55 ? 'murmur' : 'step', jitter(-0.7, 0.7), 0.18)
        } else {
          this.burst = Math.floor(jitter(3, 9))
        }
      }
      if (this.burst > 0) {
        const distance = focus >= 0 ? (focus === 3 ? 0.69 : 0.51) : explore ? 0.34 : 0.21
        this.room.cue('type', seats[this.seat] ?? 0, distance * jitter(0.65, 1) * (1 - night * 0.48))
        if (--this.burst > 0) delay = jitter(83, 198)
      }
    }
    this.timer = window.setTimeout(this.schedule, delay)
  }
}
