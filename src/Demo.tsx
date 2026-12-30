import { useEffect, useRef, useState } from "react"
import { clamp, type Fix } from "./route"

// A procedural illustration, never a representation of a real location.
export function Demo({
  fix,
  street,
  alt,
  pause,
  reset,
}: {
  fix: Fix
  street: boolean
  alt: number
  pause: () => void
  reset: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [size, resize] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(() => resize((v) => v + 1))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const [yaw, look] = useState(0)
  const drag = useRef(0)
  useEffect(() => look(0), [reset])
  useEffect(() => {
    const canvas = ref.current!,
      g = canvas.getContext("2d")!
    function paint() {
      const w = Math.round(canvas.clientWidth * 1.25),
        h = Math.round(canvas.clientHeight * 1.25)
      if (w !== canvas.width || h !== canvas.height) {
        canvas.width = w
        canvas.height = h
      }
      const horizon = h * (street ? 0.46 : 0.24)
      const z = fix.d,
        angle = (fix.angle * Math.PI) / 180 + yaw
      const rand = (i: number) => Math.sin(i * 329.85) * 0.5 + 0.5
      const shape = (pts: number[][], color: string) => {
        g.fillStyle = color
        g.beginPath()
        for (const [a, b] of pts) g.lineTo(a, b)
        g.closePath()
        g.fill()
      }
      const sky = g.createLinearGradient(0, 0, 0, horizon)
      sky.addColorStop(0, "#4d829b")
      sky.addColorStop(1, "#f8e9c4")
      g.fillStyle = sky
      g.fillRect(0, 0, w, horizon + 1)
      for (let i = 0; i < 4; i++) {
        const ridge = [[0, horizon + 1]]
        for (let x = 0; x <= w + 8; x += 8) {
          const t = (x / w - 0.5) * 1.6 + angle + i * 78
          const f =
            Math.abs(Math.sin(t * 4)) * 0.38 +
            Math.sin(t * 12) * 0.12 +
            Math.sin(t * 57) * 0.045 +
            Math.sin(t * 102) * 0.024
          ridge.push([x, horizon * (0.24 + 0.185 * i + f * 0.62)])
        }
        shape([...ridge, [w, horizon + 1]], ["#a5b6b4", "#738e94", "#46686d", "#254749"][i])
      }
      const cam = street ? 1.8 : alt,
        focal = h * 0.92
      const lateral = Math.sin(yaw) * focal
      function proj(dist: number, x: number) {
        const curve = dist * (0.18 * Math.sin((z + dist) / 85) - 0.18 * Math.sin(z / 85))
        return [w / 2 + lateral + ((x + curve) * focal) / dist, horizon + (cam * focal) / dist]
      }
      const front = (cam * focal) / (h - horizon),
        far = cam * 55
      g.fillStyle = "#6b8053"
      g.fillRect(0, horizon, w, h - horizon)
      const step = street ? 2 : 8
      const width = street ? 3.1 : 2.6
      const stripe = (a: number, b: number, x: number, y: number, color: string) =>
        shape([proj(a, x), proj(a, y), proj(b, y), proj(b, x)], color)
      for (let i = Math.ceil((z + far) / step); i >= Math.floor((z + front * 0.82) / step); i--) {
        const a = Math.max(0.4, i * step - z),
          b = a + step
        const shade = rand(i)
        stripe(a, b, -10000, 10000, "hsl(80 28% " + (33 + shade * 4) + "%)")
        stripe(a, b, -width - 0.6, width + 0.6, "#b1ac84")
        stripe(a, b, -width, width, street ? "#505554" : "#bba574")
        if (street) {
          for (const side of [-1, 1]) stripe(a, b, 2.9 * side, 3 * side, "#e9ead9")
          if (i % 4 === 0) stripe(a, b, -0.06, 0.06, "#dddaca")
        } else stripe(a, b, -0.72, 0.72, "#c2ff38")
        for (const side of [-1, 1]) {
          const [x, y] = proj(a, side * (6 + rand(i * side) * 23))
          const s = ((5 + rand(i + side) * 9) * focal) / a
          if (x < -s || x > w + s) continue
          shape(
            [
              [x - s * 0.2, y],
              [x + s * 0.2, y],
              [x + s * 0.8, y - s * 0.09],
            ],
            "#30483d88",
          )
          g.fillStyle = "#4f4732"
          g.fillRect(x - 0.03 * s, y - s * 0.32, s * 0.06, s * 0.32)
          for (let k = 0; k < 3; k++) {
            const half = (0.21 - 0.034 * k) * s,
              base = y - (0.08 + 0.22 * k) * s
            shape(
              [
                [x - half, base],
                [x, base - 0.49 * s],
                [x + half, base],
              ],
              k === 0 ? "#193c34" : "#21483b",
            )
            shape(
              [
                [x, base],
                [x, base - 0.49 * s],
                [x + half, base],
              ],
              "#365c42",
            )
          }
        }
      }
    }
    paint()
  }, [fix.d, fix.angle, street, alt, yaw, size])
  return (
    <canvas
      ref={ref}
      className="demoCanvas"
      aria-label="Simulated landscape"
      onPointerDown={(e) => {
        pause()
        drag.current = e.clientX - yaw * 400
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          look(clamp((e.clientX - drag.current) / 400, -1.3, 1.3))
      }}
    />
  )
}
