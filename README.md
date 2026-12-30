# StreetViewGPX

Preview a cycling route before you ride. Import a GPX file, follow the route in Street View where imagery is available and switch to a flyover for off-road stretches. Scrub the elevation profile to inspect a junction, then save a bookmark with notes for later.

![StreetViewGPX showing Tower Bridge in Google Street View, with playback controls and the route elevation profile](docs/screenshots/tower-bridge-street-view.png)

*Tower Bridge, London · Live Google Street View imagery © 2026 Google. [Set up live imagery](#live-google-maps-setup).*

## Quick start

The app runs entirely in the browser. You can try the demos and explore your own GPX files without an account or API key.

Use Node.js 24 and npm. From the project directory, run

```sh
npm ci
npm run dev
```

Open the local address printed by Vite.

![StreetViewGPX home screen with a GPX drop zone and three sample routes](docs/screenshots/home.webp)

- **Try a demo.** Choose **Peak District Loop** and select **Start preview**. All three examples use simulated routes, scenery and coverage, even with a Google key. In **Settings → Demo coverage**, try **Mixed**, **Full coverage**, **No coverage** or **Service failure**.
- **Open your own ride.** Drop a GPX file onto the home screen or choose **Browse files**. Without a key, you get a local route outline and any elevations in the file. Try the included [two-segment GPX](tests/fixtures/ride.gpx).
- **Use real imagery.** [Set up Google Maps](#live-google-maps-setup) and open an imported ride.

## Explore a ride

Choose the entire ride or a single track in the overview. You can reverse direction, click the trace to choose a starting point or drag the profile to seek. Where the route crosses itself, pick the pass by distance and bearing.

![Peak District Loop demo with the route coloured by coverage, ride statistics and an elevation profile](docs/screenshots/route-overview.webp)

The player accepts GPX tracks and routes. It preserves segment breaks and excludes the gaps from distance and ascent. Widely spaced GPX points can miss bends. If elevation is missing, you can still scrub by distance.

| Viewing mode | Behaviour |
| --- | --- |
| **Auto** | Follows matching panoramas and switches to a flyover where coverage runs out. |
| **Flyover** | Follows the route continuously from above. Adjust the height in Settings. |
| **Street View only** | Skips known gaps and checks unvisited stretches as you reach them. |

| Simulated Street View | Simulated flyover |
| --- | --- |
| ![Road-level preview at 10.27 km on the Peak District Loop demo](docs/screenshots/street-view.webp) | ![Aerial preview following the highlighted trail at 31.86 km on the same demo ride](docs/screenshots/flyover.webp) |

Grey sections are unchecked. Coverage estimates change as you explore. The player can fall back to a satellite map, road map or local outline when 3D imagery is unavailable. Nearby parallel roads can produce incorrect matches. A gap in imagery tells you nothing about trail access or surface conditions.

### Playback speed

At **1×**, the target pace is 10 km/h. Faster settings increase the distance between Street View lookups and keep the same base viewing time. For close inspection, select 0.5× or 0.25×.

| Speed | Route distance per step | Base viewing time |
| --- | ---: | ---: |
| 0.25× | 8 m | 11.52 s |
| 0.5× | 8 m | 5.76 s |
| 1× | 8 m | 2.88 s |
| 2× | 16 m | 2.88 s |
| 5× | 40 m | 2.88 s |
| 10× | 80 m | 2.88 s |
| 20× | 160 m | 2.88 s |

The distances are measured along the GPX. Actual panorama locations vary, and steps stop at segment boundaries. The map and profile wait for a new panorama to load and settle. This can make a ride take longer than the overview estimate.

**Smart playback** slows down for bends and steep descents. **Pause at trail entrances** adds a short hold at likely transitions. You can switch either off in Settings. Fast steps can skip a short turn-off, so slow down near junctions or use the panorama buttons to inspect nearby views individually.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left / Right | Move back or forward 50 m |
| Shift + Left / Right | Move back or forward 500 m |
| Up / Down | Increase or decrease speed |
| Comma / Period | Pause and step to the previous or next nearby panorama, independent of playback speed |
| B | Open bookmarks and notes |
| N / P | Jump to the next or previous point of interest |
| V / R | Cycle viewing modes or reset the camera heading |
| M / F | Toggle the map or full screen |
| Escape | Close the expanded map |

## Live Google Maps setup

1. Create a Google Cloud project with billing enabled. Enable the [Maps JavaScript API](https://developers.google.com/maps/documentation/javascript/get-api-key) for interactive [Street View](https://developers.google.com/maps/documentation/javascript/streetview) and [3D maps](https://developers.google.com/maps/documentation/javascript/3d/get-started). The app does not use the Street View Static API.
2. Optionally enable the [Elevation API](https://developers.google.com/maps/documentation/javascript/elevation) to fill missing elevations in imported files.
3. Create a browser key. [Restrict the key](https://developers.google.com/maps/api-security-best-practices) to the APIs above that you enabled and the websites where you run the app. For example, allow `http://localhost:5173/*` if that matches your Vite address. Include the preview or deployment address if you use one.
4. Copy [.env.example](.env.example) to `.env.local` in the project root and set `VITE_GOOGLE_MAPS_API_KEY` to your browser key. Restart `npm run dev` or rebuild the production app. Vite embeds the key in the browser bundle. Keep `.env.local` out of Git and never use a server credential here.
5. Turn on **Settings → Google Maps** and open an imported GPX with a familiar road section. If the switch is disabled, check that Vite picked up the key. If the key is rejected, check the exact browser address, key restrictions and enabled APIs.

### Privacy and usage

The browser stores the GPX, progress, track selection, direction, viewing mode, bookmarks and settings in IndexedDB. Use the same browser profile and address to reopen your library. You can delete individual rides or choose **Settings → Clear all local data** on the home screen. Keep the original GPX files separately.

Live views and elevation lookups send route coordinates to Google. The app does not save Google imagery. Leave **Google Maps** off to explore an imported route locally.

The default **Requests per session** limit is 1,000. It counts app-controlled lookups, elevation batches and viewer creations and resets on reload. The Google SDK can make additional requests. For cost controls, review [Google Maps quotas](https://developers.google.com/maps/billing-and-pricing/manage-costs) and [billing alerts](https://cloud.google.com/billing/docs/how-to/budgets).

## Build and verify

```sh
npm run build
npm run preview
```

The build type-checks the app and writes it to `dist/`. Serve that directory over HTTP or HTTPS for live imagery. For local playback, you can also open `dist/index.html` in Chrome with the rest of the directory intact. The development server, preview server and file opened from disk have separate browser storage.

| Command | What it checks |
| --- | --- |
| `npm test` | GPX parsing, route geometry, panorama matching, playback timing and spacing, and request limits |
| `npm run smoke` | Production bundle in jsdom with a worker thread, in-memory IndexedDB and mocked Google services |
| `npm run e2e` | Desktop and mobile layouts in installed Chrome via Playwright, using a local Vite server on port 4173 with live imagery disabled |

The automated checks use simulated imagery. See the [verification status](ROADMAP.md) for outstanding live checks, the [specification](SPEC.md) for intended behaviour and the [architecture](ARCHITECTURE.md) for implementation details.

## Licence

StreetViewGPX is released under the [MIT License](LICENSE). Third-party dependencies retain their own licences. Google Maps services and imagery are subject to the [Google Maps Platform Terms of Service](https://cloud.google.com/maps-platform/terms).
