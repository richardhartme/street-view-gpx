import { describe, it, expect, vi } from "vitest"
import { analyse, parse, position, type Fix } from "./route"
import { StreetClock, targetPace, speeds, type Frame, type Match } from "./playback"

const ride = analyse(
  parse('<gpx><trk><trkseg><trkpt lat="0" lon="0"/><trkpt lat=".002" lon="0"/></trkseg></trk></gpx>'),
  -1,
  false,
)
const fix = position(ride.parts, 50)
function setup(route = ride) {
  const lookup = vi.fn(async (point: Fix): Promise<Match | undefined> => ({
    id: String(Math.round(point.d / 8)),
    d: point.d,
    place: point,
  }))
  const out = {
    lookup,
    display: vi.fn<(frame?: Frame) => void>(),
    move: vi.fn(),
    busy: vi.fn(),
    cover: vi.fn(),
    warn: vi.fn(),
    note: vi.fn(),
    entrance: vi.fn(),
  }
  const clock = new StreetClock(route, 0, false, out)
  const frame = () => out.display.mock.calls.at(-1)?.[0]
  const settle = async () => {
    frame()!.done(true)
    await Promise.resolve()
  }
  return { clock, out, frame, settle }
}
describe("playback speed", () => {
  it("caps even straight roads at the selected pace", () => {
    expect(speeds.map((s) => targetPace(s, true, true, fix, false) * 3.6)).toEqual([
      2.5, 5, 10, 20, 50, 100, 200,
    ])
    expect(targetPace(1, true, true, { ...fix, grade: -9 }, false)).toBeLessThan(10 / 3.6)
    expect(targetPace(1, false, true, { ...fix, turn: 100 }, true)).toBe(10 / 3.6)
  })
})
describe("street clock", () => {
  it.each([
    [0.25, 8, 11.52],
    [0.5, 8, 5.76],
    [1, 8, 2.88],
    [2, 16, 2.88],
    [5, 40, 2.88],
    [10, 80, 2.88],
    [20, 160, 2.88],
  ])("at %sx samples %s m ahead after %s seconds", async (speed, spacing, seconds) => {
    const { clock, out, settle } = setup()
    clock.start()
    await Promise.resolve()
    await settle()
    const pace = targetPace(speed, true, true, fix, false)
    clock.advance((seconds - 0.01) * pace, speed)
    expect(out.lookup).toHaveBeenCalledTimes(1)
    clock.advance(0.02 * pace, speed)
    expect(out.lookup.mock.calls[1][0].d).toBe(spacing)
    await Promise.resolve()
    expect(out.move).not.toHaveBeenCalled()
    await settle()
    expect(out.move).toHaveBeenCalledWith(spacing)
  })
  it("keeps elapsed viewing time when the speed changes mid-frame", async () => {
    const { clock, out, settle } = setup()
    clock.start()
    await Promise.resolve()
    await settle()
    clock.advance(80, 20)
    clock.advance(3.9, 1)
    expect(out.lookup).toHaveBeenCalledTimes(1)
    clock.advance(0.2, 1)
    expect(out.lookup.mock.calls[1][0].d).toBe(8)
  })
  it("lands at the next segment start when a large jump reaches a break in reverse", async () => {
    const route = analyse(
      parse(`<gpx><trk>
        <trkseg><trkpt lat="0" lon="0"/><trkpt lat=".001" lon="0"/></trkseg>
        <trkseg><trkpt lat="51" lon="1"/><trkpt lat="51.001" lon="1"/></trkseg>
      </trk></gpx>`),
      -1,
      true,
    )
    const { clock, out, settle } = setup(route)
    clock.start()
    await Promise.resolve()
    await settle()
    clock.advance(160, 20)
    const target = out.lookup.mock.calls[1][0]
    expect(target.part).toBe(route.parts[1])
    expect(target.d).toBe(route.parts[1].start)
  })
  it("stops a long step at the route end without shortening the view", async () => {
    const { clock, out, settle } = setup()
    clock.start()
    await Promise.resolve()
    await settle()
    clock.advance(160, 20)
    await Promise.resolve()
    await settle()
    clock.advance(100, 20)
    expect(out.lookup).toHaveBeenCalledTimes(2)
    clock.advance(60, 20)
    expect(out.lookup.mock.calls[2][0].d).toBe(ride.total)
  })
  it("holds both the initial image and subsequent advances without banking stalled time", async () => {
    const { clock, out, frame, settle } = setup()
    clock.start()
    await Promise.resolve()
    expect(frame()?.id).toBe("0")
    clock.advance(500)
    expect(out.lookup).toHaveBeenCalledTimes(1)
    await settle()
    clock.advance(7.99)
    expect(out.lookup).toHaveBeenCalledTimes(1)
    clock.advance(0.02)
    await Promise.resolve()
    expect(frame()?.id).toBe("1")
    clock.advance(100)
    expect(out.move).not.toHaveBeenCalled()
    await settle()
    expect(out.move).toHaveBeenCalledWith(8)
    clock.advance(0.1)
    expect(out.lookup).toHaveBeenCalledTimes(2)
  })
  it("pauses a pending change, keeping the last settled image", async () => {
    const { clock, out, frame, settle } = setup()
    clock.start()
    await Promise.resolve()
    await settle()
    clock.advance(8)
    await Promise.resolve()
    const stale = frame()
    clock.pause()
    stale!.done(true)
    await Promise.resolve()
    expect(frame()?.id).toBe("0")
    expect(out.move).not.toHaveBeenCalled()
  })
  it("discards stale results after a seek or direction change", async () => {
    const { clock, out } = setup()
    clock.start()
    clock.cancel()
    await Promise.resolve()
    expect(out.cover).not.toHaveBeenCalled()
    expect(out.display).not.toHaveBeenCalled()
  })
  it("skips repeated panorama IDs when stepping in either direction", async () => {
    const { clock, out, frame, settle } = setup()
    clock.start()
    await Promise.resolve()
    await settle()
    clock.step(1)
    await Promise.resolve()
    await Promise.resolve()
    expect(frame()?.id).toBe("1")
    expect(out.lookup).toHaveBeenCalledTimes(3)
    expect(out.move).not.toHaveBeenCalled()
    await settle()
    expect(out.move).toHaveBeenLastCalledWith(6)
    clock.step(-1)
    await Promise.resolve()
    expect(frame()?.id).toBe("0")
    await settle()
    expect(out.move).toHaveBeenLastCalledWith(3)
  })
  it("records a coverage gap only after a successful lookup with no matching panorama", async () => {
    const failed = setup()
    failed.out.lookup.mockRejectedValueOnce(Error("Street View lookup failed"))
    failed.clock.start()
    await Promise.resolve()
    expect(failed.out.warn).toHaveBeenCalledWith("Street View lookup failed")
    expect(failed.out.cover).not.toHaveBeenCalled()

    const gap = setup()
    gap.out.lookup.mockResolvedValueOnce(undefined)
    gap.clock.start()
    await Promise.resolve()
    expect(gap.out.cover).toHaveBeenCalledWith(0, "air")
  })
  it("continues aerial travel on viewer failure without inventing a coverage gap", async () => {
    const { clock, out, frame } = setup()
    clock.start()
    await Promise.resolve()
    frame()!.done(false)
    await Promise.resolve()
    expect(out.warn).toHaveBeenCalledWith("Panorama unavailable")
    expect(out.cover).not.toHaveBeenCalledWith(0, "air")
    clock.advance(0.1)
    expect(out.move).toHaveBeenCalledWith(0.1)
  })
  it("keeps a flyover moving while looking for the next covered stretch", async () => {
    const { clock, out, frame } = setup()
    out.lookup.mockResolvedValueOnce(undefined)
    clock.start()
    await Promise.resolve()
    clock.advance(8, 20)
    expect(out.lookup).toHaveBeenCalledTimes(2)
    clock.advance(10, 20)
    await Promise.resolve()
    expect(out.move).toHaveBeenLastCalledWith(18)
    expect(frame()).toBeUndefined()
    clock.advance(1)
    await Promise.resolve()
    expect(frame()?.id).toBe("2")
    clock.advance(5)
    expect(out.move).toHaveBeenLastCalledWith(19)
  })
  it("does not reload an unchanged panorama or wait for an event that will never fire", async () => {
    const { clock, out, settle } = setup()
    clock.start()
    await Promise.resolve()
    await settle()
    out.lookup.mockResolvedValueOnce({ id: "0", place: fix, d: 8 })
    clock.advance(8)
    await Promise.resolve()
    expect(out.move).toHaveBeenCalledWith(8)
    expect(out.display).toHaveBeenCalledTimes(1)
    expect(out.busy).toHaveBeenLastCalledWith(false)
  })
})
