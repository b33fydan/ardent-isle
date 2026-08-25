# Ardent Isle Slice 0/1 + Slice 2A + Slice 2B + Slice 3A Gate 0 handoff

Updated: 2026-08-24 21:40 EDT

Repository: https://github.com/b33fydan/ardent-isle

Canonical working tree: `/Volumes/beefybackup/ardent-isle`

Isolated Slice 3A worktree: `/private/tmp/ardent-isle-slice3a`

Branch: `codex/archive-first-night-proof`

Branch base: `9a6659e` (completed Slice 2B handoff)

Slice 2B contract checkpoints: `7f69a95`, `50f2b7e`

Slice 2B source checkpoint: `ae8878d` (`feat: close grounded combat integration`)

Slice 2B evidence checkpoint / current HEAD: `f4670aa`
(`test: prove grounded combat authority`)

Documentation closure commit: current handoff commit

Slice 3A Gate 0 source: working-tree implementation pending owner direction

Push status: local-only and unpushed; pushing is not authorized

## Slice 3A Gate 0 outcome

The owner approved the bounded First Return / Beacon Night proof and added one
direct-play defect: ordinary walking made the view feel as if it slid slightly
relative to the Wayfarer. That walking-camera defect is fixed and verified.
Ordinary Grounded exploration now shares the player's render interpolation,
uses direct player-relative composition with no velocity tail, and follows a
continuous major-landmark curve. Grapple, combat, and non-Grounded actions retain
their completed Slice 2A/2B world-space follow, with one exact eight-update
handoff back to exploration.

Fresh headed Chrome 151 / Apple M4 Metal acceptance at exact 1600 by 900 passed
both normal and OS-seeded reduced-motion contexts. Across 721 samples there were
zero shared-alpha failures, zero lateral error or sawtooth reversals, zero
rebound/creep in four post-stop windows, and 0 by 0 pixels of movement in both
final 24-frame windows. Six exact captures were generated and representative
walking frames were inspected.

Gate 0 nevertheless returns **FAIL**. A valid fresh critic used only the live
surface and production controls in a clean exact-size browser, held Space through
the Retrieval Span, reached The Unanswered Court, and engaged the Watcher. At
close range the player, Watcher, and ward feedback still merge enough that hit
versus miss and the damage source cannot be attributed reliably. The critic's
exact frame was inspected after the judgment and confirms that composite gap.

Per the approved stop rule, no Ward Ember, Archive Threshold, Grounding Beacon,
dusk, First Night, or Ash Prowler source was added. Static checks pass 320/320,
the production build passes, and the final-source combat smoke again crosses
four boundaries, completes the Span, ward interrupt, J/J chain, separate
no-interrupt defeat, owner/page persistence, and return/outbound traversal with
empty browser/runtime error arrays. Physical-controller play remains blocked by
absent hardware. Nothing is pushed.

## Outcome

The accepted Slice 0/1 world and Slice 2A fixed-anchor traversal now carry one
bounded grounded-combat proof. From fresh spawn, the player can follow the Gate
road, cross the Retrieval Span, enter The Unanswered Court, read one grounded
strict-voxel foe, dodge a close strike, land a two-step primary chain, grapple a
raised ward to cancel a later telegraph without pulling either body, take sourced
damage, recover after zero health, defeat the enemy, unload/reload its owner
chunk, reload the page, and return through the original traversal fixture.

The Cinder Court is plain owned world data in chunk `-3:-3`, digest
`cinder-court-v1:a015d63f`, and changes zero terrain cells. Player action remains
single-authority. The enemy uses deterministic phases and one contact sample per
attack sequence. Persistent defeat is keyed by stable encounter ID and digest.

This is not a complete combat or survival game. A second enemy, waves, boss,
ranged combat, equipment, lock-on, stamina, parry, block, jump, aerial combat,
enemy pulling, loot, XP, Tokens, gathering, crafting, construction,
Hallucinations, Drift, day/night, Generation progression, interiors, and other
regions remain absent.

No art, geometry, audio, name, text, or asset was copied from Tunic. Tunic remains
a quality reference only. AgentVille remains audited visual reference only; its
architecture and local MEGAVOX material were not transferred.

## Run

~~~sh
cd /private/tmp/ardent-isle-slice3a
COPYFILE_DISABLE=1 npm ci
npm run dev -- --port 5176
~~~

Current handoff surfaces:

- Game: http://127.0.0.1:5176/
- Live build record: http://127.0.0.1:5176/progress.html
- Progress data: http://127.0.0.1:5176/progress.json

The default Vite port remains 5173 when `--port` is omitted.

Keyboard controls are WASD/arrows to move, Space to grapple, J for primary, K
for dodge, and F for fullscreen. Gamepad mapping is left stick/D-pad, R2
grapple, X primary, and B dodge. The in-game accessibility card exposes
Hold/Toggle grapple, reduced camera motion, and mute.

