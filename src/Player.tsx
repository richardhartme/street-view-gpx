import {
  ArrowLeft,
  ArrowLeftRight,
  Bookmark,
  Map as MapIcon,
  Maximize,
  Minimize,
  Settings2,
  Trash2,
  Waypoints,
} from "lucide-react"
import { anchor, locate } from "./route"
import { km, modes, type Mode } from "./data"
import { lookAhead } from "./provider"
import { Button, Modal, Settings } from "./Controls"
import { RouteMap } from "./Map"
import { GoogleScene } from "./GoogleScene"
import { Demo } from "./Demo"
import { Summary, Transport } from "./RideControls"
import { usePlayer, type PlayerProps } from "./usePlayer"

export function Player(props: PlayerProps) {
  const { record, file, p, change } = props
  const { sample } = record
  const player = usePlayer(props)
  const {
    track,
    reverse,
    mode,
    setMode,
    marks,
    mark,
    overview,
    map,
    expanded,
    reset,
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
    error,
    entrance,
    jump,
    turn,
    open,
    full,
    shared,
    hidden,
    local,
    state,
    label,
    exit,
    toggleMap,
    showOverview,
    toggleExpanded,
  } = player
  const { fix, ride, cues } = shared
  const { d } = fix
  const { parts } = ride
  const pause = player.pause
  return (
    <main className={"player " + (hidden ? "idle" : "")}>
      <header className="playerBar flex items-center">
        <Button label="Back to library" action={exit}>
          <ArrowLeft />
        </Button>
        <div className="rideTitle">
          <strong>{record.name}</strong>
          <small>
            {sample ? "Demo · " : ""}
            {label}
            {reverse ? " · Reversed" : ""}
          </small>
        </div>
        <select aria-label="Viewing mode" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
          {modes.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <div className="tools flex">
          <Button label="Reverse route" active={reverse} action={turn}>
            <ArrowLeftRight />
          </Button>
          <Button label="Bookmarks (B)" action={() => open("marks")}>
            <Bookmark />
          </Button>
          <Button label="Points of interest" action={() => open("points")}>
            <Waypoints />
          </Button>
          {!overview && !local && (
            <Button label="Toggle map (M)" active={map} action={toggleMap}>
              <MapIcon />
            </Button>
          )}
          <Button label="Settings" action={() => open("settings")}>
            <Settings2 />
          </Button>
          <Button label="Full screen (F)" action={full}>
            <Maximize />
          </Button>
        </div>
      </header>
      <section className={"stage " + (overview ? "overview" : "")}>
        {overview ? (
          <>
            <RouteMap {...shared} />
            <Summary state={player} file={file} sample={sample} />
          </>
        ) : (
          <>
            {(local || (sample && error)) && <RouteMap {...shared} />}
            {sample && !error && (
              <Demo fix={fix} street={street} alt={p.height} pause={pause} reset={reset} />
            )}
            {ready && (
              <GoogleScene
                key={track}
                fix={fix}
                ride={ride}
                frame={frame}
                pending={pending}
                alt={p.height}
                heading={entrance && p.entrances ? lookAhead(ride, fix) : fix.angle}
                reset={reset}
                limit={p.limit}
                pause={pause}
                unavailable={unavailable}
              />
            )}
            <button className="overviewBtn glass" onClick={showOverview}>
              <MapIcon size={16} /> Overview
            </button>
            {sample && <small className="demoBadge">Simulated · {state}</small>}
            {map && !local && !(sample && error) && (
              <div className={"mini glass " + (expanded ? "enlarged" : "")}>
                <RouteMap {...shared} small={!expanded} />
                <Button action={toggleExpanded} label={expanded ? "Collapse map" : "Expand map"}>
                  {expanded ? <Minimize /> : <Maximize />}
                </Button>
              </div>
            )}
          </>
        )}
        {buffering && !overview && (
          <div role="status" className="buffering glass">
            Loading Street View…
          </div>
        )}
        {(notice || error || warning) && (
          <div className="toast glass" role="status">
            {notice || error || warning}
          </div>
        )}
      </section>
      <Transport player={player} change={change} />
      {panel === "settings" && <Settings p={p} change={change} close={() => show(undefined)} />}
      {panel === "points" && (
        <Modal title="Points of interest" close={() => show(undefined)}>
          {!cues.length && <p>No points on this section.</p>}
          {cues.map((c, i) => (
            <button className="pointRow" key={i} onClick={() => jump(c.d)}>
              {c.label}
              <span>{km(c.d, p, 2)}</span>
            </button>
          ))}
        </Modal>
      )}
      {panel === "marks" && (
        <Modal title="Bookmarks" close={() => show(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const note = String(new FormData(e.currentTarget).get("note")).trim()
              mark([...marks, { ...anchor(fix, reverse), note }])
              show(undefined)
              message("Bookmark saved")
            }}
          >
            <label>
              At {km(d, p, 2)}
              <input name="note" autoFocus placeholder="Optional note" maxLength={180} />
            </label>
            <button className="primary w-full my-3">Save bookmark</button>
          </form>
          {marks.map((m, i) => {
            const to = locate(parts, m, reverse)
            return to == null ? null : (
              <div key={i} className="flex items-center">
                <button className="pointRow" onClick={() => jump(to)}>
                  {m.note || "Bookmark"}
                  <span>{km(to, p, 2)}</span>
                </button>
                <Button label="Delete bookmark" action={() => mark(marks.filter((item) => item !== m))}>
                  <Trash2 />
                </Button>
              </div>
            )
          })}
        </Modal>
      )}
    </main>
  )
}
