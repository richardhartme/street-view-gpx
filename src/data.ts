import { openDB } from "idb"
import { analyse, type FileRoute, type Ride } from "./route"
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
  sample?: boolean // Only present in records from older versions.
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
export function makeRecord(file: FileRoute, xml: string, key: string): RecordData {
  const ride = analyse(file, -1, false)
  return {
    key,
    xml,
    name: file.name,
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
