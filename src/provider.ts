import { StreetClock, type Match, type Frame } from "./playback"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { apiKey, type Prefs, type Mode } from "./data"
import {
  clamp,
  delta,
  heading,
  metres,
  position,
  type Fix,
  type Ride,
  type FileRoute,
  type LL,
} from "./route"

let mapsPromise: Promise<typeof google.maps> | undefined
export const usage = { lookups: 0, elevation: 0, street: 0, maps: 0, three: 0 }
export const spent = () => Object.values(usage).reduce((a, b) => a + b, 0)
export function allow(key: keyof typeof usage, limit: number) {
  if (spent() >= limit) return false
  usage[key]++
  return true
}
export function loadGoogle() {
  if (!mapsPromise)
    mapsPromise = new Promise<typeof google.maps>((resolve, reject) => {
      const script = document.createElement("script")
      const fail = () => {
        mapsPromise = undefined
        script.remove()
        reject(Error("Google Maps unavailable"))
      }
      const timer = setTimeout(fail, 15000)
      Object.assign(window, {
        streetGpxReady: () => {
          clearTimeout(timer)
          resolve(google.maps)
        },
        gm_authFailure: () => {
          window.dispatchEvent(new Event("maps-denied"))
          fail()
        },
      })
      script.onerror = () => {
        clearTimeout(timer)
        fail()
      }
      script.src =
        "https://maps.googleapis.com/maps/api/js?loading=async&v=weekly&callback=streetGpxReady&key=" +
        encodeURIComponent(apiKey || "")
      document.head.append(script)
    })
  return mapsPromise
}
export function useGoogle(active: boolean) {
  const [status, set] = useState<"ready" | "offline" | "denied" | "pending">("pending")
  useEffect(() => {
    if (!active) return
    let disposed = false
    function init() {
      set("pending")
      loadGoogle().then(
        () => {
          if (!disposed) set("ready")
        },
        () => {
          if (!disposed) set("offline")
        },
      )
    }
    function offline() {
      set("offline")
    }
    function denied() {
      set("denied")
    }
    if (navigator.onLine) init()
    else offline()
    window.addEventListener("online", init)
    window.addEventListener("offline", offline)
    window.addEventListener("maps-denied", denied)
    return () => {
      disposed = true
      window.removeEventListener("online", init)
      window.removeEventListener("offline", offline)
      window.removeEventListener("maps-denied", denied)
    }
  }, [active])
  return active ? status : "off"
}
export function useHeights(file: FileRoute, ready: boolean, limit: number) {
  const [filled, set] = useState<FileRoute>()
  const [warning, warn] = useState("")
  useEffect(() => {
    if (!ready) return
    const missing = file.tracks.flatMap((t) => t.segments.flat()).filter((p) => p.ele == null)
    if (!missing.length) return
    let stale = false
    async function run() {
      const elevations = new Map<LL, number>()
      const { ElevationService } = await google.maps.importLibrary("elevation")
      const service = new ElevationService()
      for (let i = 0; i < missing.length; i += 256) {
        if (stale) return
        if (!allow("elevation", limit)) {
          warn("Elevation incomplete · request limit")
          break
        }
        const group = missing.slice(i, i + 256)
        const { results } = await service.getElevationForLocations({
          locations: group.map(({ lat, lng }) => ({ lat, lng })),
        })
        results.forEach((r, j) => elevations.set(group[j], r.elevation))
      }
      if (!stale)
        set({
          ...file,
          tracks: file.tracks.map((t) => ({
            ...t,
            segments: t.segments.map((s) =>
              s.map((pt) => ({ ...pt, ele: pt.ele ?? elevations.get(pt) })),
            ),
          })),
        })
    }
    run().catch(() => {
      if (!stale) warn("Some elevations unavailable")
    })
    return () => {
      stale = true
    }
  }, [file, ready, limit])
  return { terrain: filled || file, warning }
}

export function aligned(fix: Fix, place: LL, links: number[], previous?: Match) {
  if (metres(fix, place) > 11) return false
  if (
    links.length &&
    !links.some((v) => Math.abs(delta(v, fix.angle)) < 40 || Math.abs(delta(v, fix.angle)) > 140)
  )
    return false
  if (
    previous &&
    Math.abs(previous.d - fix.d) < 30 &&
    metres(previous.place, place) > Math.abs(previous.d - fix.d) + 14
  )
    return false
  return links.length > 0 || metres(fix, place) <= 5
}

