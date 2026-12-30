import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import {
  ArrowRight,
  Navigation,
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
  type OpenRide,
  type Prefs,
  type RecordData,
} from "./data"
import { Button, Modal, Settings } from "./Controls"
import { Contours, Outline } from "./Map"
import { speeds } from "./playback"
import { Player } from "./Player"
import ParseWorker from "./parse.worker?worker&inline"
import "./style.css"

function App() {
  const [p, prefs] = useState<Prefs>(defaults)
  const [records, set] = useState<RecordData[]>([])
  const [selection, select] = useState<string>()
  const [opened, open] = useState<OpenRide>()
  const [dialog, show] = useState<"settings" | "clear" | RecordData>()
  const [error, warn] = useState("")
  const [drag, hover] = useState(false)
  const [busy, loading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const previewPanel = useRef<HTMLElement>(null)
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
      // Older libraries can contain simulated rides. Never open those with live imagery.
      set(routes.filter((r: RecordData) => !r.sample).sort((a, b) => b.date - a.date))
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
    select(record.key)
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
    if (victim === "clear" || (typeof victim === "object" && victim.key === selection)) select(undefined)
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
  const selected = records.find((r) => r.key === selection) ?? records[0]
  function preview(record: RecordData) {
    warn("")
    loading(true)
    read(record.xml, record.name, record)
  }
  const importer = (
    <div className={selected ? undefined : "paper emptyLibrary"}>
      {!selected && (
        <>
          <Contours seed={2} />
          <h2>Drop a GPX file here</h2>
        </>
      )}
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
      <div className="actions">
        <button className="primary" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? <LoaderCircle className="animate-spin" size={20} /> : <FolderOpen size={20} />}
          {busy ? "Reading…" : "Open GPX"}
        </button>
        {selected && <span>or drop a file here</span>}
      </div>
      <small className="privacy">
        <LockKeyhole size={14} />
        {p.live && apiKey
          ? "Google Maps receives route coordinates. Files stay local."
          : "Your GPX files stay in this browser."}
      </small>
    </div>
  )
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
      <header className="mast flex justify-between items-center">
        <div className="brand">
          <img src="./mark.svg" alt="" />
          StreetView<span>GPX</span>
        </div>
        <button className="settingsBtn" onClick={() => show("settings")}>
          <Settings2 size={18} />
          Settings
        </button>
      </header>
      <div className="intro">
        <div>
          <h1>Route library</h1>
          <p>Preview your GPX route with Google Street View and 3D flyovers.</p>
        </div>
        {selected && importer}
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {selected ? (
        <div className="desk">
          <section className="library">
            <div className="libraryHeading">
              <h2>Recent routes</h2>
              <small>Saved in this browser</small>
            </div>
            {records.map((record) => (
              <article key={record.key}>
                <button
                  className="card"
                  aria-pressed={selected.key === record.key}
                  disabled={busy}
                  onClick={() => {
                    warn("")
                    select(record.key)
                    previewPanel.current?.scrollIntoView?.({ block: "nearest" })
                  }}
                >
                  <Outline paths={record.preview} />
                  <span className="cardInfo">
                    <strong>{record.name}</strong>
                    <span className="metrics">
                      <Route />
                      {km(record.total, p)}
                      <Mountain />
                      {height(record.ascent, p)}
                    </span>
                  </span>
                </button>
                <Button action={() => show(record)} label={"Delete " + record.name} cls="delete">
                  <Trash2 />
                </Button>
              </article>
            ))}
          </section>
          <section aria-label="Selected route" className="preview" ref={previewPanel}>
            <div className="paper">
              <Contours seed={2} />
              <Outline paths={selected.preview} large />
              <span className="north" aria-hidden="true">
                <Navigation size={19} fill="currentColor" />N
              </span>
            </div>
            <div className="caption">
              <div aria-live="polite">
                <small>Saved route</small>
                <h2>{selected.name}</h2>
              </div>
              <button className="primary" disabled={busy} onClick={() => preview(selected)}>
                <Play size={16} fill="currentColor" />
                Preview ride
              </button>
            </div>
          </section>
        </div>
      ) : (
        importer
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
