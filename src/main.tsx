import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import {
  ArrowRight,
  ArrowUpRight,
  CloudUpload,
  FolderOpen,
  LockKeyhole,
  Mountain,
  Route,
  Settings2,
  Trash2,
  Play,
  LoaderCircle,
} from "lucide-react"
import {
  apiKey,
  db,
  defaults,
  height,
  km,
  makeRecord,
  samples,
  type OpenRide,
  type Prefs,
  type RecordData,
} from "./data"
import { Button, Modal, Settings } from "./Controls"
import { Thumb } from "./Map"
import { speeds } from "./playback"
import { Player } from "./Player"
import ParseWorker from "./parse.worker?worker&inline"
import "./style.css"

function App() {
  const [p, prefs] = useState<Prefs>(defaults)
  const [records, set] = useState<RecordData[]>([])
  const [opened, open] = useState<OpenRide>()
  const [dialog, show] = useState<"settings" | "clear" | RecordData>()
  const [error, warn] = useState("")
  const [drag, hover] = useState(false)
  const [busy, loading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const localError = () => warn("Browser storage unavailable. Changes may be lost when you leave.")
  useEffect(() => {
    db.then(async (d) => {
      const [saved, routes] = await Promise.all([d.get("settings", "prefs"), d.getAll("routes")])
      if (saved) {
        const speed =
          saved.speedVersion === defaults.speedVersion && speeds.includes(saved.speed)
            ? saved.speed
            : defaults.speed
        prefs({ ...defaults, ...saved, speed, speedVersion: defaults.speedVersion })
      }
      set(routes.sort((a, b) => b.date - a.date))
    }).catch(localError)
  }, [])
  function change(values: Partial<Prefs>) {
    const next = { ...p, ...values }
    prefs(next)
    db.then((d) => d.put("settings", next, "prefs")).catch(localError)
  }
  function save(record: RecordData) {
    set((old) => [record, ...old.filter((r) => r.key !== record.key)])
    db.then((d) => d.put("routes", record)).catch(localError)
  }
  function start(value: OpenRide) {
    const record = { ...value.record, date: Date.now() }
    open({ ...value, record })
    save(record)
  }
  function read(xml: string, name: string, record?: RecordData) {
    const worker = new ParseWorker()
    function fail(message: string) {
      worker.terminate()
      loading(false)
      warn(message)
    }
    worker.onerror = () => fail("Cannot read this file. Try another GPX export.")
    worker.onmessage = ({ data }) => {
      if (data.error) return fail(data.error)
      worker.terminate()
      const next = record || makeRecord(data.file, xml, crypto.randomUUID())
      loading(false)
      start({ file: data.file, record: next })
    }
    worker.postMessage({ xml, name })
  }
  async function upload(file?: File) {
    if (!file || busy) return
    warn("")
    loading(true)
    try {
      const xml = await file.text()
      read(
        xml,
        file.name.replace(/\.gpx$/i, ""),
        records.find((r) => r.xml === xml),
      )
    } catch {
      warn("Unable to open this file.")
      loading(false)
    }
  }
  async function remove() {
    const victim = dialog
    show(undefined)
    if (victim === "clear") {
      set([])
      prefs(defaults)
    } else if (typeof victim === "object") set((r) => r.filter((item) => item.key !== victim.key))
    try {
      const d = await db
      if (victim === "clear") {
        await d.clear("routes")
        await d.clear("settings")
      } else if (typeof victim === "object") await d.delete("routes", victim.key)
    } catch {
      localError()
    }
  }
  if (opened)
    return <Player {...opened} p={p} change={change} save={save} back={() => open(undefined)} />
  function cards(list: RecordData[], recent: boolean) {
    return (
      <section className="library wrap">
        <div className="flex items-center justify-between mb-5">
          <h2>{recent ? "Recent routes" : "Sample routes"}</h2>
          {recent ? (
            <span className="local">
              <LockKeyhole size={14} /> Saved in this browser
            </span>
          ) : (
            <span className="demoLabel">Simulated previews</span>
          )}
        </div>
        <div className="cards">
          {list.map((record, i) => (
            <article key={record.key}>
              <button
                className="card"
                disabled={busy}
                onClick={() => {
                  warn("")
                  const sample = samples.find((r) => r.record.key === record.key)
                  if (sample)
                    start({ ...sample, record: records.find((r) => r.key === record.key) || record })
                  else {
                    loading(true)
                    read(record.xml, record.name, record)
                  }
                }}
              >
                <Thumb paths={record.preview} seed={i + 1} />
                <span className="cardInfo">
                  <strong>{record.name}</strong>
                  <span className="metrics">
                    <Route />
                    {km(record.total, p)}
                    <Mountain />
                    {height(record.ascent, p)}
                  </span>
                </span>
                {recent ? (
                  <ArrowUpRight className="go" />
                ) : (
                  <span className="launch">
                    <Play fill="currentColor" size={14} />
                  </span>
                )}
              </button>
              {recent && (
                <Button action={() => show(record)} label={"Delete " + record.name} cls="delete">
                  <Trash2 />
                </Button>
              )}
            </article>
          ))}
        </div>
      </section>
    )
  }
  return (
    <main
      className="home"
      onDragOver={(e) => {
        e.preventDefault()
        hover(true)
      }}
      onDrop={(e) => {
        e.preventDefault()
        hover(false)
        upload(e.dataTransfer.files[0])
      }}
    >
      <div className="hero">
        <header className="wrap mast flex justify-between items-center">
          <div className="brand">
            <img src="./mark.svg" alt="" />
            StreetView<span>GPX</span>
          </div>
          <button className="settingsBtn" onClick={() => show("settings")}>
            <Settings2 size={18} />
            Settings
          </button>
        </header>
        <div className="wrap intro">
          <h1>
            Preview your
            <br />
            <em>next ride.</em>
          </h1>
          <p>Explore your GPX route with Street View and 3D flyovers.</p>
          <input
            ref={input}
            type="file"
            accept=".gpx,application/gpx+xml"
            aria-label="Open GPX"
            hidden
            onChange={(e) => {
              upload(e.target.files?.[0])
              e.target.value = ""
            }}
          />
          <button className="drop" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? (
              <LoaderCircle className="animate-spin" size={34} />
            ) : (
              <CloudUpload size={36} strokeWidth={1.6} />
            )}
            <span>{busy ? "Reading route…" : "Drop a GPX file here"}</span>
            <span className="primary">
              <FolderOpen size={17} /> Browse files
            </span>
          </button>
          <small className="privacy">
            <LockKeyhole size={14} />
            {p.live && apiKey
              ? "Google Maps receives route coordinates. Files stay local."
              : "Your GPX files stay in this browser."}
          </small>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
        </div>
      </div>
      {records.length > 0 && cards(records, true)}
      {cards(
        samples.map((v) => v.record),
        false,
      )}
      {drag && (
        <div className="drag" onDragLeave={() => hover(false)}>
          Drop your GPX file <ArrowRight />
        </div>
      )}
      {dialog === "settings" ? (
        <Settings p={p} change={change} close={() => show(undefined)} clear={() => show("clear")} />
      ) : (
        dialog && (
          <Modal
            title={dialog === "clear" ? "Clear all local data?" : "Delete this route?"}
            close={() => show(undefined)}
          >
            <p>
              {dialog === "clear"
                ? "All saved rides, settings and notes will be deleted."
                : dialog.name + " and its bookmarks will be deleted from this browser."}
            </p>
            <div className="flex justify-end gap-4 mt-5">
              <button onClick={() => show(undefined)}>Cancel</button>
              <button className="danger" onClick={remove}>
                Delete
              </button>
            </div>
          </Modal>
        )
      )}
    </main>
  )
}
createRoot(document.getElementById("root")!).render(<App />)
