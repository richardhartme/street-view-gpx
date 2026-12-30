import { SaxesParser } from "saxes"
import { distance } from "@turf/distance"
import { bearing } from "@turf/bearing"

export type LL = { lat: number; lng: number }
export type Point = LL & { d: number; ele?: number }
export type Track = { name: string; segments: Point[][] }
export type FileRoute = {
  name: string
  tracks: Track[]
  waypoints: (LL & { name: string })[]
  sparse: boolean
}
export type Cue = {
  d: number
  label: string
  kind: "turn" | "hill" | "waypoint" | "coverage" | "bookmark"
}
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b))
export const delta = (x: number, y: number) => ((y - x + 540) % 360) - 180
const xy = ({ lat, lng }: LL) => [lng, lat]
export const metres = (a: LL, b: LL) => distance(xy(a), xy(b), { units: "meters" })
export const heading = (a: LL, b: LL) => (bearing(xy(a), xy(b)) + 360) % 360

export function parse(xml: string, fallback = "Ride"): FileRoute {
  const result: FileRoute = { name: "", tracks: [], waypoints: [], sparse: false }
  let track: Track | undefined, seg: Point[] | undefined, pt: (Point & { name?: string }) | undefined
  const stack: string[] = []
  let text = "",
    root = false
  const parser = new SaxesParser({ xmlns: true })
  parser.on("doctype", () => {
    throw Error("GPX files containing a DOCTYPE are unsupported.")
  })
  parser.on("opentag", (tag) => {
    const name = tag.local
    text = ""
    stack.push(name)
    if (stack.length === 1) {
      if (name !== "gpx") throw Error("Choose a GPX file with a gpx root element.")
      root = true
    }
    if (stack.includes("extensions")) return
    if (name === "trk" || name === "rte") {
      track = { name: "", segments: [] }
      if (name === "rte") seg = []
    } else if (name === "trkseg") seg = []
    else if (["wpt", "trkpt", "rtept"].includes(name)) {
      const attr = (k: string) => Number(tag.attributes[k]?.value.trim() || NaN)
      pt = { lat: attr("lat"), lng: attr("lon"), d: 0 }
      if (!(Math.abs(pt.lat) <= 90 && Math.abs(pt.lng) <= 180))
        throw Error("A point has missing or invalid coordinates.")
    }
  })
  parser.on("text", (t) => (text += t))
  parser.on("cdata", (t) => (text += t))
  parser.on("closetag", (tag) => {
    const ignore = stack.includes("extensions")
    stack.pop()
    if (ignore) return
    const name = tag.local,
      value = text.trim(),
      parent = stack.at(-1)
    if (name === "name" && value) {
      if (parent === "metadata" || parent === "gpx") result.name = value
      else if (pt) pt.name = value
      else if (track) track.name = value
    }
    if (name === "ele" && pt && value && Number.isFinite(+value)) pt.ele = +value
    if (name === "wpt" && pt) {
      result.waypoints.push({ ...pt, name: pt.name || "Waypoint" })
      pt = undefined
    }
    if ((name === "trkpt" || name === "rtept") && pt && seg) {
      const prev = seg.at(-1)
      const step = prev ? metres(prev, pt) : 0
      if (step > 500) result.sparse = true
      pt.d = (prev?.d || 0) + step
      if (!prev || step > 0.01) seg.push(pt)
      pt = undefined
    }
    if (name === "trkseg" || name === "rte") {
      if (seg && seg.length > 1) track?.segments.push(seg)
      seg = undefined
    }
    if (name === "trk" || name === "rte") {
      if (track?.segments.length) {
        track.name ||= "Track " + (result.tracks.length + 1)
        result.tracks.push(track)
      }
      track = undefined
    }
    text = ""
  })
  try {
    parser.write(xml).close()
  } catch (e) {
    if (e instanceof Error && !/^\d+:\d+/.test(e.message)) throw e
    throw Error("Malformed XML. Export the GPX file again and retry.")
  }
  if (!root || !result.tracks.length)
    throw Error("No playable path. Choose a track or route with at least two distinct points.")
  result.name ||= result.tracks[0].name === "Track 1" ? fallback : result.tracks[0].name
  return result
}

