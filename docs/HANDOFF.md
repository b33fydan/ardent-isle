# Ardent Isle Slice 0/1 + Slice 2A handoff

Updated: 2026-08-12 13:19 EDT

Repository: https://github.com/b33fydan/ardent-isle

Working directory: `/Volumes/beefybackup/ardent-isle`

Branch: `codex/player-grapple-proof`

Slice 2A specification base: `b812cfa`

Slice 2A implementation checkpoint: `68c4653`

Browser acceptance and selected captures checkpoint: `56f101c`

Push status: local-only and unpushed; pushing is not authorized

## Outcome

The accepted Slice 0/1 Three.js foundation now carries a keyboard-complete Slice
2A fixed-anchor grapple proof. The player can follow the Weeping Gate road to the
authored cross-chunk Retrieval Span, acquire one stable world-space fork, fire a
strict-voxel cable, pull along a deterministic collision-swept curve, land on the
far pad, and return through the paired anchor. Releasing over the cut enters
fall/recovery and restores the last supported safe point.

Slice 2A adds production movement and one action authority, not combat. Attack,
dodge, enemies, damage, stamina, free swinging, jumping, object pulling, Tokens,
crafting, construction, Hallucinations, Drift, day/night, and Generation
progression remain absent.

This is not a claim that Ardent Isle is a Tunic-scale complete game. Tunic remains
the quality reference for composition, tactile legibility, mystery, and finish;
no art, geometry, audio, names, text, or assets were copied. Fresh review remains
an honest failure. After the fork/prompt repair, one critic completed the
uncoached crossing, action, and recovery but found the landed route blended into
its surroundings. Landing punctuation was added inside the existing anchor
batch. The final landing-closure critic then failed to reach the Span at all;
Tunic won the blind comparison and uncoached route/action legibility remains the
single dominant gap.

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

The authority runs used port 5175 so other local work would not be disturbed.
For a fresh run, use the port Vite prints and set `ARDENT_URL` to that port.

Keyboard controls are WASD/arrows to move, Space to grapple, and F for
fullscreen. The in-game accessibility card exposes Hold/Toggle grapple, reduced
camera motion, and mute.

## Validation

~~~sh
COPYFILE_DISABLE=1 npm ci
npm ls --all
npm run check
npm run build
npm run smoke:input
ARDENT_URL='http://127.0.0.1:5175/?debug=1' npm run acceptance:grapple
ARDENT_URL='http://127.0.0.1:5175/?debug=1' \
  ARDENT_RUN_LABEL=final-slice2a-landing npm run benchmark:grapple
npm ls --omit=dev --all
git diff --check
find . -name '._*' -not -path './node_modules/*' -not -path './.git/*'
~~~

The generated reports and review captures live under `output/` and are ignored.
Only explicitly selected, visually inspected, exact 1600 by 900 Ardent captures
under `public/captures/` may enter source control.

## Evidence ledger

| Gate | Result | Evidence |
| --- | --- | --- |
| Slice 0/1 foundation | Pass | Stable seed/chunk truth, worker streaming, shared voxel style, cheap heightfield collision, follow camera, and accepted Gate-to-Crown world remain intact. |
| Focused source checks | Pass | 176 focused tests and the production TypeScript/Vite build pass at this documentation checkpoint. |
| Production movement/action ownership | Pass | Keyboard movement and grapple edges enter one 60 Hz action controller; only the active state writes player motion. |
| Fixed-anchor truth | Pass | Stable ordering, aim/range/occlusion/landing rejection, three-update candidate lock, cable sweep, pull sweep, landing, release, falling, and recovery are deterministic world-space decisions. |
| Retrieval Span | Pass | Two stable anchors, two pads, two recovery volumes, the cut, and the authored Crown obstruction witness are serializable world facts with digest `retrieval-span-v1:6b157a89`. |
| Runnable semantic scenarios | Pass | Five real-entry production-key scenarios passed and produced exactly five receipts: no candidate, release before latch, Toggle outbound, authored occlusion, and Toggle return. |
| Native blur scenario | Blocked | macOS Finder focus transfer was attempted, but automated Chrome retained `document.hasFocus()` with the canvas active. No receipt or synthetic fallback was fabricated. |
| Physical controller | Blocked | No controller was present. Synthetic gamepad evidence is explicitly not accepted as physical feel/parity evidence. |
| Repeated action authority | Pass | 120.287 measured seconds completed one early-release recovery and ten outbound/return pairs: 21/21 exact receipts, no unexpected receipt, and no browser/runtime failure. |
| Action performance | Pass | 0.20 ms target-query p95, 0.30 ms grapple-update p95, 18.5 ms action-window p95, 18.8 ms action-window max, and zero action-window intervals above 25 ms. |
| Whole-frame performance | Pass | Chrome 151 / Apple M4 Metal at 1600 by 900: 59.49 final rolling FPS, 16.7 ms p50, 18.4 ms p95; two full-run intervals above 25 ms were outside all action receipts and no long task was recorded. |
| Resource contract | Pass | 45 calls, 12,076 triangles, 90 objects, four materials, 25/49/49 active/desired/resident chunks, and zero visible missing terrain at the representative final sample. |
| Fixed presentation batches | Pass | One 24-instance tether pool and one shared anchor/landing-punctuation batch using 16 instances at final settlement; no runtime tether allocation, added mesh, or added material. |
| Fresh actual-play critic | Fail | The first post-repair critic completed crossing/action/recovery but rejected landed-path blending. After landing punctuation, the final fresh critic failed to reach the Span; Tunic won blind and uncoached route/action legibility remains the dominant gap. |
| Final Slice 2A captures | Pass | Ready, action, and landed frames are selected, visually inspected, and exactly 1600 by 900 under `public/captures/`. |
| Git/source closure | Pass | Removed 334 working-tree and 20 Git-metadata AppleDouble sidecars, ran `git fsck --full --no-reflogs` successfully, audited staged paths, and created narrow local implementation (`68c4653`) and browser-evidence (`56f101c`) checkpoints. Nothing has been pushed. |

