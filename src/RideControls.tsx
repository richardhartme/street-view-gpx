import {
  ArrowLeftRight,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  FastForward,
  Pause,
  Play,
  Rewind,
  StepBack,
  StepForward,
  SkipBack,
  SkipForward,
} from "lucide-react"
import { speeds, baseKmh, panoramaSpacing } from "./playback"
import { km, height, percent } from "./data"
import { Button } from "./Controls"
import { Profile } from "./Map"
import type { PlayerProps, PlayerState } from "./usePlayer"

export function Summary({
  state: player,
  file,
  sample,
}: {
  state: PlayerState
  file: PlayerProps["file"]
  sample: boolean
}) {
  const { track, selectTrack, turn, toggle, state, ready, shared } = player
  const {
    ride,
    coverage,
    seek,
    p,
    fix: { d },
  } = shared
  const { parts, total } = ride
  const count = (key: string) =>
    Math.round((coverage.filter((v) => v === key).length / coverage.length) * 100)
  const time = Math.ceil(((total - d) * 3.6) / (baseKmh * p.speed))
  return (
    <aside className="summary glass">
      <h2>Route overview</h2>
      {file.tracks.length > 1 && (
        <select
          aria-label="Track"
          className="w-full mt-3"
          value={track}
          onChange={(e) => selectTrack(+e.target.value)}
        >
          <option value="-1">Entire ride</option>
          {file.tracks.map((t, i) => (
            <option key={i} value={i}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      <div className="summaryGrid">
        <Stat name="Distance" value={km(total, p)} />
        <Stat name="Ascent" value={height(ride.ascent, p)} />
        <Stat name="Max gradient" value={percent(ride.maxGrade)} />
        <Stat name="Est. playback" value={Math.floor(time / 60) + "m " + (time % 60) + "s"} />
      </div>
      <div className="legend">
        <span>● Street View {count("street")}%</span>
        <span>◆ Flyover {count("air")}%</span>
      </div>
      <p>
        {sample
          ? "Simulated landscape and coverage"
          : ready
            ? count("") + "% unchecked · estimates update as you explore"
            : state + " · " + count("") + "% unchecked"}
      </p>
      {file.sparse && <p>Widely spaced points. Connecting lines may miss turns.</p>}
      {parts.length > 1 && <p>{parts.length} segments · breaks excluded</p>}
      <button className="primary w-full" onClick={toggle}>
        <Play size={17} fill="currentColor" />
        {d > 0 && d < total ? "Resume preview" : "Start preview"}
      </button>
      <div className="summaryBtns">
        <button onClick={turn}>
          <ArrowLeftRight size={16} /> Reverse route
        </button>
        {d > 0 && <button onClick={() => seek(0)}>Start over</button>}
      </div>
    </aside>
  )
}
export function Transport({ player, change }: { player: PlayerState; change: PlayerProps["change"] }) {
  const { shared, playing, hidden, scrub, resetHeading, point, toggle } = player
  const {
    fix,
    p,
    ride: { total },
    seek,
  } = shared
  const d = fix.d
  return (
    <footer className="console">
      {(!hidden || p.telemetry) && (
        <div className="telemetry flex">
          <Stat name="Travelled" value={km(d, p, 2)} />
          <Stat name="Remaining" value={km(total - d, p, 2)} />
          <Stat name="Elevation" value={height(fix.ele, p)} />
          <Stat name="Gradient" value={percent(fix.grade)} />
        </div>
      )}
      <div className="transport">
        <Profile {...shared} scrub={scrub} />
        <div className="toolbar">
          <div className="flex">
            <Button label="Reset heading (R)" action={resetHeading}>
              <Compass />
            </Button>
            <button
              className={"smart " + (p.smart ? "on" : "")}
              aria-pressed={p.smart}
              onClick={() => change({ smart: !p.smart })}
            >
              Smart
            </button>
          </div>
          <div className="playback flex items-center">
            <Button label="Previous point (P)" action={() => point(-1)}>
              <SkipBack />
            </Button>
            <Button label="Back 500 m" action={() => seek(d - 500)}>
              <Rewind />
            </Button>
            <Button label="Back 50 m" action={() => seek(d - 50)}>
              <ChevronsLeft />
            </Button>
            <Button cls="play" label={playing ? "Pause" : "Play"} action={toggle}>
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </Button>
            <Button label="Forward 50 m" action={() => seek(d + 50)}>
              <ChevronsRight />
            </Button>
            <Button label="Forward 500 m" action={() => seek(d + 500)}>
              <FastForward />
            </Button>
            <Button label="Next point (N)" action={() => point(1)}>
              <SkipForward />
            </Button>
          </div>
          <div className="speedControls">
            {!player.overview && player.street && (
              <>
                <Button
                  label="Previous panorama (,)"
                  disabled={player.pending}
                  action={() => player.stepFrame(-1)}
                >
                  <StepBack />
                </Button>
                <Button
                  label="Next panorama (.)"
                  disabled={player.pending}
                  action={() => player.stepFrame(1)}
                >
                  <StepForward />
                </Button>
              </>
            )}
            <select
              title={`Up to ${p.speed * baseKmh} km/h · ${panoramaSpacing(p.speed)} m between Street View samples`}
              aria-label="Playback speed"
              value={p.speed}
              onChange={(e) => change({ speed: +e.target.value })}
            >
              {speeds.map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </footer>
  )
}
function Stat({ name, value }: { name: string; value: string }) {
  return (
    <div className="stat">
      <small>{name}</small>
      <b>{value}</b>
    </div>
  )
}
