import { clamp, position, type Ride, type Fix, type LL } from "./route"

export const speeds = [0.25, 0.5, 1, 2, 5, 10, 20]
export const baseKmh = 10
export function targetPace(speed: number, smart: boolean, street: boolean, fix: Fix, entrance: boolean) {
  const bend = fix.turn > 35 && fix.d - fix.part.start > 24 && fix.part.end - fix.d > 24
  // The selector is a ceiling. At faster settings Smart reaches it on straight roads.
  const factor = !smart
    ? 1
    : entrance || bend
      ? 0.38
      : (fix.grade ?? 0) < -7
        ? 0.6
        : speed > 1 && street && fix.turn >= 6
          ? 0.8
          : 1
  return (baseKmh * speed * factor) / 3.6
}

export type Match = { id: string; place: LL; d: number }
export type Frame = { id: string; done: (ok: boolean) => void }
type Output = {
  lookup: (point: Fix, previous?: Match) => Promise<Match | undefined>
  display: (frame?: Frame) => void
  cover: (at: number, kind: "street" | "air") => void
  move: (d: number) => void
  busy: (pending: boolean) => void
  warn: (message: string) => void
  note: (message: string) => void
  entrance: (looking: boolean) => void
}
const probeInterval = 8
const stepSize = 3
const maxSteps = 10

export const panoramaSpacing = (speed: number) => 8 * Math.max(1, speed)

// Track the fraction of the viewing interval, independent of the size of the
// next jump. Changing speed partway through a view preserves its elapsed time.
export class PanoramaCadence {
  private progress = 0

  reset() {
    this.progress = 0
  }

  advance(metres: number, speed: number, d: number, segmentEnd: number) {
    const spacing = panoramaSpacing(speed)
    this.progress += metres / spacing
    if (this.progress < 1) return
    this.reset()
    return Math.min(d + spacing, segmentEnd)
  }
}

// One session per uninterrupted traversal. Only a settled frame can commit
// an automatic street advance. Time spent waiting never becomes travel credit.
export class StreetClock {
  private current?: Match
  private shown?: Frame
  private cadence = new PanoramaCadence()
  private lastProbe = -Infinity
  private retryAt = 0
  private request = 0
  private locked = false
  private automatic = false
  private timer?: ReturnType<typeof setTimeout>
  private controller?: AbortController
  private currentDistance: number
  constructor(
    private ride: Ride,
    start: number,
    private entrances: boolean,
    private out: Output,
  ) {
    this.currentDistance = start
  }
  start() {
    this.search(this.currentDistance, "initial")
  }
  cancel() {
    this.request++
    clearTimeout(this.timer)
    this.controller?.abort()
    this.locked = false
    this.automatic = false
    this.out.busy(false)
    this.out.entrance(false)
  }
  pause() {
    if (!this.automatic) return
    this.cancel()
    this.cadence.reset()
    this.out.display(this.shown)
  }
  step(dir: 1 | -1) {
    if (!this.current || this.locked) return false
    this.cadence.reset()
    this.search(this.currentDistance + dir * stepSize, "manual", dir)
    return true
  }
  advance(metres: number, speed = 1) {
    if (this.locked) return
    const d = this.currentDistance
    if (this.current) {
      const part = position(this.ride.parts, d).part
      const target = this.cadence.advance(metres, speed, d, part.end)
      if (target !== undefined) this.search(target, "auto")
    } else {
      const next = Math.min(this.ride.total, d + metres)
      this.commit(next)
      if (
        next - this.lastProbe >= probeInterval &&
        performance.now() >= this.retryAt &&
        !this.controller
      ) {
        this.search(next, "aerial")
      }
    }
  }
  private commit(d: number) {
    this.currentDistance = d
    this.out.move(d)
  }
  private release() {
    this.locked = false
    this.automatic = false
    this.controller = undefined
    this.out.busy(false)
  }
  private fly() {
    this.current = undefined
    this.shown = undefined
    this.out.display(undefined)
    this.out.entrance(false)
    this.release()
  }
  private async search(target: number, kind: "initial" | "auto" | "manual" | "aerial", dir = 1) {
    const seq = ++this.request
    const manual = kind === "manual"
    const previous = this.current
    const origin = position(this.ride.parts, this.currentDistance)
    this.automatic = kind === "auto"
    this.locked = kind !== "aerial"
    if (this.locked) this.out.busy(true)
    this.controller = new AbortController()
    const signal = this.controller.signal
    try {
      for (let i = 0; i < maxSteps; i++) {
        const d = clamp(target + dir * i * stepSize, 0, this.ride.total)
        const point = position(this.ride.parts, d)
        const connected = origin.part === point.part
        if (manual && (!connected || d === this.currentDistance)) break
        this.lastProbe = d
        const hit = await this.out.lookup(point, connected ? previous : undefined)
        if (seq !== this.request) return
        this.out.warn("")
        this.out.cover(d, hit ? "street" : "air")
        if (!hit) {
          if (manual) break
          if (previous && this.entrances && connected && Math.max(point.turn, origin.turn) > 32) {
            this.out.entrance(true)
            this.out.note("Possible trail entrance")
            this.out.busy(false)
            this.timer = setTimeout(() => {
              this.commit(d)
              this.fly()
            }, 1800)
            return
          }
          if (kind === "auto") this.commit(d)
          this.fly()
          return
        }
        if (manual && hit.id === previous?.id) {
          if (d === 0 || d === this.ride.total) break
          continue
        }
        // A slow coverage probe must never rewind a running flyover.
        if (
          kind === "aerial" &&
          (this.currentDistance - d > probeInterval ||
            position(this.ride.parts, this.currentDistance).part !== point.part)
        ) {
          this.release()
          return
        }
        if (hit.id !== previous?.id) {
          this.locked = true
          this.out.busy(true)
          const frame = await new Promise<Frame>((resolve, reject) => {
            const frame: Frame = {
              id: hit.id,
              done: (ok) => (ok ? resolve(frame) : reject(Error("Panorama unavailable"))),
            }
            signal.addEventListener("abort", () => reject(Error("Cancelled")), { once: true })
            this.out.display(frame)
          })
          if (seq !== this.request) return
          this.shown = frame
        }
        this.current = hit
        if (kind === "auto" || manual) this.commit(d)
        this.release()
        return
      }
      this.out.note("No distinct on-route panorama nearby")
      this.release()
    } catch (e) {
      if (seq !== this.request) return
      this.out.warn(e instanceof Error ? e.message : "Street View lookup failed")
      this.retryAt = performance.now() + 2500
      if (manual) {
        this.out.display(this.shown)
        this.release()
      } else this.fly()
    }
  }
}