## Semantic acceptance

Report: `output/playwright/slice2a-semantic-acceptance/report.json`

Status: runnable scenarios passed; slice closure blocked

Mode: fresh headed system Google Chrome 151.0.7922.109

GPU: ANGLE Metal renderer on Apple M4, WebGL2

Viewport: 1600 by 900 CSS/canvas pixels, device scale factor 1

| Scenario | Result | Receipt |
| --- | --- | --- |
| No candidate | Pass | `grapple-attempt-1` |
| Released before latch | Pass | `grapple-attempt-2` |
| Native blur forced release | Blocked: automated Chrome retained document focus | none, correctly |
| Toggle outbound, one press | Pass | `grapple-attempt-3` |
| Authored occlusion witness | Pass: intended far anchor rejected only as `occluded` | `grapple-attempt-4` |
| Toggle return, one press | Pass | `grapple-attempt-5` |

The harness entered through the real UI, changed accessibility through the UI,
sent production keyboard events, and recorded eight Space presses. It called no
teleport, time-step, direct-start, traversal, metric-reset, or state-mutation API.
The route crossed three initial boundaries, visited five unique chunks, and
covered 51.092 world units. Console, page, crash, request, HTTP, external-origin,
and WebSocket error lists were empty.

The blocked blur probe is an instrumentation boundary, not an application pass.
The harness attempted to focus Finder and restored Chrome, but the observed page
never lost focus. It therefore created no synthetic blur event and no false
forced-release receipt.

## Representative repeated-action run

Report: `output/grapple-benchmark/final-slice2a-landing.json`

Status: passed

Mode: headed system Google Chrome 151.0.7922.109

GPU: ANGLE Metal renderer on Apple M4, WebGL2

Viewport: 1600 by 900 CSS/canvas pixels, device scale factor 1

Measured duration: 120,287.227 ms after route completion and warm-up

| Measurement | Result |
| --- | --- |
| Schedule | One deliberate early-release recovery; 10 outbound + return pairs |
| Receipts | 21 expected, 21 new, 0 unexpected; all completed |
| Receipt frame evidence | 250.2 ms minimum literal prehistory; exactly 30 settled frames each; 1,900 unique post-press intervals; 0 duplicate frames |
| Action frame timing | 16.7 ms p50; 18.5 ms p95; 18.7 ms p99; 18.8 ms max; 0 intervals above 25/33/50 ms |
| Target query | 0.10 ms p50; 0.20 ms p95; 9.20 ms bounded retained maximum |
| Full grapple update | 0.10 ms p50; 0.30 ms p95; 9.50 ms bounded retained maximum |
| Final rolling frame window | 59.49 FPS; 16.7 ms p50; 18.4 ms p95; 18.7 ms p99; 51.0 ms max |
| Full measured run | 7,095 measured frames; two intervals above 25/33 ms, one above 50 ms; 0 long tasks |
| Renderer | 45 calls; 12,076 triangles; 65 geometries; 1 texture; 11 programs |
| Scene | 90 objects; 73 meshes; 3 InstancedMesh nodes; 16 used instances at final settlement; 4 unique live materials |
| Grapple batches | 24 maximum tether instances; capacity 24; one tether pool; anchor/landing batch uses 16 final instances without a new mesh or material |
| Collision | 5 walk cells/query; 60,965 total queries; 8.593 queries/measured frame; 0.10 ms p95 |
| Streaming | 25 active / 49 desired / 49 resident; queue/build/complete settled to 0; 0 visible missing terrain |
| Build/commit timing | 340.5 ms worst worker build off main thread; 2.5 ms worst main-thread geometry commit |
| Browser/runtime errors | 0 console, page, crash, request, HTTP, external-origin, WebSocket, continuity, focus, or visibility failures |

