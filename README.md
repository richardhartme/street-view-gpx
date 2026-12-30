# StreetViewGPX

Preview a cycling route from a GPX file. Follow the ride, scrub the elevation profile and save places to inspect. The app runs in your browser.

## Try it

Open [dist/index.html](./dist/index.html) in Chrome after building. Keep the rest of the `dist` folder alongside it. Choose **Peak District Loop** to see a simulated ride. The three examples use invented tracks, scenery and coverage. The home screen artwork is an illustration of an alpine pass.

Drop your own GPX into the home screen or use **Browse files**. Without a Maps key the player follows the actual GPX on a local outline with any elevations in your file. A small [two-segment fixture](./tests/fixtures/ride.gpx) is included for testing. The contour patterns are decorative.

For development, use Node 24 and npm.

```sh
npm ci
npm run dev
```

Open the local address Vite prints. Keep using the same address and browser profile for your library. The disk build and development server have separate browser storage.

## Live Street View and aerial previews

1. Set up a Google Cloud project with billing and enable the [Maps JavaScript API](https://developers.google.com/maps/documentation/javascript/get-api-key). Enable [Elevation API](https://developers.google.com/maps/documentation/javascript/elevation) for files missing elevation.
2. Create a browser key. Restrict it to the services in use and the website addresses where you run the app, for example `http://localhost:5173/*`. See [Google's API security guidance](https://developers.google.com/maps/api-security-best-practices). Use HTTP locally for live views so the browser supplies a website referrer.
3. Copy [.env.example](./.env.example) to `.env.local` and set `VITE_GOOGLE_MAPS_API_KEY`. Start or restart `npm run dev`. Rebuild with `npm run build` if serving the production bundle. Vite embeds this browser key in the bundle. Never put a server credential there.
4. Check **Settings → Google Maps** and import a real GPX. Sample routes always run in demo mode. For a first live check, pick a short ride with a known road-to-trail turn. Confirm the road, direction and entrance before trusting the automatic match.

Using Google services shares relevant coordinates with Google. Route files, notes and settings stay in IndexedDB in the current browser. Delete individual rides from the library or clear everything in Settings. Keep a separate copy of your original files. Clearing browser data can remove the library.

**Costs.** The default limit is 1,000 app-controlled requests and viewer creations per page session. Adjust it in Settings. It resets when the page reloads. Google bills services under different rules and the SDK may make its own requests. Use [Cloud quotas](https://developers.google.com/maps/billing-and-pricing/manage-costs) and [billing alerts](https://cloud.google.com/billing/docs/how-to/budgets) alongside the app. An alert alone cannot stop spending.

## Using the player

- Start from the overview or click a point on the trace. At a crossing, select the pass by distance and bearing. Drag the elevation graph to seek. A missing elevation leaves the distance scrubber usable.
- **Auto** follows suitable street imagery and falls back to an aerial view. **Flyover** stays above the track. **Street View only** skips known gaps. Coverage is sampled as you move, so estimates can change. Grey means unchecked. A gap says nothing about surface, access rights or trail conditions.
- Start at **1× (up to 10 km/h)**, or choose 0.5× or 0.25× for close inspection. The selected speed is a ceiling. Smart can slow you down but cannot exceed it. The first launch after the speed update resets the old speed preference to 1×.
- At 1× and above, Street View keeps each panorama on screen for the same base interval (about 2.9 seconds plus loading). It looks ahead 8 m at 1×, 16 m at 2×, 40 m at 5×, 80 m at 10× and 160 m at 20×. Higher speeds can skip short stretches, so slow down near junctions.
- During street playback the map and profile wait for the requested panorama to change and settle. A loading label appears on longer waits. Flyover stays continuous. Drag to inspect a view and resume to face forward again.
- Reverse the ride, select a track, add notes at bookmarks or jump between automatically detected features. The position, direction and bookmarks are restored when you reopen a ride.

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left / Right | Move 50 m |
| Shift + Left / Right | Move 500 m |
| Up / Down | Change speed |
| Comma / Period | Pause and step to the previous or next distinct nearby Street View panorama |
| B | Bookmarks |
| N / P | Next or previous feature |
| V / R | Change view or reset camera |
| M / F / Escape | Toggle map, full screen or close an expanded view |

## Checks

| Command | What it does |
| --- | --- |
| `npm test` | Runs Vitest on GPX, geometry, matching and request budgets |
| `npm run smoke` | Runs a built bundle in jsdom with a worker thread, in-memory IndexedDB and mocked Google responses |
| `npm run e2e` | Runs Playwright against local Chrome with a Vite server on port 4173 and live views disabled |
| `npm run build` | Type-checks and creates the static app in `dist` |
| `npm run preview` | Serves the built app locally |

See [the specification](SPEC.md), [architecture](ARCHITECTURE.md) and [verification status](ROADMAP.md).
