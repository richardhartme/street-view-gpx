import { describe, it, expect } from "vitest"
import { parse, analyse, position, anchor, locate, interpolate, delta } from "./route"

const xml =
  '<gpx><metadata><name>Lake &amp; Pass</name></metadata><wpt lat="0" lon=".01"><name>Gate</name></wpt><trk><name>Loop</name><trkseg><trkpt lat="0" lon="0"><ele>10</ele></trkpt><trkpt lat="0" lon=".01"><ele>80</ele></trkpt><trkpt lat="0" lon="0"><ele>20</ele></trkpt></trkseg><trkseg><trkpt lat="42" lon="3"/><trkpt lat="42" lon="3.01"/></trkseg></trk></gpx>'
describe("GPX route", () => {
  const file = parse(xml),
    ride = analyse(file, -1, false)
  it("keeps segment breaks out of distance and gradient", () => {
    expect(file.name).toBe("Lake & Pass")
    expect(ride.parts.length).toBe(2)
    expect(ride.total).toBeCloseTo(3050, -1)
    expect(ride.ascent).toBe(70)
    const fix = position(ride.parts, ride.parts[1].start)
    expect(fix.lat).toBe(42)
    expect(fix.grade).toBeUndefined()
    expect(ride.cues.find((c) => c.label === "Gate")?.d).toBeCloseTo(1111.95, 1)
  })
  it("tracks the right pass on an out-and-back after reversing", () => {
    const there = position(ride.parts, 250),
      back = position(ride.parts, ride.parts[0].end - 250)
    expect(there.lng).toBeCloseTo(back.lng, 8)
    expect(there.angle).toBeCloseTo(90)
    expect(back.angle).toBeCloseTo(270)
    const rev = analyse(file, -1, true)
    const key = anchor(back, false),
      d = locate(rev.parts, key, true)!
    expect(d).toBeCloseTo(ride.total - back.d)
    expect(position(rev.parts, d).grade).toBeCloseTo(-back.grade!)
    expect(rev.ascent).toBe(60)
  })
  it("handles namespaced routes and optional fields", () => {
    const f = parse(
      '<x:gpx xmlns:x="urn:gpx"><x:rte><x:rtept lat="51" lon="-1"/><x:rtept lat="52" lon="-1"/></x:rte></x:gpx>',
    )
    expect(f.sparse).toBe(true)
    const r = analyse(f, 0, false)
    expect(r.ascent).toBeUndefined()
    expect(r.maxGrade).toBeUndefined()
    expect(r.total).toBeCloseTo(111195, 0)
  })
  it("does not bridge absent heights or count duplicate points", () => {
    const route = parse(
      '<gpx><trk><trkseg><trkpt lat="0" lon="1"/><trkpt lat="0" lon="1"/><trkpt lat="0" lon="2"><ele>1</ele></trkpt></trkseg></trk></gpx>',
    )
    const pts = route.tracks[0].segments[0]
    expect(pts).toHaveLength(2)
    expect(interpolate(pts, 10).ele).toBeUndefined()
  })
  it("preserves segment identity when selecting tracks", () => {
    const f = parse(
      "<gpx>" +
        [0, 1]
          .map(
            (i) =>
              '<trk><trkseg><trkpt lat="' +
              i +
              '" lon="1"/><trkpt lat="' +
              i +
              '" lon="2"/></trkseg></trk>',
          )
          .join("") +
        "</gpx>",
    )
    expect(locate(analyse(f, 1, true).parts, { id: 0, offset: 10 }, true)).toBeUndefined()
    expect(analyse(f, 1, false).parts[0].id).toBe(1)
  })
  it("interpolates through the shortest longitude arc", () => {
    expect(delta(359, 1)).toBe(2)
    expect(
      Math.abs(
        interpolate(
          [
            { lat: 0, lng: 179, d: 0 },
            { lat: 0, lng: -179, d: 2 },
          ],
          1,
        ).lng,
      ),
    ).toBe(180)
  })
  it.each([
    "<gpx/>",
    "<gpx><wpt lat='0' lon='0'/></gpx>",
    "<gpx><trk></gpx>",
    "<gpx><trk><trkseg><trkpt lat='100' lon='1'/></trkseg></trk></gpx>",
    "<!DOCTYPE gpx><gpx/>",
    "<html/>",
  ])("rejects unsupported input %s", (bad) => expect(() => parse(bad)).toThrow())
  it("can seek across a thousand kilometres of points", () => {
    const f = parse(
      "<gpx><trk><trkseg>" +
        Array.from({ length: 50001 }, (_, i) => '<trkpt lat="0" lon="' + i * 0.00018 + '"/>').join("") +
        "</trkseg></trk></gpx>",
    )
    const r = analyse(f, -1, false)
    expect(r.total).toBeGreaterThan(1000000)
    expect(position(r.parts, r.total * 0.9).lng).toBeCloseTo(8.1)
  })
})