The final rolling maximum includes a 51.0 ms interval. It is disclosed,
but it does not fail the defined action gate: every production press-through-
settlement window stayed at or below 18.8 ms and the browser recorded no long
task. The prior autoplay benchmark report that exposed a cold audio-context spike
is retained under ignored output; the authority run entered through the real UI
and did not insert or exclude a sacrificial action.

## Action architecture

~~~text
Input.sample() -- one consumed edge --> PlayerActionController (60 Hz authority)
                                      | Grounded / Seeking / Firing / Pulling
                                      | Landing / Falling / Recovering
                                      v
pure resident anchor index --> target selection --> fixed cable/pull samples
           |                       |                    |
           |                       +--> voxel sweeps ---+
           +--> stable route facts / digest             |
                                                        v
ProductionPlayerMotor <-------------------------- one position writer
        |
        +--> WorldView streaming / camera / batched presentation
        +--> GrappleReceiptLedger / PerfMonitor / render_game_to_text
~~~

- Route, anchor, pad, blocker, and recovery truth are plain data independent of
  Three.js objects. Resident object views are disposable.
- `GrappleResidentEvidenceCache` invalidates only when the resident anchor
  evidence revision changes. Immutable voxel and heightfield caches memoize exact
  stable queries; they do not alter selection, trajectory, or collision answers.
- Grounded and Seeking perform one post-move target query. Firing and Pulling lock
  immutable target/socket/landing truth and do not recompute dynamic selection.
- A receipt opens only on a real production Grounded-to-Seeking edge. It retains
  input source/edges, considered anchors and closed rejection reasons, locked
  descriptor digests, phase stamps, cable/player sweep counts, latch/landing
  chunk snapshots, live anchor integrity, final position/failure, literal 250 ms
  prehistory, and a 30-render-frame settled tail.
- The cable uses one fixed-capacity `InstancedMesh` of at most 24 strict cuboids.
  Socket brackets and landing punctuation share one existing geometry/material
  batch, with 16 instances used at final settlement. Chips remain pooled. There
  is no per-action tether construction, added landing mesh, or per-anchor material
  allocation.
- Local Web Audio is unlocked by the real entry click. It is optional and muted
  by user setting; no network audio or external runtime call exists.

## Foundation retained from Slice 0/1

- World truth remains stable seed plus integer world/chunk coordinates.
- Each chunk remains merged exposed-face `BufferGeometry` using shared
  palette-role materials; no object/material exists per terrain voxel.
- The 21 by 21 finite footprint remains larger than the camera/traversal envelope
  while live cost stays bounded to 25 visible / 49 resident chunks.
- Collision remains a deterministic height/occupancy model simpler than render
  geometry. Slice 2A adds supported-contact and voxel-sweep truth without turning
  scene objects into collision authority.
- AgentVille contributes only audited visual relationships: strict cuboids, face
  values, matte materials, warm/cool light, and voxel feedback. No farm, Skill
  Forge, curriculum, work-order, fixed-grid architecture, source, or MEGAVOX asset
  was copied.

## Captures

The accepted Slice 0/1 captures remain:

- `public/captures/ardent-isle-start-1600x900.png`
- `public/captures/ardent-isle-cinder-crown-1600x900.png`
- `public/captures/ardent-isle-upper-court-1600x900.png`

The selected Slice 2A captures are:

- `public/captures/ardent-isle-retrieval-span-ready-1600x900.png`
- `public/captures/ardent-isle-retrieval-span-action-1600x900.png`
- `public/captures/ardent-isle-retrieval-span-landed-1600x900.png`

All three are exactly 1600 by 900 and were visually inspected at full size. They
show truthful staging, in-flight action, and landed states; they do not convert
the fresh critic's legibility failure into a pass.

## Honest residual gates

The keyboard implementation and repeated-action authority are complete, but the
slice is not marked 100 percent or universally closed:

1. Fresh closure criticism fails on uncoached route/action legibility; Tunic won
   the blind comparison. This remains a known quality gap, not a pending verdict.
2. Native blur forced release needs a focus environment that actually transfers
   document focus away from Chrome.
3. Physical-controller play needs real controller hardware.

Preserve the failed critic verdict and its single dominant gap. The branch is
cleanly checkpointed and remains local-only. Do not broaden the slice or push
without owner approval.
