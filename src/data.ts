import { openDB } from "idb"
import { analyse, parse, type FileRoute, type Ride } from "./route"
export const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
export const defaults = {
  miles: false,
  feet: false,
  smart: true,
  entrances: true,
  telemetry: true,
  height: 60,
  limit: 1000,
  live: !!apiKey,
  scenario: "Mixed",
  speed: 1,
  speedVersion: 2,
}
export type Prefs = typeof defaults
export const km = (d: number, p: Prefs, places = 1) =>
  (d / (p.miles ? 1609.344 : 1000)).toFixed(places) + (p.miles ? " mi" : " km")
export const height = (x: number | undefined, p: Prefs) =>
  x == null
    ? "—"
    : Math.round(x * (p.feet ? 3.28084 : 1)).toLocaleString("en-GB") + (p.feet ? " ft" : " m")
export const percent = (x?: number) => (x == null ? "—" : x.toFixed(1) + "%")
export const modes = ["Auto", "Flyover", "Street View only"] as const
export type Mode = (typeof modes)[number]

export type Mark = { id: number; offset: number; note: string }
export type RecordData = {
  key: string
  name: string
  xml: string
  preview: number[][][]
  total: number
  ascent?: number
  date: number
  sample: boolean
  marks: Mark[]
  reverse: boolean
  track: number
  d: number
  mode: Mode
}
export type OpenRide = { file: FileRoute; record: RecordData }
export const db = openDB("street-view-gpx", 1, {
  upgrade(db) {
    db.createObjectStore("routes", { keyPath: "key" })
    db.createObjectStore("settings")
  },
})
export function thumbnail(ride: Ride) {
  return ride.parts.map(({ pts }) =>
    pts
      .filter((_, i) => i % Math.ceil(pts.length / 220) === 0 || i === pts.length - 1)
      .map((p) => [p.lng * Math.cos((ride.parts[0].pts[0].lat * Math.PI) / 180), -p.lat]),
  )
}
export function makeRecord(file: FileRoute, xml: string, key: string, sample = false): RecordData {
  const ride = analyse(file, -1, false)
  return {
    key,
    xml,
    name: file.name,
    sample,
    preview: thumbnail(ride),
    total: ride.total,
    ascent: ride.ascent,
    date: Date.now(),
    marks: [],
    reverse: false,
    track: -1,
    d: 0,
    mode: "Auto",
  }
}
// Synthetic loops. These intentionally never request real-world imagery.
function example(name: string, seed: number, radius: number, path: number[][]) {
  const points: string[] = []
  const sin = Math.sin
  for (let j = 0; j < path.length; j++) {
    const [a, b] = path[j],
      [c, d] = path[(j + 1) % path.length]
    const count = Math.ceil(Math.hypot(c - a, d - b) * radius * 65)
    for (let i = 0; i < count; i++) {
      const t = i / count,
        u = (j + t) / path.length,
        w = Math.PI * 2 * u
      const noise = sin(t * Math.PI) * (0.035 * sin(w * 26) + 0.016 * sin(w * 57) + 0.009 * sin(w * 103))
      const lat = 53.34 + ((b + (d - b) * t + noise) * radius) / 111
      const lng = -1.76 + ((a + (c - a) * t + 0.65 * noise) * radius) / 66
      const ele =
        250 + seed * 80 + seed * (60 * sin(w * 2) + 35 * sin(w * 3) + 13 * sin(w * 9)) + 6 * sin(w * 23)
      points.push('<trkpt lat="' + lat + '" lon="' + lng + '"><ele>' + ele.toFixed(2) + "</ele></trkpt>")
    }
  }
  const xml =
    '<gpx version="1.1" creator="StreetViewGPX" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>' +
    name +
    "</name><trkseg>" +
    points.join("") +
    "</trkseg></trk></gpx>"
  const file = parse(xml)
  return { file, record: makeRecord(file, xml, "sample" + seed, true) }
}
export const samples = [
  example("Peak District Loop", 2, 5.6, [
    [-1, 0],
    [-0.72, 0.62],
    [-0.5, 0.53],
    [-0.21, 0.91],
    [0.35, 0.62],
    [0.56, 0.71],
    [1.12, 0.32],
    [0.74, -0.12],
    [0.62, -0.64],
    [0.33, -0.42],
    [0.14, -0.65],
    [-0.38, -0.74],
    [-0.6, -0.24],
  ]),
  example("Alpine Switchbacks", 3, 3.3, [
    [-1, -0.6],
    [-0.5, -0.12],
    [-0.87, -0.02],
    [-0.54, 0.2],
    [-0.69, 0.4],
    [0.15, 0.85],
    [0.06, 0.54],
    [0.72, 0.58],
    [1, 0.26],
    [0.64, 0.13],
    [0.89, -0.06],
    [0.14, -0.08],
    [0.48, -0.38],
    [0.09, -0.73],
    [-0.34, -0.5],
  ]),
  example("Forest Gravel", 1, 4, [
    [-1, 0.25],
    [-0.55, 0.8],
    [-0.05, 0.43],
    [0.4, 0.65],
    [0.47, 0.31],
    [0.88, 0.28],
    [1, -0.28],
    [0.48, -0.3],
    [0.28, -0.72],
    [-0.08, -0.5],
    [-0.35, -0.69],
    [-0.86, -0.49],
    [-0.76, -0.03],
  ]),
]