## Validation

~~~sh
COPYFILE_DISABLE=1 npm ci
npm ls --all
npm run check
npm run build
npm run smoke:input
ARDENT_URL='http://127.0.0.1:5176/?debug=1' npm run acceptance:camera
ARDENT_URL='http://127.0.0.1:5176/?debug=1' npm run acceptance:combat
ARDENT_URL='http://127.0.0.1:5176/?debug=1' npm run benchmark:combat
npm ls --omit=dev --all
git diff --check
find . -name '._*' -not -path './node_modules/*' -not -path './.git/*'
~~~

Generated reports, traces, and rejected captures remain under ignored `output/`.
Only the three explicitly selected, visually inspected, exact 1600 by 900 Slice
2B captures under `public/captures/` enter source control.

## Evidence ledger

| Gate | Result | Evidence |
| --- | --- | --- |
| Slice 0/1 + 2A foundation | Pass | Stable seed/chunk truth, worker streaming, shared voxel style, heightfield collision, fixed anchors, outbound/return grapple, release/fall/recovery, accessibility, and prior receipts remain integrated. |
| Focused source checks | Pass | 305 focused tests and the production TypeScript/Vite build pass on the post-readability source; the final handoff gate will rerun them after documentation. |
| Player/action ownership | Pass | One 60 Hz `PlayerActionController` owns movement, attack, dodge, Hitstun, grapple, fall, and recovery. Enemy/view/audio/camera code cannot write player motion. |
| Combat input and timing | Pass | Three-update J/X and K/B buffers, 5/4/8 + 4/4/10 chain timing, 20-update swept dodge, and inclusive invulnerability updates 2–9 are pinned in tests and production receipts. |
| Cinder Court truth | Pass | One zero-terrain-edit definition, one owner chunk `-3:-3`, digest `cinder-court-v1:a015d63f`, stable resident evidence, and idempotent lifecycle. |
| Enemy truth | Pass | One three-health deterministic enemy: Dormant, Alert, Approach, Telegraph, Active, Recovery, Staggered, Defeated; contact occurs only on Active update 2 and once per sequence. |
| Ward grapple interrupt | Pass | Production Space selected `fixed-combat-socket` `cinder-court:watcher:ward`, cross-referenced `grapple-attempt-2`, latched after eight cable sweep samples, entered Staggered, dealt no damage, and moved neither body. |
| Damage and recovery | Pass | The fresh smoke recorded three sourced 3→2→1→0 hits, a 27-update recovery, exact court reset `(-31.5,8,-25.5)`, restored player/enemy health, and no debug reset. |
| Normal defeat | Pass | A separate fresh no-interrupt session recorded an invulnerable K dodge, an outside-volume enemy miss, a legal J/J chain, and a final J defeat with no grapple interrupt. |
| Persistence | Pass | The final benchmark preserved Defeated, health zero, terminal transform, persistence status, and equal digest `combat-state-v1:3369b8c2` through same-page owner unload/reload and page reload; the post-reload combat receipt count was zero. |
| Production route and traversal regression | Pass | The smoke crossed four boundaries from fresh spawn; the authority run crossed 21 total, visited nine chunks, completed the return and outbound anchors, and unloaded/reloaded the encounter owner. |
| Repeated combat authority | Pass | 153.081-second headed Metal run: ten production resets, 53 enemy attacks, 11 dodges/invulnerable contacts, 11 J/J chains, ten interrupts, 30 sourced hits, and a final normal defeat. |
| Combat action performance | Pass | Completed receipt: 18.2 ms p95, 18.7 ms max, zero frames above 25/33/50 ms, 0.20/0.20/0.30/0.20 ms target/grapple/action/encounter p95. |
| Whole-frame performance | Pass | Chrome 151 / Apple M4 Metal: 60.021 final rolling FPS, 18.3 ms p95, 18.7 ms rolling max. The cumulative pre-reload counters disclose 8/7/7 intervals above 25/33/50 ms and one long task; the combat receipt separately retained zero frames above 25 ms. |
| Combat-court resources | Pass | 45 calls, 11,898 triangles, 91 objects, four instanced meshes, 33 used instances, four materials, 25/49/49 active/desired/resident chunks, queue zero, missing terrain zero. |
| Enemy presentation architecture | Pass | One fixed-capacity 20-instance enemy batch; source probe found one InstancedMesh construction and no separate Object3D/material/geometry constructors. |
| Browser/runtime errors | Pass | Both authority reports contain zero console, page, crash, request, HTTP, external-origin, or WebSocket failures; benchmark continuity/focus/missing-terrain lists are empty. |
| Final Slice 2B captures | Pass | Refreshed approach, interrupt, and defeat frames are selected, visually inspected, RGB, and exactly 1600 by 900. The interrupt has an honest running-build taut-latch manifest. |
| Fresh Slice 2B critics | Fail | Both fresh reviews returned FAIL. After one bounded readability repair, the route and K dodge read, but close-range hit, damage-source, and ward-interrupt outcomes still did not. Exactly one dominant gap remains: combat silhouette separation from the Crown monument and foreground at engagement distance. |
| Physical controller | Blocked | No controller was present. Synthetic gamepad tests prove mappings, not physical feel/parity. |
| Git/source closure | Pass | Source/integration is checkpointed at `ae8878d` and evidence/captures at `f4670aa`. This documentation closure is recorded in the current handoff commit. Nothing has been pushed. |

