# StreetViewGPX

Read SPEC.md for the accepted player behaviour and ARCHITECTURE.md for route and provider boundaries.

- Preserve original GPX order and segment identity. Test reversing, overlapping passes, breaks and unknown elevations when changing geometry.
- Keep samples clearly labelled. Use fixtures and mocked Google services in repeatable tests. Never commit credentials, personal routes or provider imagery.
- Run `npm test`, `npm run smoke` and `npm run build` for changes to playback or import. Use `npm run e2e` for browser journeys when Chrome and a loopback port are available.
- Record outstanding live checks separately from simulated coverage in ROADMAP.md.

## Permission requests

- When requesting persistent command approval, propose the shortest safe, reusable command prefix.
- Exclude variable arguments such as dates, filenames, IDs, branch names and search terms from permission prefixes.
- Prefer invoking approved scripts directly. Avoid unnecessary shell wrappers and command substitutions that prevent existing permissions from matching.
- Reuse existing permissions wherever possible.
- Never request blanket approval for arbitrary shell or interpreter execution.
