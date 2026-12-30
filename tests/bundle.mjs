// Run the production bundle without opening a port or contacting an API.
import { build } from "vite"
import { readFile } from "node:fs/promises"
import assert from "node:assert/strict"
import { resolveObjectURL } from "node:buffer"
import { Worker } from "node:worker_threads"
import { setTimeout as wait } from "node:timers/promises"
import { JSDOM } from "jsdom"
import * as idb from "fake-indexeddb"

const { output } = await build({
  logLevel: "error",
  define: { "import.meta.env.VITE_GOOGLE_MAPS_API_KEY": JSON.stringify("mock-only") },
  build: { write: false },
})
const bundle = output.find((o) => o.type === "chunk" && o.isEntry).code
const html = new JSDOM('<!doctype html><head></head><body><div id="root"></div></body>', {
  url: "http://localhost/",
  runScripts: "outside-only",
  pretendToBeVisual: true,
})
const w = html.window
const doc = w.document
const workers = new Set()
const errors = []
w.addEventListener("error", (event) => errors.push(event.message))
Object.assign(w, { ...idb, Blob, TextDecoder, TextEncoder })
w.URL.createObjectURL = URL.createObjectURL
w.URL.revokeObjectURL = URL.revokeObjectURL
w.Worker = class {
  constructor(url) {
    this.worker = new Worker(
      `
 const {parentPort,workerData}=require("node:worker_threads")
 global.self=global
 self.location={href:"blob:worker"}
 self.postMessage=(d)=>parentPort.postMessage(d)
 const boot=workerData.text().then(source=>eval(source))
 parentPort.on("message",async data=>{await boot;self.onmessage({data})})
 `,
      { eval: true, workerData: resolveObjectURL(url) },
    )
    workers.add(this.worker)
    this.worker.on("message", (data) => this.onmessage({ data }))
    this.worker.on("error", (e) => {
      errors.push(e.message)
      this.onerror?.()
    })
  }
  addEventListener(type, fn) {
    this.worker.on(type, fn)
  }
  postMessage(d) {
    this.worker.postMessage(d)
  }
  terminate() {
    this.worker.terminate()
    workers.delete(this.worker)
  }
}
async function until(check) {
  for (let i = 0; i < 240; i++) {
    if (errors.length) throw new Error(errors.join(", "))
    if (check()) return
    await wait(25)
  }
  throw Error("Timed out. View contains " + doc.body.textContent.slice(0, 500))
}
async function upload(name) {
  const input = doc.querySelector('input[type="file"]')
  Object.defineProperty(input, "files", {
    configurable: true,
    value: [{ name, text: () => readFile("tests/fixtures/" + name, "utf8") }],
  })
  input.dispatchEvent(new w.Event("change", { bubbles: true }))
}
const findButton = (label) =>
  [...doc.querySelectorAll("button")].find((b) => b.title === label || b.textContent === label)
const distance = () => Number(doc.querySelector('[role="slider"]')?.getAttribute("aria-valuenow"))
let lookups = 0,
  panoramas = 0,
  air = 0
