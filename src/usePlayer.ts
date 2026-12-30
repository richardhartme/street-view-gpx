import { useEffect, useMemo, useRef, useState } from "react"
import { analyse, clamp, locate, position } from "./route"
import { apiKey, km, modes, type Mode, type OpenRide, type RecordData } from "./data"
import { PanoramaCadence, speeds, targetPace } from "./playback"
import { useCoverage, useGoogle, useHeights } from "./provider"
import type { Config } from "./Controls"

export type PlayerProps = OpenRide & Config & { back: () => void; save: (r: RecordData) => void }
export type PlayerState = ReturnType<typeof usePlayer>
export function usePlayer({ file, record, p, change, back, save }: PlayerProps) {
  const { sample } = record
  const [reverse, flip] = useState(record.reverse),
    [track, choose] = useState(record.track)
  const [d, move] = useState(record.d),
    [mode, setMode] = useState<Mode>(record.mode)
  const [marks, mark] = useState(record.marks)
  const [playing, play] = useState(false),
    [overview, overviewOn] = useState(true)
  const [map, mapOn] = useState(true),
    [expanded, expand] = useState(false)
  const [reset, center] = useState(0),
    [scrubbing, scrub] = useState(false)
  const [panel, show] = useState<"settings" | "marks" | "points">()
  const [idle, hide] = useState(false),
    [reason, unavailable] = useState("")
  const [notice, message] = useState("")
  const status = useGoogle(!!apiKey && p.live && !sample)
  const ready = status === "ready"
  const { terrain, warning } = useHeights(file, ready, p.limit)
  const ride = useMemo(() => analyse(terrain, track, reverse), [terrain, track, reverse])
  const { total, parts } = ride
  const fix = position(parts, clamp(d, 0, total))
  const [navigation, navigate] = useState(0)
  const { coverage, street, frame, pending, buffering, clock, error, skip, index, liveEntrance } =
    useCoverage(
      ride,
      fix,
      mode,
      sample,
      ready,
      p,
      scrubbing,
      reverse,
      overview,
      navigation,
      move,
      message,
    )
  const cues = useMemo(() => {
    const result = [...ride.cues]
    marks.forEach((m) => {
      const d = locate(parts, m, reverse)
      if (d != null) result.push({ d, label: m.note || "Bookmark", kind: "bookmark" })
    })
    coverage.forEach((v, i) => {
      if (i && v && coverage[i - 1] && v !== coverage[i - 1])
        result.push({
          d: (i * total) / coverage.length,
          kind: "coverage",
          label: v === "air" ? "Flyover starts" : "Street View starts",
        })
    })
    return result.sort((a, b) => a.d - b.d)
  }, [ride, marks, coverage, reverse])
  const lastSave = useRef(record)
  lastSave.current = { ...record, reverse, track, d, mode, marks }
  useEffect(() => {
    if (!playing) return
    const store = () => save(lastSave.current)
    const timer = setInterval(store, 5000)
    window.addEventListener("pagehide", store)
    return () => {
      clearInterval(timer)
      window.removeEventListener("pagehide", store)
    }
  }, [playing])
  useEffect(() => {
    if (!playing) save(lastSave.current)
  }, [playing, track, reverse, mode, marks])
  useEffect(() => {
    if (playing || scrubbing) return
    const timer = setTimeout(() => save(lastSave.current), 300)
    return () => clearTimeout(timer)
  }, [d, scrubbing, playing])
  const hold = useRef({ until: 0, at: -1000 })
  const demoCadence = useRef(new PanoramaCadence())
  useEffect(() => {
    demoCadence.current.reset()
  }, [mode, street])
  const entrance =
    liveEntrance ||
    (mode !== "Flyover" &&
      coverage[index] === "street" &&
      coverage[index + 1] === "air" &&
      ((index + 1) * total) / coverage.length - d < 22)
  const pause = () => {
    clock.current?.pause()
    play(false)
  }
  function seek(to: number) {
    demoCadence.current.reset()
    navigate((v) => v + 1)
    move(clamp(to, 0, total))
    hold.current.until = 0
    center((v) => v + 1)
    hide(false)
  }
  function jump(to: number) {
    pause()
    seek(to)
    show(undefined)
    expand(false)
  }
  function toggle() {
    if (playing) {
      pause()
      return
    }
    if (d >= total) seek(0)
    overviewOn(false)
    expand(false)
    center((v) => v + 1)
    play(true)
  }
  function turn() {
    flip(!reverse)
    seek(d <= 0 || d >= total ? 0 : total - d)
    pause()
  }
  function open(panel: "settings" | "marks" | "points") {
    pause()
    show(panel)
  }
  function speed(delta: number) {
    change({ speed: speeds[clamp(speeds.indexOf(p.speed) + delta, 0, speeds.length - 1)] })
  }
  function stepFrame(dir: 1 | -1) {
    if (overview || mode === "Flyover" || scrubbing) return
    if (sample && street) {
      pause()
      seek(d + dir * 8)
      return
    }
    if (!street || !clock.current) {
      message("Panorama stepping needs Street View")
      return
    }
    pause()
    clock.current.step(dir)
  }
  function point(dir: number) {
    const target = dir > 0 ? cues.find((c) => c.d > d + 1) : [...cues].reverse().find((c) => c.d < d - 1)
    if (target) {
      jump(target.d)
      message(target.label)
    } else message("No more points in this direction")
  }
  const tick = useRef<(s: number) => void>(() => {})
  tick.current = (seconds) => {
    if (scrubbing || (status === "pending" && mode !== "Flyover")) return
    if (d >= total) {
      pause()
      return
    }
    if (skip !== undefined) {
      if (skip >= total) {
        pause()
        message("No more Street View · choose Auto")
        return
      }
      message("Skipped " + km(skip - d, p, 2) + " without Street View")
      seek(skip)
      return
    }
    if (!liveEntrance && entrance && p.entrances && Math.abs(d - hold.current.at) > 55) {
      hold.current = { at: d, until: performance.now() + 1800 }
      message("Possible trail entrance")
    }
    if (hold.current.until > performance.now()) return
    const distance = seconds * targetPace(p.speed, p.smart, street, fix, entrance)
    if (clock.current) clock.current.advance(distance, p.speed)
    else if (sample && street) {
      const target = demoCadence.current.advance(distance, p.speed, d, fix.part.end)
      if (target !== undefined) move(target)
    } else move((x) => Math.min(total, x + distance))
  }
  useEffect(() => {
    if (!playing) return
    let previous = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      tick.current(Math.min(0.25, (now - previous) / 1000))
      previous = now
    }, 50)
    return () => clearInterval(id)
  }, [playing])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => message(""), 3000)
    return () => clearTimeout(t)
  }, [notice])
  useEffect(() => {
    let timer: number
    function wake() {
      hide(false)
      clearTimeout(timer)
      if (playing) timer = window.setTimeout(() => hide(true), 4200)
    }
    wake()
    const actions = ["pointermove", "pointerdown", "keydown", "focusin"]
    actions.forEach((v) => window.addEventListener(v, wake))
    return () => {
      clearTimeout(timer)
      actions.forEach((v) => window.removeEventListener(v, wake))
    }
  }, [playing])
  const full = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.().catch(() => message("Full screen unavailable"))
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        panel ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest(e.key === "," || e.key === "." ? "input,textarea" : "input,select,textarea"))
      )
        return
      const n = e.shiftKey ? 500 : 50
      const commands: Record<string, () => void> = {
        " ": toggle,
        ",": () => stepFrame(-1),
        ".": () => stepFrame(1),
        arrowleft: () => seek(d - n),
        arrowright: () => seek(d + n),
        arrowup: () => speed(1),
        arrowdown: () => speed(-1),
        m: () => mapOn(!map),
        f: full,
        b: () => open("marks"),
        r: () => center((v) => v + 1),
        v: () => setMode(modes[(modes.indexOf(mode) + 1) % 3]),
        n: () => point(1),
        p: () => point(-1),
        escape: () => expand(false),
      }
      const fn = commands[e.key.toLowerCase()]
      if (fn) {
        e.preventDefault()
        fn()
      }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  })
  const shared = { fix, ride, p, cues, seek, coverage }
  const hidden = idle && playing && !scrubbing
  const local = !sample && (!ready || reason.startsWith("Local"))
  const state = sample
    ? error
      ? "Outline"
      : street
        ? "Street View"
        : "Flyover"
    : !ready
      ? {
          off: "Local outline",
          pending: "Connecting…",
          offline: "Offline · outline",
          denied: "Key rejected · outline",
        }[status]
      : reason || (street ? "Street View" : pending ? "Finding Street View…" : "3D flyover")
  const label = overview ? "Overview" : state
  const exit = () => {
    save(lastSave.current)
    back()
  }
  const resetHeading = () => center((v) => v + 1)
  const selectTrack = (value: number) => {
    choose(value)
    seek(0)
  }
  const toggleMap = () => {
    mapOn(!map)
    expand(false)
  }
  const showOverview = () => {
    pause()
    navigate((v) => v + 1)
    overviewOn(true)
    expand(false)
  }
  const toggleExpanded = () => {
    pause()
    expand(!expanded)
  }
  return {
    pause,
    track,
    reverse,
    mode,
    setMode,
    marks,
    mark,
    playing,
    overview,
    map,
    expanded,
    reset,
    scrub,
    panel,
    show,
    unavailable,
    notice,
    message,
    ready,
    warning,
    street,
    frame,
    pending,
    buffering,
    stepFrame,
    error,
    entrance,
    jump,
    toggle,
    turn,
    open,
    point,
    full,
    shared,
    hidden,
    local,
    state,
    label,
    exit,
    resetHeading,
    selectTrack,
    toggleMap,
    showOverview,
    toggleExpanded,
  }
}