## Running-build acceptance

Report: `output/playwright/slice2b-live-smoke/report.json`

Capture manifest: `output/playwright/slice2b-live-smoke/capture-manifest.json`

Status: passed

Wall duration: 127.499 seconds

Mode: fresh headed system Google Chrome 151.0.7922.109

GPU: ANGLE Metal renderer on Apple M4, WebGL2

Viewport: 1600 by 900 CSS/canvas pixels, device scale factor 1

| Scenario | Result |
| --- | --- |
| Fresh spawn → Gate → Span → court | Pass; four production-key chunk crossings and a traversal grapple |
| Failure/reset | Pass; three visible sourced hits, zero health, recovery, exact reset point |
| Ward interrupt | Pass; eligible Telegraph socket → Seeking/Firing → one interrupt → Staggered, no pull/damage |
| J/J chain and defeat | Pass; both steps damaged once and final J persisted Defeated |
| Owner unload/reload | Pass; same defeat digest and semantic state |
| Page reload | Pass; same defeat digest and semantic state |
| Return/outbound traversal | Pass; inherited fixed anchors completed after defeat |
| Separate normal session | Pass; invulnerable K dodge, outside-volume miss, J/J chain, no-interrupt final J defeat |

The harness used real UI entry and production keyboard events. It called no
teleport, synthetic time, direct state mutation, synthetic DOM event, or debug
gameplay action. All nine text/instrumentation parity checks passed.

The refreshed capture-bearing smoke is semantic/visual evidence, not the
performance authority. The separate screenshot-free benchmark below retains
the same action truths and owns the performance gate.

The refreshed interrupt capture manifest records production Space input, the
selected `fixed-combat-socket` `cinder-court:watcher:ward`, socket digest
`combat-socket-v1:3e5c4094`, tether phase `taut`, `Staggered` update zero, exact
1600 by 900 RGB output, and 4.632 ms passive image/state correlation. The
resulting grapple receipt is `grapple-attempt-2`. This instrumentation proves
the frame's state correlation; the critic result below remains the authority on
whether that outcome reads without instrumentation.

## Representative repeated-combat run

Report: `output/playwright/slice2b-benchmark/report.json`

Status: passed

Mode: headed system Google Chrome 151.0.7922.109

GPU: ANGLE Metal renderer on Apple M4, WebGL2

Viewport: 1600 by 900 CSS/canvas pixels, device scale factor 1

Measured duration: 153,081.339 ms after route completion and prewarm

Pre-page-reload measured duration: 147,633.198 ms

| Measurement | Result |
| --- | --- |
| Schedule | 10 recovery/reset cycles plus final normal no-interrupt defeat |
| Enemy attacks | 53 unique attack sequences |
| Dodge | 11 K edges; 11 invulnerable contacts; health remained three on those contacts |
| Primary | 23 J edges; 11 exact two-step chains |
| Ward interrupt | 10 Space edges; 10 interrupts; 10 grapple cross-references; zero body displacement/damage |
| Failure/reset | 30 sourced damaging contacts; 10 production zero-health resets; 0 debug resets |
| Combat receipt | One completed defeat receipt, 252.8 ms literal prehistory, exactly 30 settled frames |
| Receipt frame timing | 16.7 ms p50; 18.2 ms p95; 18.6 ms p99; 18.7 ms max; 0 above 25/33/50 ms |
| Final rolling window | 60.021 FPS; 16.7 ms p50; 18.3 ms p95; 18.5 ms p99; 18.7 ms max |
| Full measured run | 8,764 pre-reload measured frames; 8/7/7 intervals above 25/33/50 ms; one long task |
| CPU p95 | 0.10 ms collision; 0.20 target; 0.20 grapple; 0.30 player action; 0.20 encounter; 1.10 render submit |
| Renderer at court | 45 calls; 11,898 triangles; 66 geometries; 1 texture; 9 programs |
| Scene at court | 91 objects; 74 meshes; 4 InstancedMesh nodes; 33 used instances; 4 materials |
| Streaming | 25 active / 49 desired / 49 resident; queue zero; missing visible zero; 21 crossings; 9 unique chunks |
| Transition/grapple receipts | 21 transitions = 13 completed + 8 linked superseded, 0 cancelled, no active receipt or issue; 13/13 grapple receipts completed, including return/outbound attempts 12/13 |
| Owner/page persistence | Defeat digest `combat-state-v1:3369b8c2`; owner and page semantic equality true; post-page-reload combat receipt count 0 |
| Browser/runtime errors | All recorded error/failure arrays empty |

