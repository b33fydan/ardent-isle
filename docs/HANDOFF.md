# Ardent Isle Slice 0/1 handoff

Updated: 2026-08-12 00:32 EDT
Repository: https://github.com/b33fydan/ardent-isle
Working directory: `/Volumes/beefybackup/ardent-isle`
Branch: `codex/world-style-foundation`
Base commit: `c07330c`
Foundation checkpoint: `678a423`
Slice 0/1 implementation checkpoint: `90bf3dd`
Push status: not authorized; nothing was pushed

## Outcome

Slice 0/1 is a working Three.js browser proof: an original strict-voxel style kernel, a deterministic finite island larger than the camera, worker-built chunk streaming, stable coordinate-keyed world state, cheap heightfield collision, a strict-cuboid debug Wayfarer, and an isometric follow camera. The accepted route moves from the Weeping Gate through the Unlit Road and secondary route beats to the Cinder Crown and its recessed upper court.

This is not a claim that Ardent Isle is already a Tunic-scale complete game. Fresh blind comparisons consistently chose official Tunic media for authored density, atmosphere, and whole-frame finish. A final whole-slice reviewer nevertheless accepted the restored Wave 12 composition as the correct bounded foundation and rejected later terrain experiments because they introduced visible rails, trenches, or false perimeter returns.

Combat, grapple, crafting, Hallucinations, Drift, day/night, and Generation progression remain intentionally absent.

## Run

~~~sh
cd /Volumes/beefybackup/ardent-isle
COPYFILE_DISABLE=1 npm ci
npm run dev
~~~

Default local surfaces:

- Game: http://127.0.0.1:5173/
- Live build record: http://127.0.0.1:5173/progress.html
- Progress data: http://127.0.0.1:5173/progress.json

The final verification server used port 5175 so it would not disturb other local work.

## Validation

~~~sh
COPYFILE_DISABLE=1 npm ci
npm ls --all
npm run check
npm run build
npm run smoke:input
npm ls --omit=dev --all
ARDENT_URL=http://127.0.0.1:5175/?play=1 ARDENT_RUN_LABEL=final-runtime-ledger npm run benchmark
git diff --check
find . -name '._*' -not -path './node_modules/*' -not -path './.git/*'
~~~

The final command above records the verification server's actual port, 5175. For a fresh `npm run dev`, use the port Vite prints and set `ARDENT_URL` to that same port; 5173 remains the default when it is free. The instrumented report is generated at `output/benchmark/final-runtime-ledger.json`; `output/` is intentionally ignored and is not source. The three visually accepted 1600 by 900 captures under `public/captures/` are the only generated images authorized for source control.

## Evidence ledger

| Gate | Result | Evidence |
| --- | --- | --- |
| Real entry | Pass | Real Vite canvas entered exploration at 1600 by 900; no console, page, request, HTTP, or crash error during the final run. |
| Strict-voxel style | Pass | 46 focused tests cover cuboid, face-value, shared-material, lighting, fog, feedback, player, streaming, and receipt contracts; accepted captures were visually inspected. |
| Chunk lifecycle | Pass | Deterministic generation/load-order/halo/state/revisit tests pass; final run held 25 visible and settled to 49 desired/resident chunks. |
| Cross-boundary stability | Pass | 120.008-second production-key run crossed 17 chunk boundaries, visited 11 distinct chunks, and revisited 5 benchmark chunks with zero digest mismatch. The runtime finalized 11 exact stable receipts and superseded 6 fast successive crossings cleanly. |
| Missing or duplicate world state | Pass | All completed receipts held zero visible-missing frames, 55/55 receipt revisit comparisons were equal, and live resident metadata covered all 6 authored landmark IDs with zero duplicate or transform mismatch. |
| No visible outer edge | Pass | Start, final benchmark, Cinder Crown, and upper-court frames were visually inspected; none exposes the finite perimeter or a streaming void. |
| 1600 by 900 presentation | Pass | Source-controlled captures show the Wayfarer, Gate/Crown route hierarchy, depth, lighting, shadows, and continuous surrounding terrain. |
| Development-Mac 60 FPS target | Pass | Chrome 151 on Apple M4 Metal: final rolling-window 60.00 FPS, 16.70 ms p50, 18.30 ms p95, 18.60 ms p99, and 18.70 ms max. |
| Dependency/network/provenance boundary | Pass | Runtime dependency is `three`; no service, CDN, telemetry, account, API key, runtime model, AgentVille source import, or MEGAVOX asset is present. |
| Source hygiene | Pass | The explicit 37-file source/capture set passed staged diff and path audits; generated/dependency paths and AppleDouble sidecars were absent at commit; implementation checkpoint `90bf3dd` was created locally. |

## Representative native-browser run

Report: `output/benchmark/final-runtime-ledger.json`
Mode: headed system Google Chrome 151.0.7922.109
GPU: ANGLE Metal renderer on Apple M4, WebGL2
Viewport: 1600 by 900 CSS/canvas pixels, device scale factor 1
Started: 2026-08-12 00:22:24 EDT
Measured duration: 120,007.717 ms after warm-up

