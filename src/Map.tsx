import { memo, useMemo, useRef, useState } from "react"
import { Bookmark, MapPin, Navigation } from "lucide-react"
import { clamp, interpolate, position, type Ride, type Fix, type Cue } from "./route"
import { height, km, percent, type Prefs } from "./data"

export function bounds(paths: number[][][], w: number, h: number, pad: number) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const path of paths)
    for (const [x, y] of path) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  const scale = Math.min((w - pad * 2) / (right - left || 1e-8), (h - pad * 2) / (bottom - top || 1e-8))
  return ([x, y]: number[]) => [
    w / 2 + (x - (left + right) / 2) * scale,
    h / 2 + (y - (top + bottom) / 2) * scale,
  ]
}
export function Contours({ seed = 1 }: { seed?: number }) {
  return useMemo(
    () => (
      <svg aria-hidden className="contour" viewBox="0 0 440 300" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: 53 }, (_, i) => (
          <path
            key={i}
            d={Array.from({ length: 100 }, (_, k) => {
              const x = k * 5,
                y = i * 9 - 90
              const r =
                Math.sin(x / 51 + seed + y / 60) * 31 +
                Math.sin(x / 19 + y / 48) * 9 +
                Math.cos(y / 32 + x / 21) * 6 +
                Math.sin(x / 7 + y / 30) * 2
              return (k ? "L" : "M") + x + " " + (y + r).toFixed(1)
            }).join("")}
          />
        ))}
      </svg>
    ),
    [seed],
  )
}
export function Outline({ paths, large = false }: { paths: number[][][]; large?: boolean }) {
  const [width, height, pad] = large ? [660, 370, 42] : [140, 110, 12]
  const project = bounds(paths, width, height, pad)
  const [x, y] = project(paths[0][0])
  return (
    <svg aria-hidden="true" className={large ? "trace" : "thumb"} viewBox={`0 0 ${width} ${height}`}>
      {paths.map((path, i) => {
        const points = path.map((pt) => project(pt).join(",")).join(" ")
        return (
          <g key={i}>
            {large && <polyline points={points} strokeWidth={9} />}
            <polyline
              points={points}
              stroke={large ? "var(--accent)" : "currentColor"}
              strokeWidth={large ? 5 : 4}
            />
          </g>
        )
      })}
      <circle
        cx={x}
        cy={y}
        r={large ? 12 : 5}
        fill={large ? "var(--accent)" : "white"}
        strokeWidth={3}
      />
      {large && <circle cx={x} cy={y} r={4} fill="currentColor" />}
    </svg>
  )
}

