# StreetViewGPX

**Product specification · Approved · 30 December 2026**

StreetViewGPX helps a cyclist preview an unfamiliar ride. Open a GPX file, press play and follow the route from street level or above. Jump to a climb, look around a junction and save places worth checking before the ride.

## Release test

Open a 100 km mixed-surface route. See the route and elevation profile as soon as the file is processed. Start playback while coverage checks continue. Scrub to a climb, inspect the entrance to a bridleway, follow the trail from above and return to Street View when the route rejoins a road. Bookmark a difficult section, reverse the ride and reopen it tomorrow in the same browser without importing the file again.

The route, camera, distance, profile and bookmarks must agree throughout. **When the imagery is ambiguous, trust the GPX.** A convincing view down the wrong road could mislead the rider.

## 1. Open a ride

This is a personal, desktop-first browser app for road, gravel and mountain biking. It also accepts other GPX activities. Support smaller screens and touch controls. Run locally without accounts or an application server.

1. **Route library.** Open directly in the library. Accept a GPX by drag-and-drop or file picker. Show only imported rides. When the library is empty, show the import prompt. Selecting a recent ride shows its outline, then **Preview ride** opens the overview. Show recent rides with a route outline, name, distance and ascent where available. Keep settings accessible.
2. **Overview.** Fit the route to a full-screen map. Show distance, total ascent, maximum gradient, an elevation profile, estimated playback duration and an evolving breakdown of imagery coverage. Let the rider pick a track, direction, start point, speed and viewing mode.
3. **Play.** Start from the selected position without waiting for a route-wide coverage check. Starting another ride or seeking elsewhere gives the new position priority.
4. **Return.** Offer to resume from the saved position and direction or start again. Keep the original file intact when the rider reverses the route.

## 2. Follow the GPX

Use cumulative distance along the ordered path as the playback timeline. Keep the track, segment and position within the segment so the same coordinates can occur on several passes. GPX timestamps are optional.

| Input or action | Expected behaviour |
| --- | --- |
| Tracks, routes and waypoints | Read standard GPX exports. Keep waypoints as markers. For sparse route points, show the supplied geometry and flag the lack of detail between points. Never silently reroute onto roads. |
| Multiple tracks or segments | Offer the entire ride or individual tracks. Mark breaks on the map and profile. Move directly to the next segment without drawing, counting or animating travel across the gap. |
| Out-and-back or crossing | Follow the correct pass and heading. Where a map click has several matches, offer a choice by distance and direction. |
| Reverse | Reverse traversal, heading, profile and gradient signs. Recalculate ascent and directional cues. Keep the playhead and bookmarks on the same physical pass. |
| Missing or noisy elevation | Prefer GPX elevations. Supplement gaps through an elevation service when available and within limits. Smooth gradients over distance, keeping segments separate. Show unavailable values as unknown and preserve distance scrubbing. |
| Invalid file or no playable path | Explain the problem and allow another import. A waypoint-only file has no playable path. |
| Long rides | Support 500–1,000 km and longer routes. Process large files in a worker and progressively update the interface. Keep seeking, pausing and changing routes responsive. |