let requested, showing, respond
let streetResult = "a"
const events = new Map()
const signal = (id) => {
  showing = id
  events.get("pano_changed")?.()
  events.get("status_changed")?.()
}
const libraries = {
  streetView: {
    StreetViewService: class {
      async getPanorama({ location }, callback) {
        lookups++
        if (streetResult === "slow") {
          respond = () => callback(null, "ZERO_RESULTS")
          return
        }
        if (streetResult === "a" || streetResult === "b")
          callback(
            {
              location: { pano: streetResult, latLng: { toJSON: () => location } },
              links: [{ heading: 40 }],
            },
            "OK",
          )
        else if (streetResult === "gap") callback(null, "ZERO_RESULTS")
        else callback(null, "UNKNOWN_ERROR")
      }
    },
    StreetViewPanorama: class {
      constructor() {
        panoramas++
      }
      addListener(name, fn) {
        events.set(name, fn)
        return { remove: () => events.delete(name) }
      }
      getPano() {
        return showing
      }
      setPano(id) {
        requested = id
      }
      getStatus() {
        return "OK"
      }
      setVisible() {}
      setPov() {}
    },
  },
  maps3d: {
    Map3DElement: class {
      constructor() {
        air++
        return doc.createElement("section")
      }
    },
    Polyline3DElement: class {
      constructor() {
        return doc.createElement("i")
      }
    },
  },
}
w.google = { maps: { importLibrary: async (name) => libraries[name] } }
try {
  w.eval(bundle)
  await until(() => findButton("Settings"))
  await upload("empty.gpx")
  await until(() => doc.querySelector('[role="alert"]')?.textContent.includes("No playable path"))
  await upload("ride.gpx")
  await until(() => doc.body.textContent.includes("2 segments") && w.streetGpxReady)
  assert.ok(doc.body.textContent.includes("28 m"))
  w.streetGpxReady()
  await until(() => doc.body.textContent.includes("estimates update"))
  const speed = doc.querySelector('[aria-label="Playback speed"]')
  assert.equal(speed.value, "1")
  assert.deepEqual(
    [...speed.options].map((o) => +o.value),
    [0.25, 0.5, 1, 2, 5, 10, 20],
  )
  speed.value = "20"
  speed.dispatchEvent(new w.Event("change", { bubbles: true }))
  findButton("Start preview").click()
  await until(() => panoramas && requested === "a" && doc.querySelector(".buffering"))
  signal("stale")
  await wait(600)
  assert.equal(distance(), 0)
  assert.equal(lookups, 1)
  assert.equal(air, 0)
  streetResult = "b"
  signal("a")
  // Even at 20× the next lookup must wait for a full viewing interval.
  await wait(2500)
  assert.equal(lookups, 1)
  await until(() => requested === "b")
  await wait(400)
  assert.equal(distance(), 0)
  assert.equal(lookups, 2)
  signal("b")
  await until(() => distance() > 0)
  assert.equal(distance(), 160)
  findButton("Pause").click()
  await until(() => findButton("Play"))
  streetResult = "a"
  w.dispatchEvent(new w.KeyboardEvent("keydown", { key: "," }))
  await until(() => requested === "a")
  signal("a")
  await until(() => distance() === 157)
  assert.ok(findButton("Play"))
  streetResult = "b"
  w.dispatchEvent(new w.KeyboardEvent("keydown", { key: "." }))
  await until(() => requested === "b")
  signal("b")
  await until(() => distance() === 160)
  assert.ok(findButton("Play"))
  const before = distance()
  streetResult = "slow"
  findButton("Forward 50 m").click()
  await until(() => respond)
  streetResult = "gap"
  findButton("Back 50 m").click()
  await until(() => distance() === before)
  findButton("Forward 500 m").click()
  await until(() => air)
  respond()
  assert.equal(distance(), before + 500)
  assert.equal(panoramas, 1)
  streetResult = "error"
  findButton("Forward 50 m").click()
  await until(() => doc.body.textContent.includes("Street View lookup failed"))
  findButton("Reverse route").click()
  await until(() => doc.body.textContent.includes("Reversed"))
  const saved = distance()
  findButton("Back to library").click()
  await until(() => doc.querySelector(".card"))
  doc.querySelector(".card").click()
  await until(() => findButton("Resume preview"))
  assert.equal(distance(), saved)
  await until(() => doc.body.textContent.includes("estimates update"))
  w.dispatchEvent(new w.Event("offline"))
  await until(() => doc.body.textContent.includes("Offline · outline"))
  findButton("Resume preview").click()
  await until(() => distance() > saved && doc.querySelector(".routeMap"))
  findButton("Pause").click()
  await until(() => findButton("Play"))
  findButton("Back to library").click()
  await until(() => doc.querySelector(".card"))
  const callsBeforeDemo = lookups
  w.ResizeObserver = class {
    observe() {}
    disconnect() {}
  }
  w.HTMLCanvasElement.prototype.getContext = () => ({
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {},
    fill() {},
    lineTo() {},
    beginPath() {},
    closePath() {},
  })
  const sample = [...doc.querySelectorAll(".card")].find((b) => b.textContent.includes("Peak District"))
  sample.click()
  await until(() => findButton("Start preview"))
  findButton("Start preview").click()
  await until(() => distance() > 0 && doc.querySelector("canvas"))
  assert.equal(distance(), 160)
  findButton("Pause").click()
  await until(() => findButton("Play"))
  w.dispatchEvent(new w.KeyboardEvent("keydown", { key: "v" }))
  await until(() => doc.querySelector(".demoBadge")?.textContent.includes("Flyover"))
  assert.equal(lookups, callsBeforeDemo)
  findButton("Back to library").click()
  await until(() => doc.querySelector(".card"))
  assert.equal(errors.length, 0)
  console.log(
    "Passed pacing, delayed camera, stale ID, panorama steps, worker import, invalid-file recovery, segment handling, simulated Google Street View, 3D fallback, service failure, reverse, resume, offline playback and demo isolation.",
  )
} finally {
  for (const worker of workers) await worker.terminate()
  w.close()
}
