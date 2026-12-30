# Delivery and validation

The first local build covers the eight work areas in [SPEC.md](SPEC.md). Live route validation remains open.

| Area | Current evidence | Remaining checks |
| --- | --- | --- |
| Import and geometry | GPX fixtures and a 50,001-point synthetic ride over 1,000 km | Compare actual exports from Strava, Garmin, Komoot, Ride with GPS and OS Maps |
| Timeline | Chrome local playback, seek, pause, jump, reversal and resume | Test touch scrubbing on a physical phone |
| Street View | Direction, parallel-road and continuity tests plus spacing at every speed, delayed viewer events, stale IDs and manual stepping with a mocked service | Check matches and panorama timing at 1× and 20× with a restricted key |
| Flyover | Simulated transitions and a mocked 3D viewer | Check terrain clearance, attribution and fallback on real hardware |
| Reconnaissance | Directional cues, configurable holds, Smart pace and coverage | Tune thresholds on known trail junctions and fragmented coverage |
| Library | Chrome import, exclusion of legacy demos, empty library after deletion, saved progress, direction and bookmarks across reload | Verify storage pressure with a large library |
| Performance and interface | Type check, static build, bundled integration test and Playwright desktop and phone journeys with GPX fixtures | Check the yellow trace against bright terrain and playback controls over live imagery |
| Release validation | Synthetic and mocked cases | Complete the live 100 km mixed-surface release ride |

Future work includes investigating surface data separately from imagery coverage. The deferred features remain listed in the specification.