Check representative exports from Strava, Komoot, Garmin Connect, Ride with GPS and OS Maps. The [GPX 1.1 schema](https://www.topografix.com/GPX/1/1/) is the reference for tracks, routes, segments and optional fields.

## 3. Choose the view

Use Google Maps for live street, 3D, satellite and standard map views in the first release. Keep a local route outline available without a key or network connection.

| Mode | Behaviour |
| --- | --- |
| **Auto** (default) | Use a confident Street View match where available. Follow the GPX in a terrain-following flyover elsewhere. |
| **Flyover** | Stay above the entire route, even where panoramas exist. |
| **Street View only** | Skip confirmed gaps to the next usable panorama. Indicate skipped distance on the original timeline. If none remain, explain and offer Auto. |

### Street-level matching

Consider distance from the track, alignment with the route and continuity with adjacent panoramas. Proximity alone cannot distinguish a bridleway from a nearby parallel road. Keep the route marker on the GPX even when the camera is slightly offset.

Use distinct panoramas. Above 1×, keep the 1× viewing interval and multiply the 8 m route spacing by the selected speed. Below 1×, keep 8 m spacing and extend the viewing interval. Smooth heading changes and skip redundant frames. Street View is a sequence of photographs, so visible steps between viewpoints are expected.

Bridge very short gaps between reliable views of the same stretch without repeatedly changing modes. Prefer a sustained flyover where coverage is fragmented. A turn away from a road takes precedence over smoothing a gap.

### Trail entrances and exits

When the route turns away from a covered road, slow down near the turn, choose a suitable panorama on the approach, look towards the departing track and hold briefly before rising into the flyover. On rejoining a road, orient towards the onward route. Allow this behaviour to be disabled.

Use the route shape and available views to identify **possible** entrances and exits. A coverage gap alone says nothing about surface or access. If the entrance cannot be shown confidently, keep following the route from above.

### Flyover

Start **60 m above terrain**, looking **35° below horizontal** along the route. Allow height changes. Smooth corners and elevation changes and draw a high-contrast yellow route line, including through woodland. Detailed trees and buildings vary by location. Satellite imagery over terrain is a valid flyover where detailed 3D surfaces are absent. See [Google's 3D coverage guide](https://developers.google.com/maps/documentation/javascript/3d/coverage).

### Coverage and failures

Show a linked coverage strip on the timeline and map. Use green for Street View, blue for flyover and neutral grey for unchecked stretches. Include text or patterns so colour is optional. Report estimates by distance and keep unchecked portions visible.

Distinguish a confirmed imagery gap from a pending lookup, failed request, exhausted quota or unavailable renderer. Never classify a failed request as permanent lack of coverage.

Keep playback moving through failures. Fall back in order through **Street View → 3D flyover → 2D satellite → standard map → local GPX outline**. Start at the appropriate level for the selected mode. In Street View only, a service failure temporarily shows the route in the best available fallback view. Only a confirmed gap triggers a skip. Explain any degradation and restore the selected experience when available.

## 4. Control playback

**Speed ceiling.** Default to 1× at 10 km/h. Offer 0.25×, 0.5×, 1×, 2×, 5×, 10× and 20×. Estimate duration from the selected maximum pace. Image loading, entrance holds and deliberate pauses can make playback slower.

**Street View timing.** Keep the current panorama visible during the next lookup. Wait for the requested ID, a successful viewer status and a short settling period before advancing distance, the map and the profile together. Show buffering on slow loads and discard stale results after a seek. Flyover continues on a separate distance clock.

**Smart Playback.** Optionally return to the selected ceiling along straight roads, slow for sharp bends, significant turns and steep descents, and briefly hold at likely trail entrances. Maintain the chosen pace on ordinary stretches. Never accelerate past the selected speed. Allow disabling Smart and entrance holds independently.

**Scrub.** The elevation profile doubles as the distance scrubber. Hover or touch to inspect distance, height and gradient. While dragging, immediately move the playhead, telemetry and map marker. Show an aerial preview where available. Request the street-level view once the position settles. A late response from an earlier seek must never move the camera back.

**Look around.** Dragging the camera pauses playback. Resuming restores the forward heading. Resetting the heading also works while paused.

**Explore.** The collapsible, expandable mini-map shows the full trace, completed distance, position and heading. Click the route to jump. Link map and timeline markers for significant climbs, descents, steep sections, summits, hairpins, major turns, coverage transitions and GPX waypoints. Allow stepping between these points.

**Bookmark.** Save the current position in the original track sequence and an optional note. Show bookmarks on both the timeline and map and allow direct jumps between them. For example, a bookmark 12 km into a 50 km ride appears at 38 km in reverse, even when the ride visits that junction twice.

### Keyboard controls

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left / Right | Move 50 m back or forward |
| Shift + Left / Right | Move 500 m back or forward |
| Up / Down | Increase or decrease speed |
| Comma / Period | Pause and step one distinct panorama back or forward |
| F | Toggle full screen |
| M | Toggle mini-map |
| B | Add a bookmark |
| V | Cycle viewing modes |
| R | Reset camera heading |
| N / P | Next or previous point of interest |
| Escape | Exit expanded view |

Provide on-screen equivalents and avoid triggering shortcuts while entering notes.

## 5. Keep the route visible

Give the imagery almost the whole window. Use white control panels, near-black text, outlined icons and a clean sans-serif typeface. Highlight primary actions and the current position in yellow (#FBC408). Use a subtle fill under the elevation profile. Keep text legible over bright sky and dark woodland.

Place the route name and viewing mode above the image, the mini-map in a corner and the profile, coverage strip and playback controls along the bottom. Keep provider attribution visible. During playback, fade controls after a few seconds of inactivity. Restore them on pointer movement, touch or keyboard focus. Optional persistent telemetry shows distance travelled and remaining, elevation, gradient and viewing mode.

Default to kilometres and metres. Offer imperial units and independent distance and elevation choices, including miles with metres.

## 6. Local data, service use and cost

- Store original files, route names, statistics, last position, direction, notes, bookmarks and preferences in IndexedDB. Support deleting a ride and clearing all local data. Explain that the library belongs to the current browser and can be lost when its data is cleared.
- Parse GPX locally. Explain that live imagery and elevation requests disclose relevant coordinates to Google. Keep file contents and personal notes local. Do not persist provider imagery.
- Reuse live map and panorama viewers. Load imagery on demand. Populate coverage progressively using permitted lookups. Check applicable provider rules before enabling any route-wide lookup strategy. Avoid bulk downloads and imagery prefetching.
- Show usage counters and configurable limits for requests the app controls. Explain API restrictions, quotas and billing alerts in setup documentation. Treat counters as estimates, since different services have different billing triggers. Consult [Google's billing details](https://developers.google.com/maps/billing-and-pricing/sku-details/maps) and [pricing](https://developers.google.com/maps/billing-and-pricing/pricing) before live testing.
- With no key, support GPX import, a local outline, statistics, embedded elevation analysis and scrubbing. Keep simulated coverage and service failures in automated tests.

## 7. Implementation plan

Use React, TypeScript, Vite and Tailwind CSS for the client. Use Turf.js for route calculations, Web Workers for expensive processing, IndexedDB for local data and the Google Maps JavaScript API for live views. Keep route progress independent of the imagery provider so a slow response cannot block the controls. Use Vitest for calculations and state transitions and Playwright for browser journeys.

Each milestone leaves a working app. Validate the live panorama viewer and terrain-following camera early, before investing in detailed transitions.

| Milestone | Working result |
| --- | --- |
| 1 | Import a GPX file and show a route outline, summary and segment breaks. |
| 2 | Play, pause, reverse and scrub a route with a synchronised elevation profile and local outline. |
| 3 | Follow a real road in Street View and reject doubtful matches on nearby roads. |
| 4 | Traverse coverage gaps in 3D, switch viewing modes and recover from unavailable imagery. |
| 5 | Inspect entrances, use Smart Playback and navigate between points of interest. |
| 6 | Save and reopen rides, preferences, notes and bookmarks. |
| 7 | Refine controls and visual transitions. Verify responsiveness, long routes and usage limits. |
| 8 | Run the release test and compare real routes with expected positions and headings. |

Maintain `README.md` for setup and usage, `SPEC.md` for product behaviour, `ARCHITECTURE.md` for technical choices, `AGENTS.md` for project guidance, `ROADMAP.md` for progress and `.env.example` for configuration.

### Verification

| Scenario | Evidence required |
| --- | --- |
| Urban road and parallel gravel path | Follow the road where appropriate. Reject a misleading panorama when the track diverges. |
| Rural mixed ride and woodland | Inspect an entrance, avoid repeated mode changes, keep the route visible through long gaps and rejoin the correct road. |
| Mountain route | Follow terrain, smooth noisy gradients and update climbs and descents correctly in reverse. |
| Out-and-back, figure of eight and multiple days | Preserve pass, heading and bookmark identity. Exclude distances across segment breaks. |
| 1,000 km ride | Start before coverage completes. Seek to a distant section without stale camera jumps. Check responsiveness and memory use. |
| Missing elevation, malformed XML or waypoint-only file | Keep valid paths playable. Explain unusable files and allow a fresh import. |
| No key, failed 3D rendering, interrupted network or request limit | Show the best available view and an accurate status. Preserve position and recover without restarting. |
| Reopened browser | Resume the correct ride, direction, position and notes. Verify individual deletion and clear-all. |

Use repeatable fixtures for automated checks and real routes for visual judgement. Tune matching tolerances, short-gap handling, camera smoothing and Smart Playback timing against those rides. Keep live tests separate from simulated results.

## 8. Later work

Investigate surface classification using OpenStreetMap as a separate phase. Defer additional imagery providers, account and cloud features, direct Strava or Komoot integration, route creation and editing, weather, video export, offline imagery, native mobile apps and social sharing.