export type Shared = {
  ride: Ride
  fix: Fix
  p: Prefs
  cues: Cue[]
  seek: (d: number) => void
  coverage: string[]
}
export function RouteMap({
  ride,
  fix,
  p,
  seek,
  cues,
  coverage,
  small = false,
}: { small?: boolean } & Shared) {
  const [choices, setChoices] = useState<number[]>([])
  const width = 700,
    h = 500
  const { paths, project } = useMemo(() => {
    const cos = Math.cos((ride.parts[0].pts[0].lat * Math.PI) / 180)
    const coords = ride.parts.map((s) => s.pts.map((pt) => [pt.lng * cos, -pt.lat]))
    const transform = bounds(coords, width, h, small ? 60 : 54)
    const project = (pt: { lat: number; lng: number }) => transform([pt.lng * cos, -pt.lat])
    const paths = ride.parts.map((s) => s.pts.map((pt) => [...project(pt), pt.d]))
    return { paths, project }
  }, [ride, small])
  const lines = useMemo(
    () => paths.map((path) => path.map(([x, y]) => x.toFixed(2) + "," + y.toFixed(2)).join(" ")),
    [paths],
  )
  const [x, y] = project(fix)
  const hits = (x: number, y: number) => {
    const found: { dist: number; d: number }[] = []
    for (const path of paths)
      for (let i = 1; i < path.length; i++) {
        const [a, b, d] = path[i - 1],
          [u, v, end] = path[i],
          dx = u - a,
          dy = v - b
        const f = clamp(((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1), 0, 1)
        const dist = Math.hypot(x - a - f * dx, y - b - f * dy)
        if (dist < 24) found.push({ dist, d: d + (end - d) * f })
      }
    found.sort((a, b) => a.dist - b.dist)
    if (!found.length) return
    const ds: number[] = []
    for (const pt of found)
      if (
        pt.dist < found[0].dist + 4 &&
        ds.every((d) => Math.abs(d - pt.d) > Math.max(50, ride.total * 0.008))
      )
        ds.push(pt.d)
    if (ds.length === 1) seek(ds[0])
    else setChoices(ds)
  }
  const dots = useMemo(
    () =>
      cues
        .filter((c) => c.kind === "bookmark" || c.kind === "waypoint" || (!small && cues.length <= 100))
        .map((c) => ({ c, xy: project(position(ride.parts, c.d)) })),
    [cues, ride, small, project],
  )
  const overlay = useMemo(
    () =>
      coverage.map((kind, i) => {
        if (!kind) return null
        const a = position(ride.parts, (i * ride.total) / coverage.length),
          b = position(ride.parts, ((i + 1) * ride.total) / coverage.length)
        if (a.part !== b.part) return null
        const [x1, y1] = project(a),
          [x2, y2] = project(b)
        return (
          <line
            key={i}
            {...{ x1, y1, x2, y2 }}
            stroke={kind === "street" ? "var(--street)" : "var(--air)"}
            strokeWidth="4"
          />
        )
      }),
    [coverage, ride, project],
  )
  return (
    <div className="routeMap">
      <Contours />
      <svg
        className="drawing"
        viewBox="0 0 700 500"
        aria-label="Route overview"
        onClick={(e) => {
          const matrix = e.currentTarget.getScreenCTM()
          if (!matrix) return
          const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
          hits(point.x, point.y)
        }}
      >
        {lines.map((line, i) => {
          const s = ride.parts[i],
            progress = clamp((fix.d - s.start) / (s.end - s.start), 0, 1)
          return (
            <g key={i} fill="none" strokeLinejoin="round" strokeLinecap="round">
              <polyline points={line} stroke="white" strokeWidth={small ? 18 : 10} />
              <polyline points={line} stroke="var(--unknown)" strokeWidth={small ? 11 : 5} />
              <polyline
                points={line}
                stroke="var(--ink)"
                strokeWidth={small ? 8 : 4}
                pathLength={1}
                strokeDasharray={progress + " 1"}
              />
              {paths.length > 1 && (
                <circle
                  cx={paths[i][0][0]}
                  cy={paths[i][0][1]}
                  r="8"
                  fill="#15191a"
                  stroke="var(--unknown)"
                  strokeWidth="3"
                />
              )}
            </g>
          )
        })}
        <g opacity=".85">{overlay}</g>
        {dots.map(({ c, xy: [a, b] }, i) => (
          <g
            key={i}
            onClick={(e) => {
              e.stopPropagation()
              seek(c.d)
            }}
          >
            <title>{c.label}</title>
            {c.kind === "bookmark" || c.kind === "waypoint" ? (
              <MapPin x={a - 14} y={b - 28} size={28} fill="#121514" color="white" />
            ) : (
              <circle cx={a} cy={b} r="3" fill="white" stroke="var(--slate)" strokeWidth={1.5} />
            )}
          </g>
        ))}
        <g
          transform={
            "translate(" +
            x +
            " " +
            y +
            ") rotate(" +
            (fix.angle - 45) +
            ") scale(" +
            (small ? 2.5 : 1) +
            ")"
          }
        >
          <circle r="20" fill="var(--accent)" stroke="#132119" strokeWidth="3" />
          <Navigation x="-11" y="-11" size={22} fill="black" color="black" />
        </g>
      </svg>
      {choices.length > 0 && (
        <div className="passes glass">
          <strong>Choose a pass</strong>
          {choices.map((d) => (
            <button
              key={d}
              onClick={() => {
                seek(d)
                setChoices([])
              }}
            >
              {km(d, p, 2)} · {Math.round(position(ride.parts, d).angle)}°
            </button>
          ))}
          <button onClick={() => setChoices([])}>Cancel</button>
        </div>
      )}
    </div>
  )
}
const Strip = memo(function Strip({ coverage }: { coverage: string[] }) {
  return (
    <div className="strip">
      {coverage.map((v, i) => (
        <i key={i} className={v} />
      ))}
    </div>
  )
})
export function Profile({
  ride,
  fix,
  p,
  seek,
  cues,
  coverage,
  scrub,
}: Shared & { scrub: (v: boolean) => void }) {
  const [hover, setHover] = useState<number>()
  const ref = useRef(false)
  const traces = useMemo(
    () =>
      ride.parts.map(({ pts, start, end }) => {
        const graph: string[] = []
        let line = ""
        for (let i = 0; i <= 1000; i++) {
          const pt = interpolate(pts, start + ((end - start) * i) / 1000)
          if (pt.ele == null) {
            if (line) graph.push(line)
            line = ""
            continue
          }
          line +=
            (line ? " L" : "M") +
            ((pt.d / ride.total) * 1000).toFixed(1) +
            " " +
            (48 - (43 * (pt.ele - ride.min)) / (ride.max - ride.min || 1)).toFixed(1)
        }
        if (line) graph.push(line)
        return graph.filter((l) => l.includes("L"))
      }),
    [ride],
  )
  const ratio = (fix.d / ride.total) * 100
  const point = hover === undefined ? null : position(ride.parts, hover)
  const update = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect(),
      d = clamp((e.clientX - rect.left) / rect.width, 0, 1) * ride.total
    setHover(d)
    if (ref.current) seek(d)
  }
  function release() {
    ref.current = false
    scrub(false)
    setHover(undefined)
  }
  return (
    <div className="timeline">
      <div
        className="graph"
        role="slider"
        tabIndex={0}
        aria-label="Route distance"
        aria-valuemin={0}
        aria-valuemax={ride.total}
        aria-valuenow={fix.d}
        aria-valuetext={km(fix.d, p, 2)}
        onPointerDown={(e) => {
          ref.current = true
          scrub(true)
          e.currentTarget.setPointerCapture(e.pointerId)
          update(e)
        }}
        onPointerMove={update}
        onPointerLeave={() => {
          if (!ref.current) setHover(undefined)
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(e) => {
          if (e.key === "Home") seek(0)
          if (e.key === "End") seek(ride.total)
        }}
      >
        <svg viewBox="0 0 1000 52" preserveAspectRatio="none">
          <defs>
            <linearGradient id="elev" x2="0" y2="1">
              <stop stopColor="var(--accent)" stopOpacity=".45" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity=".03" />
            </linearGradient>
          </defs>
          {traces.flat().map((l, i) => (
            <g key={i}>
              <path
                d={
                  l +
                  " L" +
                  l.slice(l.lastIndexOf("L") + 1).split(" ")[0] +
                  " 52 L" +
                  l.slice(1).split(" ")[0] +
                  " 52Z"
                }
                fill="url(#elev)"
              />
              <path
                d={l}
                fill="none"
                stroke="var(--slate)"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
          {ride.parts.slice(1).map((s) => (
            <line
              key={s.id}
              x1={(s.start / ride.total) * 1000}
              x2={(s.start / ride.total) * 1000}
              y2="52"
              stroke="var(--ink)"
              strokeDasharray="3 3"
            />
          ))}
        </svg>
        {!Number.isFinite(ride.min) && <small>Elevation unavailable</small>}
        <Strip coverage={coverage} />
        <div className="progress" style={{ width: ratio + "%" }} />
        <div className="needle" style={{ left: ratio + "%" }} />
        {point && (
          <output style={{ left: clamp((point.d / ride.total) * 100, 15, 85) + "%" }}>
            {km(point.d, p, 2)} · {height(point.ele, p)} · {percent(point.grade)}
          </output>
        )}
      </div>
      {cues
        .filter((c) => c.kind === "bookmark" || c.kind === "waypoint" || cues.length < 100)
        .map((c, i) => (
          <button
            key={i}
            className={"pin " + c.kind}
            title={c.label}
            aria-label={c.label}
            style={{ left: (c.d / ride.total) * 100 + "%" }}
            onClick={() => seek(c.d)}
          >
            {c.kind === "bookmark" ? <Bookmark size={15} fill="currentColor" /> : ""}
          </button>
        ))}
    </div>
  )
}
