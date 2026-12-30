import { it, expect, vi } from "vitest"
import { parse, analyse, position } from "./route"
import { aligned, allow, demoCoverage } from "./provider"
vi.mock("./data", () => ({ apiKey: undefined }))
const ride = analyse(
  parse('<gpx><rte><rtept lat="0" lon="0"/><rtept lat=".02" lon="0"/></rte></gpx>'),
  -1,
  false,
)
const fix = position(ride.parts, 200)
it("rejects a parallel road 20 m away", () =>
  expect(aligned(fix, { ...fix, lng: 0.00018 }, [0, 180])).toBe(false))
it("rejects crossing imagery even at the exact GPX coordinates", () =>
  expect(aligned(fix, fix, [90, 270])).toBe(false))
it("accepts connected imagery facing either direction", () =>
  expect(aligned(fix, fix, [180])).toBe(true))
it("rejects jumps between nearby parallel roads", () =>
  expect(
    aligned(fix, { ...fix, lng: 0.00009 }, [0], {
      place: { ...fix, lng: -0.00009 },
      id: "road",
      d: 199,
    }),
  ).toBe(false))
it("distinguishes failed lookups from gaps", () => {
  expect(new Set(demoCoverage("Service failure", 300, false))).toEqual(new Set([""]))
  expect(new Set(demoCoverage("No coverage", 300, false))).toEqual(new Set(["air"]))
  expect(demoCoverage("Mixed", 100, true)).toEqual(demoCoverage("Mixed", 100, false).reverse())
})
it("shares the request limit across services", () => {
  expect(allow("lookups", 1)).toBe(true)
  expect(allow("elevation", 1)).toBe(false)
})