The cumulative pre-reload counters disclose eight intervals above 25 ms, seven
above 33/50 ms, and one long task; the completed combat receipt still contains
zero frames above 25 ms. They are not erased or reclassified. After page reload,
the spawn sample measured 43 calls and 13,928
triangles—below the 15,000 absolute budget but above the court-preferred 12,676;
the combat-court sample remains the representative Slice 2B resource gate.

## Action architecture

~~~text
Input.sample()
    |
    +--> encounter.planThreat() ---------------------------+
    |                                                      |
    v                                                      v
PlayerActionController (only player writer) --> closed combat intents
    |                                                      |
    v                                                      v
ProductionPlayerMotor                         encounter.commit() once
    |                                                      |
    +---------------------- immutable snapshots/events ----+
                                   |
        +--------------------------+---------------------------+
        |              |               |                       |
    WorldView     camera/audio    enemy/tether batches   text/receipts/perf
~~~

- Route, court, anchors, socket, hit volumes, reset, and persistence truth are
  plain data independent of Three.js views.
- The ward target reuses Seeking/Firing and cross-references the grapple ledger;
  it never enters Pulling or Landing.
- The combat ledger is independent of grapple and transition ledgers. It retains
  production edges, phases, hits, resets, socket truth, persistence, resources,
  literal prehistory, and exact settlement.
- Local audio and bounded camera feedback consume events only. Accessibility
  settings remain authoritative and gameplay-independent.

## Captures

The selected Slice 2B captures are:

- `public/captures/ardent-isle-cinder-court-approach-1600x900.png`
- `public/captures/ardent-isle-cinder-court-interrupt-1600x900.png`
- `public/captures/ardent-isle-cinder-court-defeat-1600x900.png`

All three are exact 1600 by 900 RGB PNGs and were visually inspected at full
size. They show the far-pad destination, a truthful ward-interrupt latch, and
defeated court while retaining the return route. Capture truth does not override
the failed qualitative readability verdict. The six earlier accepted Slice 0/1
and Slice 2A captures remain source-controlled historical evidence.

## Fresh whole-slice criticism

First review: `output/review/critic-slice2b-final/review.md`

Post-repair review: `output/review/critic-slice2b-readability-final/REPORT.md`

The first fresh critic reached the Span and court, read one orange enemy tell,
and found K's displacement distinct. The review still returned **FAIL** because
the player, Watcher, ward, weapon, and result poses overlapped one another and
the Crown geometry, so hit, damage, and interrupt outcomes were not attributable.

One bounded presentation-only repair strengthened value bands, weapon/ward
separation, player attack and Hitstun poses, enemy damage flash, the combat-only
cable, the interrupt latch, and pooled event chips. It did not alter targeting,
hit truth, damage, timing, persistence, world data, traversal, camera ownership,
or audio authority.

The second fresh uncoached critic passed the Gate-to-Span route, found the
on-world grapple prompt, reached the court, saw the Watcher as the destination,
and again found K's displacement and trail readable. It nevertheless returned
**FAIL**: at contact distance the player, enemy tell/ward/strike/result, ochre
road, monument, pale foreground block, and canopy still merged. The critic could
not reliably distinguish hit from miss, attribute the damaging beat/source, or
read latch/cancel/stagger/opening as distinct beats. Browser diagnostics checked
after the judgment contained zero console, page, or failed-request errors.

Exactly one dominant gap remains: **combat silhouette separation in the actual
court camera composite at engagement distance**. This one gap accounts for the
failed prediction, attribution, and voluntary-repeat truths. The repair loop is
stopped here so the owner can test the bounded slice before any wider visual or
camera redesign.

## Honest residual gates

Static, production-key smoke, repeated combat, performance, persistence,
traversal regression, and capture gates pass. Qualitative closure does not:

1. Both fresh critics failed on the same remaining combat-silhouette gap stated
   above. No further redesign is included in this bounded handoff.
2. Physical-controller play is blocked because no hardware was present. Do not
   replace it with synthetic gamepad evidence.
3. Source and evidence are locally checkpointed through `f4670aa`. This
   documentation closure is recorded in the current handoff commit. Nothing is
   pushed.

The inherited Slice 2A critic failure on uncoached route/action legibility and
native-blur focus-transfer block remain historical facts. The branch is local-
only and unpushed. Do not broaden the slice or push without owner approval.
