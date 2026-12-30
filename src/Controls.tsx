import { useEffect, useRef, type ReactNode } from "react"
import { X } from "lucide-react"
import { apiKey, type Prefs } from "./data"
import { spent, usage } from "./provider"
export function Button({
  label,
  action,
  children,
  cls = "",
  active,
  disabled,
}: {
  label: string
  action: () => void
  children: ReactNode
  cls?: string
  active?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={"icon " + cls}
      onClick={action}
    >
      {children}
    </button>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialogBody">
        <header className="flex items-center justify-between">
          <h2>{title}</h2>
          <Button action={close} label="Close">
            <X />
          </Button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export type Config = { p: Prefs; change: (changes: Partial<Prefs>) => void }
export function Settings({
  p,
  change,
  close,
  clear,
}: Config & { close: () => void; clear?: () => void }) {
  function toggle(key: "live" | "telemetry" | "smart" | "entrances", label: string) {
    return (
      <label>
        {label}
        <input
          type="checkbox"
          checked={p[key]}
          disabled={key === "live" && !apiKey}
          onChange={() => change({ [key]: !p[key] })}
        />
      </label>
    )
  }
  return (
    <Modal title="Settings" close={close}>
      <h3>Ride preview</h3>
      {toggle("smart", "Smart playback")}
      {toggle("entrances", "Pause at trail entrances")}
      {toggle("telemetry", "Keep ride data visible")}
      <label>
        Flyover height
        <select value={p.height} onChange={(e) => change({ height: +e.target.value })}>
          {[30, 60, 120, 250, 500].map((h) => (
            <option value={h} key={h}>
              {h} m
            </option>
          ))}
        </select>
      </label>
      <label>
        Distance
        <select value={+p.miles} onChange={(e) => change({ miles: !!+e.target.value })}>
          <option value={0}>Kilometres</option>
          <option value={1}>Miles</option>
        </select>
      </label>
      <label>
        Elevation
        <select value={+p.feet} onChange={(e) => change({ feet: !!+e.target.value })}>
          <option value={0}>Metres</option>
          <option value={1}>Feet</option>
        </select>
      </label>
      <h3>Imagery</h3>
      {toggle("live", "Google Maps")}
      <p>
        {apiKey
          ? "Live views send route coordinates to Google. Your GPX file and notes stay in this browser."
          : "Local mode. Add VITE_GOOGLE_MAPS_API_KEY in .env.local and restart Vite to enable Google imagery and missing elevations."}
      </p>
      <label>
        Requests per session
        <input
          type="number"
          min={0}
          max={100000}
          value={p.limit}
          onChange={(e) => change({ limit: Math.max(0, Math.floor(+e.target.value)) })}
        />
      </label>
      <p>
        {spent()} used · {usage.lookups} lookups · {usage.elevation} elevation ·{" "}
        {usage.street + usage.maps + usage.three} viewers. This counter resets on reload and does not
        measure your bill.
      </p>
      <label>
        Demo coverage
        <select value={p.scenario} onChange={(e) => change({ scenario: e.target.value })}>
          {["Mixed", "Full coverage", "No coverage", "Service failure"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {clear && (
        <>
          <h3>Local library</h3>
          <p>Rides and notes are saved in this browser. Clearing browser data removes them.</p>
          <button className="danger" onClick={clear}>
            Clear all local data
          </button>
        </>
      )}
      <button className="primary w-full mt-4" onClick={close}>
        Done
      </button>
    </Modal>
  )
}