// Upper bound ensures an exact break belongs to the new segment.
function index<T>(items: T[], d: number, key: (item: T) => number) {
  let lo = 0,
    hi = items.length
  while (lo < hi) {
    const m = (lo + hi) >>> 1
    if (key(items[m]) <= d) lo = m + 1
    else hi = m
  }
  return Math.max(0, lo - 1)
}
export function interpolate(points: Point[], d: number): Point {
  const i = index(points, d, (p) => p.d),
    a = points[i],
    b = points[i + 1]
  if (!b || d <= a.d) return a
  const t = (d - a.d) / (b.d - a.d)
  return {
    d,
    lat: a.lat + (b.lat - a.lat) * t,
    lng: delta(0, a.lng + delta(a.lng, b.lng) * t),
    ele: a.ele == null || b.ele == null ? undefined : a.ele + (b.ele - a.ele) * t,
  }
}
export type Segment = { start: number; end: number; pts: Point[]; id: number }
export function position(parts: Segment[], d: number) {
  const part = parts[index(parts, d, (s) => s.start)]
  const get = (offset: number) => interpolate(part.pts, clamp(d + offset, part.start, part.end))
  const p = get(0),
    a = get(-35),
    b = get(35)
  const grade = a.ele == null || b.ele == null ? undefined : (100 * (b.ele - a.ele)) / (b.d - a.d)
  const angle = heading(get(-7), get(17))
  const turn = Math.abs(delta(heading(get(-24), get(0)), heading(get(0), get(24))))
  return { ...p, angle, grade, part, turn }
}
export type Fix = ReturnType<typeof position>
export function analyse(file: FileRoute, selection: number, reverse: boolean) {
  let offset = 0,
    ascent = 0,
    maxGrade = -Infinity,
    min = Infinity,
    max = -Infinity,
    known = false
  const segments = file.tracks
    .flatMap((t, i) => t.segments.map((pts) => ({ i, pts })))
    .map((s, id) => ({ ...s, id }))
    .filter((s) => selection === -1 || s.i === selection)
  if (reverse) segments.reverse()
  const parts = segments.map(({ pts, id }) => {
    const start = offset,
      length = pts.at(-1)!.d
    offset += length
    const points = (reverse ? [...pts].reverse() : pts).map((p) => ({
      ...p,
      d: start + (reverse ? length - p.d : p.d),
    }))
    return { start, end: offset, pts: points, id }
  })
  const cues: Cue[] = []
  for (const part of parts) {
    const { pts, start, end } = part
    let lastTurn = -Infinity,
      lastHill = -Infinity,
      lastSign = 0
    for (let i = 0; i < pts.length; i++) {
      const { ele, d } = pts[i],
        prev = pts[i - 1]?.ele
      if (ele != null) {
        min = Math.min(min, ele)
        max = Math.max(max, ele)
        if (prev != null) {
          known = true
          ascent += Math.max(0, ele - prev)
        }
      }
      const at = (x: number) => interpolate(pts, clamp(d + x, start, end))
      const a = at(-35),
        b = at(35)
      if (a.ele != null && b.ele != null) {
        const g = (100 * (b.ele - a.ele)) / (b.d - a.d)
        maxGrade = Math.max(maxGrade, g)
        const summit = lastSign > 0 && g < -1
        if (Math.abs(g) > 1) lastSign = Math.sign(g)
        if ((summit || Math.abs(g) >= 5) && d - lastHill > (summit ? 100 : 500)) {
          cues.push({
            d,
            kind: "hill",
            label: summit
              ? "Summit"
              : (Math.abs(g) >= 10 ? "Steep " : "") + (g > 0 ? "Climb" : "Descent"),
          })
          lastHill = d
        }
      }
      if (i && i < pts.length - 1 && d - lastTurn > 65) {
        const bend = Math.abs(delta(heading(at(-25), pts[i]), heading(pts[i], at(25))))
        if (bend > 48) {
          cues.push({ d, label: bend > 130 ? "Hairpin" : "Sharp turn", kind: "turn" })
          lastTurn = d
        }
      }
    }
  }
  for (const w of file.waypoints) {
    let best = Infinity,
      d = 0
    for (const s of parts)
      for (const p of s.pts) {
        const m = metres(w, p)
        if (m < best) {
          best = m
          d = p.d
        }
      }
    cues.push({ d, label: w.name, kind: "waypoint" })
  }
  return {
    parts,
    total: offset,
    cues,
    min,
    max,
    ascent: known ? ascent : undefined,
    maxGrade: Number.isFinite(maxGrade) ? maxGrade : undefined,
  }
}
export type Ride = ReturnType<typeof analyse>
export const anchor = (fix: Fix, reverse: boolean) => ({
  id: fix.part.id,
  offset: reverse ? fix.part.end - fix.d : fix.d - fix.part.start,
})
export function locate(parts: Segment[], key: { id: number; offset: number }, reverse: boolean) {
  const part = parts.find((p) => p.id === key.id)
  return part ? (reverse ? part.end - key.offset : part.start + key.offset) : undefined
}
