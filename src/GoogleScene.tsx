import { useEffect, useRef, useState, useMemo } from "react"
import type { Frame } from "./playback"
import { allow } from "./provider"
import { delta, type Ride, type Fix } from "./route"

type Props = {
  fix: Fix
  ride: Ride
  frame?: Frame
  pending: boolean
  alt: number
  heading: number
  reset: number
  limit: number
  pause: () => void
  unavailable: (reason: string) => void
}
export function GoogleScene({
  fix,
  ride,
  frame,
  pending,
  alt,
  heading,
  reset,
  limit,
  pause,
  unavailable,
}: Props) {
  const street = useRef<HTMLDivElement>(null),
    sky = useRef<HTMLDivElement>(null),
    flat = useRef<HTMLDivElement>(null)
  const viewer = useRef<google.maps.StreetViewPanorama>(null)
  const globe = useRef<google.maps.maps3d.Map3DElement>(null)
  const map = useRef<google.maps.Map>(null)
  const [fallback, set] = useState(0)
  const isStreet = !!frame || (pending && !!viewer.current)
  const paths = useMemo(() => ride.parts.map((s) => s.pts.map(({ lat, lng }) => ({ lat, lng }))), [ride])
  const missingHeight = fix.ele == null
  const level = missingHeight && fallback === 0 ? 1 : fallback
  const next = () => set(Math.min(3, level + 1))
  useEffect(() => {
    if (!frame || !street.current) return
    let closed = false
    let settle: number | undefined
    let listeners: google.maps.MapsEventListener[] = []
    const timeout = window.setTimeout(() => finish(false), 8000)
    function cleanup() {
      closed = true
      clearTimeout(timeout)
      clearTimeout(settle)
      listeners.forEach((l) => l.remove())
    }
    function finish(ok: boolean) {
      if (closed) return
      cleanup()
      frame!.done(ok)
    }
    google.maps
      .importLibrary("streetView")
      .then(({ StreetViewPanorama }) => {
        if (closed || !street.current) return
        if (!viewer.current) {
          if (!allow("street", limit)) {
            finish(false)
            return
          }
          viewer.current = new StreetViewPanorama(street.current, {
            disableDefaultUI: true,
            clickToGo: false,
            linksControl: false,
            showRoadLabels: false,
            motionTracking: false,
            pov: { heading, pitch: 0 },
            visible: false,
          })
        }
        const v = viewer.current
        // status_changed confirms the lookup, not the final paint. Require the
        // requested ID and a stable, successful result before releasing the clock.
        let success = false
        function check() {
          if (closed) return
          if (!success || v.getPano() !== frame!.id) {
            clearTimeout(settle)
            settle = undefined
            return
          }
          settle ??= window.setTimeout(() => {
            settle = undefined
            if (v.getPano() === frame!.id && v.getStatus() === "OK") finish(true)
          }, 550)
        }
        listeners = [
          v.addListener("pano_changed", check),
          v.addListener("status_changed", () => {
            if (v.getPano() !== frame.id) return
            if (v.getStatus() !== "OK") {
              finish(false)
              return
            }
            success = true
            check()
          }),
        ]
        if (v.getPano() === frame.id && v.getStatus() === "OK") {
          success = true
          check()
        } else v.setPano(frame.id)
        v.setVisible(true)
      })
      .catch(() => finish(false))
    return cleanup
  }, [frame, limit])
  const awaitingFirst = pending && !frame
  useEffect(() => {
    if (isStreet || awaitingFirst || level === 3) return
    let stop = false

    async function create() {
      if (!level) {
        if (globe.current) return
        const { Map3DElement, Polyline3DElement } = await google.maps.importLibrary("maps3d")
        if (stop || !sky.current) return
        if (!allow("three", limit)) {
          set(3)
          return
        }
        const g = new Map3DElement({
          mode: "SATELLITE",
          center: { lat: fix.lat, lng: fix.lng, altitude: fix.ele ?? 0 },
          range: alt / Math.sin((35 * Math.PI) / 180),
          tilt: 55,
          heading,
        })
        g.addEventListener("gmp-error", () => set(1))
        for (const path of paths)
          g.append(
            new Polyline3DElement({
              path,
              altitudeMode: "CLAMP_TO_GROUND",
              strokeColor: "#bdff44",
              strokeWidth: 6,
              drawsOccludedSegments: true,
            }),
          )
        globe.current = g
        sky.current.replaceChildren(g)
      } else {
        const { Map, Polyline } = await google.maps.importLibrary("maps")
        if (stop || !flat.current) return
        if (!map.current) {
          if (!allow("maps", limit)) {
            set(3)
            return
          }
          map.current = new Map(flat.current, {
            zoom: 17,
            disableDefaultUI: true,
            center: { lat: fix.lat, lng: fix.lng },
            mapTypeId: "satellite",
          })
          for (const path of paths)
            new Polyline({ path, map: map.current, strokeColor: "#bdff44", strokeWeight: 5 })
        }
        const m = map.current
        m.setMapTypeId(level === 1 ? "satellite" : "roadmap")
        const timer = setTimeout(() => {
          if (!stop) next()
        }, 12000)
        google.maps.event.addListenerOnce(m, "tilesloaded", () => clearTimeout(timer))
      }
    }
    create().catch(() => {
      if (!stop) next()
    })
    return () => {
      stop = true
    }
  }, [isStreet, awaitingFirst, level, ride, limit])
  useEffect(() => {
    unavailable(
      isStreet
        ? ""
        : fallback === 3
          ? "Local outline · imagery unavailable"
          : fallback === 2
            ? "Standard map"
            : level === 1
              ? "Satellite"
              : "",
    )
  }, [fallback, level, isStreet, unavailable])
  const angle = useRef(heading),
    previous = useRef(fix)
  useEffect(() => {
    const close = previous.current.part === fix.part && Math.abs(previous.current.d - fix.d) < 40
    angle.current = close ? angle.current + 0.35 * delta(angle.current, heading) : heading
    previous.current = fix
    const pointing = ((angle.current % 360) + 360) % 360
    if (isStreet) {
      viewer.current?.setPov({ heading: pointing, pitch: 0 })
      return
    }
    if (!level && globe.current) {
      const g = globe.current
      g.center = { lat: fix.lat, lng: fix.lng, altitude: fix.ele ?? 0 }
      g.heading = pointing
      g.tilt = 55
      g.range = alt / Math.sin((35 * Math.PI) / 180)
    } else map.current?.setCenter({ lat: fix.lat, lng: fix.lng })
  }, [fix.d, fix.part, heading, alt, reset, isStreet, level])
  return (
    <div className="live" onPointerDown={pause} onWheel={pause} hidden={fallback === 3 && !isStreet}>
      <div ref={sky} style={{ visibility: !isStreet && !level ? "visible" : "hidden" }} />
      <div ref={flat} style={{ visibility: !isStreet && level > 0 ? "visible" : "hidden" }} />
      <div ref={street} style={{ visibility: isStreet ? "visible" : "hidden" }} />
    </div>
  )
}