| Measurement | Result |
| --- | --- |
| Traversal | 17 boundary crossings; 134.608 world units; 11 distinct chunks; 5 benchmark-revisited chunks |
| Active / desired / resident | 25 / 49 / 49 at settled receipt; active minimum and maximum both 25 |
| Streaming queue | Maximum observed 7; settled 0 building / 0 completed / 0 queued |
| Frame timing | Final rolling window: 60.00 FPS; 16.70 ms p50; 18.30 ms p95; 18.60 ms p99; 18.70 ms max; 53.76 FPS one-percent low |
| Frame thresholds | 3,170 measured intervals above 16.7 ms; 0 above 25, 33.3, or 50 ms; 0 long tasks |
| Renderer | 43 calls; 14,652 triangles; 0 points; 0 lines; 63 geometries; 1 texture; 11 programs |
| Scene | 88 objects; 71 meshes; 1 InstancedMesh; 4 unique live materials |
| Instances | 96 allocated chip slots; 0 actually active at the final sample |
| Collision | 5 walk cells/query; 102,066 total queries; 14.293 queries per measured frame; 5,850 blocked/corrected moves |
| Collision CPU | 0.20 ms p50; 1.00 ms p95; 4.80 ms max |
| Render submit CPU | 0.60 ms p50; 1.10 ms p95; 6.10 ms max |
| Receipt worker build | 83.1 ms worst exact worker sample, off main thread |
| Receipt geometry commit | 0.5 ms worst exact main-thread commit sample |
| Stability | 0 sampled missing-ground episodes; 0 continuity/runtime errors; 0 revisit digest mismatches |

The frame percentile snapshot is the required rolling 240-frame window after a 120-frame warm-up. Threshold counts are cumulative over 7,141 measured frames, so they are not percentages of the rolling window.

### Transition-receipt boundary

The final report's transition ledger is runtime-owned. Production player chunk changes opened 17 receipts; 11 completed after exactly 30 contiguous stable rendered frames, 6 were cleanly superseded by faster subsequent crossings, none was cancelled, and no receipt remained active at the end. Every completed receipt retained a literal pre-crossing render window of at least 250.4 ms. The slowest crossing-to-stability completion was 915.5 ms; the worst receipt interval window was 18.6 ms p95 / 18.8 ms max with zero intervals above 25, 33.3, or 50 ms.

Visible terrain stayed complete throughout every finalized receipt. The off-camera desired resident halo was still filling for at most 28 frames in the worst receipt; that is background residency work, not a visible missing-ground frame. Receipt digest evidence recorded 55 equal revisit comparisons out of 55 and zero mismatches. Across the run, live resident landmark metadata named all six authored IDs with zero duplicate ID or owner-mesh transform mismatch.

Timing evidence retained its production provenance: 2 inherited-completed samples, 1 inherited-inflight sample, and 84 builds started during receipt windows. The largest exact worker sample was 83.1 ms off the main thread, and the largest exact geometry commit was 0.5 ms on the main thread. Rerun this benchmark after any lifecycle edit and treat the newest runtime-owned report as authority.

## Captures

- `public/captures/ardent-isle-start-1600x900.png` — starting Gate composition.
- `public/captures/ardent-isle-cinder-crown-1600x900.png` — destination reveal after multiple production-key chunk transitions.
- `public/captures/ardent-isle-upper-court-1600x900.png` — repaired upper-court sightline, causeway, and recessed tiers.

All three are exactly 1600 by 900 and were inspected at full size. Rejected comparison plates, official Tunic media, benchmark output, and temporary review captures remain ignored.

## Architecture and provenance notes

- World truth is stable seed plus integer world/chunk coordinates; live Three.js nodes are disposable views.
- Each chunk is one exposed-face merged `BufferGeometry` using shared palette-role materials. There is no object or material per micro-voxel.
- The 21 by 21 finite footprint remains larger than the representative camera/traversal envelope while live cost stays bounded to 25 visible / 49 resident chunks.
- Collision samples the deterministic height/occupancy field and is simpler than render geometry.
- `meadow`, `heath`, `wood`, `shoal`, and `ruin` are surface-region labels within the one Ardent Isle environment, not separately streamed biomes or a later content system.
- AgentVille was used only for audited visual relationships: strict cuboids, face values, matte materials, warm/cool light, and voxel feedback. No farm, Skill Forge, curriculum, work-order, fixed-grid architecture, source file, or local MEGAVOX asset was copied.
- Runtime uses only local module workers, same-origin progress JSON, and optional browser `localStorage`; there is no external runtime network call.

## Honest residual gap

Official Tunic remained the stronger blind frame. Ardent's quiet procedural upper field still lacks Tunic's authored density, material storytelling, and environmental specificity. That is a later content-depth opportunity, not evidence of a missing chunk or visible finite edge. Three attempts to solve it globally with terrain cuts were rejected and removed because they weakened the accepted place hierarchy.

## Next bounded action after owner acceptance

Review and approve `docs/SLICE-2-PLAYER-GRAPPLE-SPEC.md`. The contract deliberately
splits the older broad Slice 2 into Slice 2A: production ground movement,
deterministic fixed-anchor grapple traversal, one cross-chunk Retrieval Span,
fall/recovery, tactile presentation, and exact action receipts. Attack, dodge,
enemies, Tokens, grapple-combat, and later systems remain deferred. Do not begin
implementation, push this branch, or broaden world content without explicit
owner approval.