export function demoCoverage(scenario: string, n: number, reverse: boolean) {
  const list = Array.from({ length: n }, (_, i) => {
    const x = i / n
    if (scenario === "No coverage") return "air"
    if (scenario === "Service failure") return ""
    if (scenario === "Full coverage") return "street"
    return (x > 0.03 && x < 0.12) || (x > 0.28 && x < 0.48) || (x > 0.68 && x < 0.79) ? "air" : "street"
  })
  return reverse ? list.reverse() : list
}
async function findPanorama(service: google.maps.StreetViewService, point: Fix, previous?: Match) {
  const data = await new Promise<google.maps.StreetViewPanoramaData | null>((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error("Street View lookup timed out")), 5000)
    service
      .getPanorama(
        {
          location: { lat: point.lat, lng: point.lng },
          radius: 14,
          preference: "nearest",
          sources: ["google", "outdoor"],
        },
        (data, status) => {
          clearTimeout(timeout)
          if (status === "OK" && data?.location?.pano) resolve(data)
          else if (status === "ZERO_RESULTS") resolve(null)
          else reject(Error("Street View lookup failed"))
        },
      )
      ?.catch(() => {
        clearTimeout(timeout)
        reject(Error("Street View lookup failed"))
      })
  })
  const location = data?.location,
    place = location?.latLng?.toJSON()
  const links = (data?.links || []).flatMap((l) => (l?.heading == null ? [] : [l.heading]))
  return location && place && aligned(point, place, links, previous)
    ? { place, id: location.pano, d: point.d }
    : undefined
}

export function useCoverage(
  ride: Ride,
  fix: Fix,
  mode: Mode,
  demo: boolean,
  ready: boolean,
  p: Prefs,
  scrubbing: boolean,
  reverse: boolean,
  overview: boolean,
  navigation: number,
  move: (d: number) => void,
  note: (s: string) => void,
) {
  const n = clamp(Math.ceil(ride.total / 24), 1, 1800)
  const simulated = useMemo(() => demoCoverage(p.scenario, n, reverse), [p.scenario, n, reverse])
  const [known, update] = useState<string[]>(() => Array(n).fill(""))
  const [frame, display] = useState<Frame>()
  const [liveEntrance, enter] = useState(false)
  const [error, warn] = useState("")
  const [pending, busy] = useState(false)
  const [buffering, indicate] = useState(false)
  const service = useRef<google.maps.StreetViewService>(null)
  const clock = useRef<StreetClock>(null)
  const at = (d: number) => clamp(Math.floor((d / ride.total) * n), 0, n - 1)
  useEffect(() => update(Array(n).fill("")), [ride, n])
  useEffect(() => {
    if (!pending || overview) {
      indicate(false)
      return
    }
    const id = setTimeout(() => indicate(true), 850)
    return () => clearTimeout(id)
  }, [pending, overview])
  const active = ready && !scrubbing && mode !== "Flyover"
  useLayoutEffect(() => {
    display(undefined)
    warn("")
    if (!active) return
    const session = new StreetClock(ride, fix.d, p.entrances && mode === "Auto", {
      busy,
      display,
      move,
      warn,
      note,
      entrance: enter,
      cover: (d, value) =>
        update((old) => {
          const i = at(d)
          if (old[i] === value) return old
          const next = [...old]
          next[i] = value
          return next
        }),
      async lookup(point, previous) {
        if (!allow("lookups", p.limit)) throw Error("Request limit reached")
        const { StreetViewService } = await google.maps.importLibrary("streetView")
        if (clock.current !== session) throw Error("Cancelled")
        service.current ??= new StreetViewService()
        return findPanorama(service.current, point, previous)
      },
    })
    clock.current = session
    session.start()
    return () => {
      session.cancel()
      clock.current = null
    }
    // Playback commits change fix.d, only explicit navigation restarts the session.
  }, [active, navigation, mode, ride, p.limit, p.entrances])
  const coverage = demo ? simulated : known,
    index = at(fix.d)
  const street =
    mode !== "Flyover" && !scrubbing && (demo ? simulated[index] === "street" : active && !!frame)
  const next = coverage.findIndex((v, i) => i > index && v !== "air")
  return {
    clock,
    frame,
    pending,
    buffering: pending && buffering,
    coverage,
    index,
    liveEntrance,
    street,
    skip:
      mode === "Street View only" &&
      coverage[index] === "air" &&
      !error &&
      !pending &&
      !street &&
      (ready || demo)
        ? next < 0
          ? ride.total
          : Math.min(ride.total, (ride.total * next) / n + 0.001)
        : undefined,
    error:
      demo && p.scenario === "Service failure"
        ? "Simulated service failure"
        : mode === "Flyover"
          ? ""
          : error,
  }
}
export function lookAhead(ride: Ride, fix: Fix) {
  const ahead = position(ride.parts, Math.min(fix.part.end - 0.001, fix.d + 38))
  return ahead.part === fix.part && ahead.d > fix.d + 2 ? heading(fix, ahead) : fix.angle
}
