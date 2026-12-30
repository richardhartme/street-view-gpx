# Architecture

## One timeline

The route is ordered geometry. A coordinate alone cannot identify a point on an out-and-back. Each segment carries a stable ID, local point distances and a start offset on the current timeline. Binary search selects a segment and interpolates a point. At a break the next segment owns the shared distance, so neither playback nor ascent accumulates across a jump. Bookmarks use the original segment ID and offset. Reversing reconstructs the traversal and projects the same bookmark onto it.

The GPX worker reads XML with saxes, rejects DTDs, validates coordinates and measures each step with Turf. The browser calculates directional statistics, cues and profile samples from that result. Grade uses up to 35 m on either side within one segment. Ascent sums positive changes between adjacent known elevations. Gaps remain unknown if elevation lookup fails. The map uses a local longitude scale and is intended for cycling distances.

## Views and storage

| Source | Responsibility |
| --- | --- |
| `main.tsx`, `data.ts` | Imports, recent routes, local persistence, example GPX and units |
| `route.ts`, `parse.worker.ts` | Parsing, distances, reversal, position, gradient and points of interest |
| `usePlayer.ts`, `Player.tsx`, `Controls.tsx`, `RideControls.tsx` | Playback clock, shortcuts, settings and bookmarks |
| `Map.tsx` | SVG route outline, pass selection, elevation scrubber and coverage |
| `playback.ts` | Speed ceiling, street playback timing and manual panorama stepping |
| `provider.ts` | Google loader, elevation batches, panorama lookup, match confidence, budgets and demo coverage |
| `GoogleScene.tsx`, `Demo.tsx` | Live SDK viewers and the separate procedural simulation |

React renders the committed distance. Both live and sample Street View use `PanoramaCadence` to accumulate the fraction of a viewing interval elapsed at the target pace. Each jump covers `8 × max(1, speed)` metres along the route, capped at the segment boundary. Changing speed preserves the elapsed fraction. Flyover checks for coverage every 8 m independently of the Street View spacing.

The clock holds the current frame during lookup and releases the playhead once the new ID has reported a successful status and remained stable for 550 ms. [Google’s viewer events](https://developers.google.com/maps/documentation/javascript/reference/street-view) report lookup and ID changes. The settling interval is a heuristic for tile rendering. Waiting time never accumulates as catch-up distance. Manual steps test positions every 3 m up to 30 m for a distinct match on the same GPX segment.

Flyovers advance continuously during coverage probes. A probe that returns too far behind the rider cannot rewind the playhead. A scrub suspends lookups. A new route, segment selection, reversal or mode change invalidates old work. The app retains live coverage samples only for the current traversal. It stores no imagery. A lookup error triggers backoff and leaves coverage unknown. A confirmed absence or an unsuitable nearby panorama selects a flyover. A temporary failure cannot authorise skipping a gap.

The initial matcher seeks outdoor Google imagery near the current position, checks offset, compares route and road directions and rejects implausible jumps. A likely sharp departure can hold the last image to look towards the turn. These are heuristics. Close parallel tracks remain difficult and need field verification.

Use [the Street View service](https://developers.google.com/maps/documentation/javascript/reference/street-view-service) and reuse viewers within playback. The [3D camera](https://developers.google.com/maps/documentation/javascript/reference/3d-map) uses the current elevation and a tilted range derived from the requested height. This approximates terrain following. If height is unknown, use a satellite map. Renderer failures can fall back to standard maps and the local outline. Keep Google attribution visible.

The production build uses relative assets, a classic script and an inline worker so local playback works from disk. Development uses normal Vite modules. IndexedDB stores the original XML with each route record and a separate settings record. There is no backend or account system.
