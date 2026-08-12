# Slice 2A — Player and fixed-anchor grapple proof

Status: implementation-ready specification; implementation is not yet authorized

Authority: this document narrows the broader Slice 2 entry in `docs/PRODUCT_SPEC.md`.
Where they differ for the next implementation checkpoint, this document wins.

Approval shorthand: if the owner approves this contract and says to begin,
that authorizes only the implementation sequence and bounded Slice 2A scope
below. Pushing, starting Slice 2B, or broadening later systems still requires
separate approval.

## 1. Proof question

Can Ardent Isle make one deterministic fixed-anchor grapple feel so clear,
tactile, and desirable that crossing the same authored span repeatedly is fun?

This is not the combat slice. It is the player-action foundation on which combat,
retrieval, puzzles, construction, and Grounding may later depend. If this verb is
not excellent in isolation, adding enemies or resources would hide the problem
rather than solve it.

The shipped Slice 0/1 world, batching, lighting, palette, camera axis, streaming,
state ownership, and performance instrumentation remain the foundation.

## 2. Scope decision

The original vision grouped production movement, attack, dodge, and grapple into
one Slice 2. That bundle is too broad for the project's highest-risk mechanic.
Slice 2 is therefore split:

- **Slice 2A, specified here:** production ground movement, fixed-anchor
  grapple traversal, one authored traversal fixture, fall/recovery, camera,
  tactile presentation, action receipts, and keyboard/controller proof.
- **Slice 2B, contingent:** attack, dodge, enemies, hurtboxes, damage, grapple-
  combat, and combat targeting. It requires a separate contract after 2A passes.

The grapple is unlimited in 2A. Tokens, cooldown upgrades, temporary return
lines, swinging, objects, enemies, resources, and suspicious geometry do not
exist in this proof.

### Top two technical risks

1. **Target truth can be deterministic and still feel untrustworthy.** The
   selected anchor, visible cue, action edge, and eventual landing must agree in
   the same moment under keyboard, controller, occlusion, and chunk churn.
2. **Pull motion can feel good in isolation and fail as an integrated world
   action.** Collision sweeps, falling, camera composition, streaming ownership,
   and render submission must remain one coherent fixed-step event with no
   tunneling, position double-write, hidden hitch, or unexplained correction.

### Independently judgeable pieces

| Piece | Artifact that can pass or fail alone | Primary judge |
| --- | --- | --- |
| Input edges | Fixed-step keyboard/controller action snapshots | Automated tests |
| Action authority | Closed state graph with one position writer | Automated tests |
| Target truth | Pure candidate/rejection/score query | Automated tests + debug text |
| Pre-commit read | Eligible/invalid socket cue before firing | Fresh visual/play critic |
| Cable flight | Locked target, cancel, and latch timing | Automated tests + play critic |
| Pull motion | Fixed curve, collision sweep, release derivative | Automated tests + feel critic |
| Failure/recovery | Ground release, airborne release, fall, safe restore | Automated tests + fresh player |
| Retrieval Span | One readable outbound/return cross-chunk fixture | Route critic |
| Camera/occlusion | Player, socket, and landing remain readable | 1600 × 900 visual critic |
| Tactile feedback | Pose, chips, sound, and optional haptics agree | Feel critic |
| Streaming/state | Stable anchor ownership, digests, and revisit | Runtime receipts |
| Performance | Action-local and global frame/render budgets | Headed Metal benchmark |
| Whole slice | Gate → Span → Crown coherence and desire to repeat | Fresh whole-slice critic |

No piece may borrow combat, loot, progression, or narrative reward to mask a
failure. A builder may work on one row at a time; the inspecting critic receives
the running artifact and acceptance contract, not the builder's summary.

## 3. Player promise

The player should be able to say:

> I saw what the grapple wanted, chose it, felt it catch, and understood exactly
> why I landed or failed.

The world may later become unreliable. The controller never does.

The proof must establish five qualities:

1. **Immediate intent:** an eligible anchor responds within one rendered frame.
2. **Pre-commit truth:** validity is visible and audible before the cable fires.
3. **Deterministic selection:** position plus world-space aim selects the same
   anchor regardless of camera composition, frame rate, or chunk load order.
4. **Controlled motion:** pull motion follows an authored deterministic curve,
   not a free rope simulation.
5. **Honest failure:** obstruction, release, invalid landing, and falling each
   have a distinct reason and recovery path.

## 4. Controls

### Keyboard

- Move: `WASD` or arrow keys.
- Grapple: hold `Space`.
- Fullscreen: `F`, unchanged.
- Grapple aim: current movement direction while a movement key is held;
  otherwise the Wayfarer's last stable facing direction.

### Controller

- Move: left stick or D-pad.
- Grapple: hold right trigger / `R2`.
- Grapple aim: right stick above the deadzone; otherwise left-stick direction;
  otherwise the Wayfarer's last stable facing direction.

### Hold interaction

One held action owns the full verb:

1. Press and hold to seek and preview.
2. A valid candidate must remain the winner for three fixed updates.
3. The cable fires automatically while the action remains held.
4. Continue holding to complete the pull.
5. Release before or during cable flight to cancel.
6. Release during pull to detach into grounded movement or falling, according
   to the actual support beneath the player.

There is no separate lock-on button and no mouse-only advantage. An optional
accessibility setting may convert hold/release into press-to-attach,
press-to-release, but it must drive the same state machine and target query.

All press and release edges are buffered until one fixed update consumes them.
Browser key repeat may not create or refresh an action edge. Blur, pause, input
disable, and controller disconnect release the grapple safely.

## 5. Coordinate and aim truth

Aim is a normalized XZ world vector. It is never derived from a Three.js mesh
raycast and the target query receives no camera object.

Keyboard and screen-aligned stick directions use the shipped fixed world basis:

~~~text
worldX = (screenX - screenY) / sqrt(2)
worldZ = (-screenX - screenY) / sqrt(2)
~~~

Right-stick input uses the same conversion. If the camera later changes its
framing, lift, damping, or orthographic span, equivalent player position and
world aim still resolve to the same anchor.

Aim values smaller than `0.35` are deadzoned. The last facing changes only from
meaningful ground movement, never from camera motion, visual recoil, or a failed
grapple.

## 6. Player action state machine

The fixed simulation rate remains 60 Hz. One discriminated state owns movement
authority; the motor and grapple controller may not both write the player
position during the same update.

~~~mermaid
stateDiagram-v2
  [*] --> Grounded
  Grounded --> Seeking: grapple pressed
  Seeking --> Grounded: released or no longer requested
  Seeking --> Firing: same valid target for 3 fixed updates
  Firing --> Grounded: released before latch
  Firing --> Pulling: cable reaches valid socket
  Firing --> Grounded: socket invalidated or obstructed
  Pulling --> Landing: arrival volume reached
  Pulling --> Grounded: released with safe support
  Pulling --> Falling: released without support or path interrupted
  Landing --> Grounded: 6 fixed updates
  Grounded --> Falling: unsupported ledge transition
  Falling --> Grounded: safe floor contact
  Falling --> Recovering: recovery volume or timeout
  Recovering --> Grounded: safe point restored
~~~

### Grounded

- Preserve the proven baseline: speed `6.1`, acceleration `42`, deceleration
  `52`, player radius `0.34`, maximum step up `1`, ordinary maximum drop `2`.
- These are baseline candidate values, not permission to rewrite the feel.
- Eight-direction input remains normalized.
- Ground motion uses sweep/collision resolution and never tunnels through a
  blocker at a fixed 60 Hz update.

### Seeking

- An eligible winning target highlights within the next rendered frame.
- Ground movement remains at `60%` speed so keyboard aim can be adjusted without
  making the Wayfarer stationary or allowing full-speed edge rushing.
- Candidate identity must remain unchanged for three fixed updates before fire.
- An invalid hold emits at most one quiet invalid cue after `150 ms`; it does
  not create a cooldown.

### Firing

- Target identity and the launch snapshot are locked.
- Ground velocity brakes toward zero at `65 world units/s²`.
- The cable head travels at `72 world units/s` along the socket line.
- Release retracts the cable and returns control without moving the player.
- A newly blocked line, unloaded target fact, or invalid landing cancels with an
  explicit reason; it never retargets after firing.

### Pulling

- Move input is sampled for interface continuity but does not steer the curve.
- Grapple motion is deterministic from the latched start, socket, landing, and
  fixed-update index.
- Player collision sweeps every proposed segment. The cable may not carry the
  player through terrain or a solid authored block.

### Landing

- Arrival holds a six-update compression/recovery pose.
- The player finishes on the anchor's declared safe landing point, resolved
  against current world collision.
- Bounded exit momentum may continue in the pull direction, capped at `4.5`;
  it may not push the player through a blocker or off the pad before control
  returns.

### Falling and recovery

- Slice 2A adds falling only because release over a traversal gap must have
  honest consequences. It does not add jumping.
- Candidate gravity is `28 world units/s²`; terminal downward speed is `18`.
- Horizontal release velocity is capped at `8.5` and receives deterministic
  drag.
- Safe floor contact returns to Grounded.
- Entering an authored recovery volume, falling for more than `1.2 seconds`, or
  descending below its floor threshold enters Recovering.
- Recovery lasts `0.45 seconds`, returns to the most recent safe point, clears
  velocity and grapple state, and adds no health/resource penalty in this slice.
- A safe point is recorded only after 12 contiguous grounded updates with clear
  center and radius probes outside a recovery volume.

## 7. Anchor world data

Grapple anchors are world facts, not scene nodes. Their IDs and transforms must
be stable across chunk generation, unload/reload, worker order, and save/load.

~~~ts
interface GrappleAnchorDefinition {
  readonly id: string;
  readonly routeId: string;
  readonly socket: Readonly<{ x: number; y: number; z: number }>;
  readonly landing: Readonly<{ x: number; y: number; z: number }>;
  readonly ownerChunk: ChunkCoord;
  readonly maxRange: number;
  readonly priority: number;
  readonly enabled: boolean;
}
~~~

Required contracts:

- Ownership follows the socket coordinate and is unique.
- A chunk descriptor contains only anchors it owns; halo or render sampling may
  reveal their cuboids across a seam without duplicating the anchor fact.
- The socket is non-solid targeting data with a strict-cuboid visual bracket.
- The landing is a separate collision-verified position; pulling to a visible
  socket with no valid landing is prohibited.
- Static anchor facts require no new save schema. Runtime state references IDs,
  never Three.js objects.
- A live resident anchor index is derived from descriptors and checked for
  duplicate IDs and transform mismatches like landmark metadata.

Anchor brackets are built from axis-aligned cuboids and merged into their chunk
geometry. The current candidate uses one reusable overlay; the implementation
must not allocate one material or one live Object3D per anchor.

## 8. Deterministic target selection

The pure query is conceptually:

~~~ts
selectGrappleAnchor({ playerChest, aimWorld, anchors, occupancy }): GrappleSelection
~~~

It has no renderer, camera, scene, frame time, or mutable node input.

An anchor is eligible only when all conditions pass:

- enabled;
- horizontal/3D distance between `2.25` and its `maxRange`, capped at `12`;
- world-aim dot product at least `cos(50°)`;
- socket is no more than `8` units above or `3` below the player chest;
- voxel line of sight is clear;
- declared landing passes center plus four radius clearance probes;
- socket and landing world facts are resident and share the expected digest.

Line of sight samples the segment from player chest to socket at no more than
`0.25` world-unit intervals. It ignores the launch cell and the target's own
non-solid bracket, and rejects any other solid terrain, feature, or landmark
voxel.

Eligible candidates are ordered lexicographically by:

1. negative `round(dot * 10_000)` — closest to intended aim wins;
2. `round(distanceSquared * 100)` — then nearest;
3. authored numeric priority — then explicit route preference;
4. stable anchor ID — final deterministic tie-break.

The result includes every rejection reason for debug receipts, but only one
candidate is shown to the player. Target selection never cycles because a
different camera frame happened to expose another mesh.

## 9. Pull trajectory

This proof is a controlled retrieval curve, not a pendulum or rope solver.

Let `P0` be the latched player position, `L` the declared landing, `d` the 3D
distance, and `u` normalized fixed-step time.

~~~text
duration = clamp(0.34 + d * 0.045, 0.48, 0.88)
horizontalProgress = 1 - (1 - u)^2
arcHeight = min(1.75, 0.35 + d * 0.12)
Y = lerp(P0.y, L.y, horizontalProgress) + sin(pi * u) * arcHeight
XZ = lerp(P0.xz, L.xz, horizontalProgress)
~~~

The implementation samples this curve only at fixed updates and sweeps from the
previous point to the proposed point in substeps no longer than `0.20` units.
Equivalent inputs must produce byte-equivalent receipt samples after rounding
to the documented precision.

Release velocity is the bounded derivative of the same curve at the release
step. Arrival, interruption, or recovery may not depend on render interpolation.

The baseline values may be tuned only within these bands during the focused
polish loop:

| Variable | Baseline | Allowed band |
| --- | ---: | ---: |
| Maximum range | 12.0 | 10.5–12.5 |
| Aim half-angle | 50° | 42–58° |
| Stable candidate updates | 3 | 2–4 |
| Cable speed | 72 | 60–90 |
| Pull duration minimum | 0.48 s | 0.40–0.55 s |
| Pull duration maximum | 0.88 s | 0.75–0.95 s |
| Arc height cap | 1.75 | 1.25–2.25 |
| Landing lock | 6 updates | 4–8 updates |

One tuning variable changes per iteration. Every accepted change is recorded in
`progress.md` with its observed effect; unexplained multi-variable feel sweeps
are rejected.

## 10. Authored proof route: The Retrieval Span

Add one distinct strict-voxel traversal fixture on the existing southwest road
between the Weeping Gate and Cinder Crown. It must not become a combat arena,
floating board, or separate test room.

Authoring intent:

- near staging pad around world `(-20, 6, -15)`;
- far staging pad around world `(-26, 7, -19)`;
- far socket around world `(-27, 11, -20)`;
- return socket around world `(-19, 9, -14)`;
- the direct marked span crosses the X chunk seam between chunks `-2:-2` and
  `-3:-2`;
- one diagonal cut makes the marked direct route impossible for the ordinary
  `0.34`-radius ground motor while leaving both staging pads readable;
- two authored recovery volumes cover the failed direct crossing;
- a long walk-around may remain so the world never traps the player.

Exact final cells and socket/landing coordinates must be pinned in tests before
the first implementation checkpoint. They may move by at most two cells during
preflight to avoid an existing solid or camera occlusion; any move updates this
section and the route digest before tuning begins.

The route must prove:

- outbound and return traversal;
- selection between two visible anchors by world aim;
- pull across a live chunk boundary;
- release over safe ground;
- deliberate early release into fall/recovery;
- no streaming hole, duplicate bracket, landing drift, or world-edge view.

The player receives one restrained first-use prompt: `HOLD SPACE / R2 TO
RETRIEVE`. It disappears after the first successful latch and is not a teaching
UI system.

## 11. Camera contract

- Preserve the fixed 45° yaw, 40° elevation, and orthographic projection.
- Camera rotation and dynamic zoom are prohibited in 2A.
- Seeking eases the focus up to `3.5` world units toward the selected socket.
- Firing and Pulling frame the weighted player/landing midpoint, bounded so the
  Wayfarer remains within the central 60% of the viewport.
- Falling prioritizes the Wayfarer and recovery destination, not the socket.
- Camera focus changes use bounded damping and may not enter target selection.
- A reduce-camera-motion option disables latch impulse and uses the existing
  follow damping without changing gameplay truth.

At every route phase, the player, current socket, and intended landing must fit
inside a 1600 × 900 frame without revealing the finite world edge.

## 12. Strict-voxel presentation

### Tether

- Render the tether as a staircase of small axis-aligned cuboids sampled along
  the cable/curve, never as a smooth cylinder or rotated ribbon.
- Use one fixed-capacity `InstancedMesh`, maximum 24 visible tether voxels.
- Reuse shared geometry and palette-role materials; no per-frame allocation.
- Cable-head, taut, retract, and broken states change instance count/spacing and
  shared role only.

### Wayfarer poses

- Seeking: arm/torso brace and readable head direction.
- Firing: one sharp cuboid extension, no elastic smooth limb.
- Pulling: compressed legs and trailing mantle/pack blocks.
- Landing: six-update squat and small deterministic chip burst.
- Falling/recovery: distinct silhouette that never resembles locomotion.

Existing occlusion cues remain depth-only and must work in every action state.

### Existing primitives to reuse or adapt

- **Reuse:** the cuboid Wayfarer construction, shared palette-role materials,
  directional face-value hierarchy, occlusion-only player cues, deterministic
  chip pool, warm-key/cool-fill lighting, fog, and fixed isometric camera axis.
- **Adapt:** the shared cuboid geometry/instance path into one tether pool; the
  landmark worker metadata pattern into anchor ownership/digest metadata; and
  runtime transition receipts into bounded grapple-attempt receipts.
- **Reference only:** AgentVille's visual craft and Tunic's anticipation,
  readability, motion punctuation, and desire-to-repeat quality bar.
- **Prohibited:** AgentVille farm/teaching/fixed-grid architecture, Tunic art or
  timings, local MEGAVOX assets, smooth rope geometry, or per-anchor scene nodes.

### Anchor cues

- Idle bracket: readable strict-cuboid fork plus restrained ember core.
- Eligible winner: pale/warm pulse plus bracket separation; never color alone.
- Latch: one socket chip burst and one frame of value emphasis.
- Invalid: no false highlight; one hand/reticle contraction and quiet audio cue.

## 13. Audio and haptics

Required local sound events:

- candidate valid;
- invalid hold;
- cable fire;
- latch;
- tension/pull loop;
- release/retract;
- landing;
- fall recovery.

Validity must be audible before commitment. Sounds may be owner-authored local
assets or deterministic Web Audio synthesis; no CDN, service, account, or new
runtime dependency is allowed.

Gamepad vibration is optional enhancement only. Unsupported vibration, muted
audio, or a suspended audio context may not affect state timing or target truth.

## 14. Architecture

Recommended implementation seams:

~~~text
Input actions
  -> PlayerActionController (single state authority)
       -> ProductionPlayerMotor
       -> GrappleTargeting (pure query)
       -> GrappleTrajectory (pure fixed-step samples)
       -> SafeGroundTracker
  -> PlayerView / GrappleView / Audio events
  -> IsoFollowCamera composition only

World descriptors
  -> GrappleAnchorIndex (plain stable facts)
  -> targeting / receipts
  -> chunk render metadata
~~~

Concrete modules may differ, but these boundaries are mandatory:

- target selection and curve sampling are pure and unit-testable;
- live Three.js objects never enter world facts, action state, or receipts;
- only one controller writes player position per fixed update;
- rendering consumes action snapshots and cannot change outcomes;
- anchor ownership/digests follow the existing worker/resident lifecycle;
- recovery and action receipts are serializable plain data.

`DebugPlayerMotor` may be replaced or retained as a narrow base, but the public
production controller must no longer be named or treated as a debug measuring
tool after this slice.

## 15. Runtime text and receipts

`render_game_to_text()` adds only current actionable state:

- action state;
- grounded/falling/recovering;
- facing and grapple aim world vectors;
- held/pressed/released grapple input;
- selected anchor ID, socket, landing, distance, eligibility;
- tether phase and pull progress;
- latest failure reason;
- safe recovery point;
- nearby eligible anchor IDs.

`window.__ARDENT__.getInstrumentation()` adds a bounded grapple ledger. Every
attempt produces a receipt containing:

- attempt ID and fixed-update indices;
- input source and action edges;
- player start/final positions and aim;
- considered anchor IDs and rejection reasons;
- selected ID and deterministic score tuple;
- seeking, fire, latch, pull, release, landing, fall, and recovery timestamps;
- target/landing descriptor digests;
- cable and player sweep sample counts;
- interruption/failure reason;
- frame intervals from 250 ms before press through 30 settled frames;
- active/desired/resident chunk sets at latch and landing;
- duplicate anchor and transform mismatch counts.

Receipts are capped to the latest 32 attempts. A new attempt may not erase the
one currently used by the benchmark.

Failure reasons are a closed union:

~~~text
none | no-aim | no-candidate | out-of-range | outside-cone | occluded |
invalid-landing | target-unavailable | released-before-latch |
released-grounded | released-airborne | path-blocked | recovery-volume |
fall-timeout | input-disabled | input-disconnected
~~~

## 16. Automated acceptance

Focused tests must cover at least:

1. Keyboard tap/hold/release edges survive fixed-update sampling exactly once.
2. Controller deadzones, disconnect, and keyboard/controller parity.
3. Every legal and illegal state transition; one position writer per update.
4. Camera-independent target selection and stable score tie-breaks.
5. Equivalent anchor order, chunk request order, and reload produce the same
   target and anchor digest.
6. Range, cone, vertical, line-of-sight, and landing-clearance rejection.
7. Cable flight never retargets after lock.
8. Pull curve fixed-step samples and derivative are deterministic.
9. Segment sweeps reject terrain/landmark tunneling.
10. Release over support returns Grounded; release over the span enters Falling.
11. Safe floor contact, recovery volume, timeout, and safe-point restoration.
12. Anchor ownership, cross-seam rendering, unload/reload, and no duplicates.
13. Camera framing consumes selection but cannot influence it.
14. Tether pool capacity, shared geometry/materials, and zero stable-state
    allocation growth.
15. Receipt completeness, closed failure reasons, descriptor equality, and
    250-ms/30-settled-frame timing windows.
16. Existing Slice 0/1 generation, camera, style, streaming, input, performance,
    and transition-receipt suites remain green.

Headless curve tests are logic proof only. They are not evidence of tactile feel
or native-browser performance.

## 17. Playable acceptance

Run from a fresh page load at 1600 × 900 DPR 1 through the production input path.

### Keyboard route

- Walk from the Weeping Gate to the Retrieval Span.
- Acquire the far anchor, cross, settle, cross back, and continue toward the
  Cinder Crown.
- Repeat the outbound crossing ten times without a wrong target, landing drift,
  stuck state, or missed release.

### Controller route

- Repeat outbound and return using left/right sticks and right trigger.
- Disconnect during Seeking and during Pulling; both resolve safely and report
  the correct reason.

### Failure route

- Hold with no valid candidate.
- Attempt through an authored obstruction.
- Release before latch.
- Release over the span and recover.
- Disable/blur input in each pre-latch phase.

### Human truth

A fresh player gets only the one-line control prompt. Without coaching, they
must identify the valid anchor, cross once within 60 seconds of reaching the
fixture, understand early-release recovery, and correctly describe why an
occluded attempt failed.

The route is not accepted merely because it is completable. A fresh harsh critic
must play the actual build and answer yes to all four:

- Did I know what would happen before committing?
- Did latch, pull, and landing each have a distinct tactile beat?
- Did failure feel attributable to my choice or visible world truth?
- Would I voluntarily cross again when no reward required it?

### Controller hardware gate

Gamepad unit tests and synthetic browser events prove mappings, not feel.
Before Slice 2A can close, run one observed pass on a physical controller and
record device identity, browser, stick deadzone behavior, R2 press/release,
right-stick target choice, disconnect resolution, optional vibration support,
and the player's qualitative verdict. If no physical controller is available,
this gate is honestly `blocked`; keyboard success cannot waive it.

## 18. Comparative critic loop

For each major wave:

1. The builder changes one bounded quality piece.
2. A fresh critic receives no builder summary and plays the running game.
3. The critic also judges an unlabeled 8–12 second traversal clip against
   official Tunic grapple/traversal media for anticipation, latch clarity,
   motion readability, landing punctuation, and desire to repeat.
4. If Ardent loses its fixed-anchor beat, the critic names one dominant gap.
5. Only that gap returns to the builder.
6. Between waves, a fresh whole-slice reviewer traverses Gate → Span → Crown and
   checks player, camera, streaming, occlusion, audio, and route coherence.

Official comparison media remains ignored and is never committed. Tunic is a
quality reference, not an art, geometry, timing, sound, or naming source.
There is no fixed number of rounds: repeat the bounded builder/critic cycle until
the closure conditions pass or an honest external blocker requires owner input.

Slice 2A may close only when:

- the actual-play critic is unequivocally enthusiastic about the grapple beat;
- the blind comparative critic does not prefer Tunic's clip for the grapple's
  own anticipation/latch/pull/landing readability;
- the whole-slice reviewer finds no integration seam;
- all objective gates below pass.

## 19. Performance gates

Measure headed system Chrome on the development Mac at exactly 1600 × 900,
DPR 1, using the existing 120-second native benchmark plus repeated grapple
attempts.

| Gate | Required result |
| --- | --- |
| Final rolling FPS | at least 58, target 60 |
| Global frame p95 | at most 20 ms |
| Grapple receipt p95 | at most 20 ms |
| Grapple-caused frames above 25 ms | 0 after warm-up |
| Main-thread target query p95 | at most 0.25 ms |
| Main-thread grapple update p95 | at most 0.50 ms |
| Draw calls at proof route | at most 47 |
| Triangles at proof route | at most 16,500 |
| Live scene objects | at most 100 |
| Unique live materials | at most 5 |
| Tether instances | at most 24, one pool |
| Visible missing chunks | 0 |
| Anchor duplicate/transform mismatches | 0 |
| Continuity and runtime errors | 0 |

These are regression budgets around the accepted Slice 0/1 baseline, not an
invitation to spend up to every ceiling. Report global worker time separately
from main-thread action and render-submit timing.

## 20. Accessibility and fairness

- Validity uses form/value, motion, and audio—not hue alone.
- Hold and toggle grapple modes share identical outcome logic.
- Controller aim-assist cone may expose `42°`, `50°`, and `58°` presets; it may
  not target through occlusion or invalid landing.
- Reduce-camera-motion removes impulse without changing target/pull truth.
- Audio mute cannot remove the visual validity cue.
- No rapid button mashing is required; one held action is sufficient.
- The first-use prompt uses input glyph/text for the active input source.
- Grapple traversal works at zero Tokens forever; later economies may charge
  only advanced techniques.

## 21. Explicit exclusions

Do not implement in Slice 2A:

- attack, weapon, dodge, stamina, health, damage, hitstop, enemy, hurtbox, or
  grapple-combat behavior;
- free swinging, rope constraints, player steering during pull, wall running,
  jumping, double grapple, chain grapple, or air dash;
- pulling enemies, objects, resources, mechanisms, or construction pieces;
- temporary return lines, anchor discovery, anchor upgrades, or Tokens;
- Context, Archive, Grounding, Hallucinations, Drift, day/night, crafting,
  construction, Generation progression, or new persistence UI;
- a second environment, broad world expansion, interior, cave, or arena;
- smooth/rotated cable geometry, third-party assets, dependency, network call,
  telemetry, account, runtime model, or CDN.

## 22. Implementation sequence

After explicit owner approval to implement:

1. Create `codex/player-grapple-proof` from the local Slice 2A specification
   checkpoint whose parent foundation is handoff commit `0638758`.
2. Update repository authority from spec-only to Slice 2A implementation.
3. Pin Retrieval Span cells, anchor records, landing records, recovery volumes,
   and route digest before changing the player.
4. Build action input snapshots and the production motor/fall/recovery states.
5. Build pure anchor targeting, line of sight, landing validation, and tests.
6. Build fixed-step cable flight and pull trajectory with collision sweeps.
7. Integrate camera composition, strict-voxel tether/poses, audio events, and
   optional haptics.
8. Add runtime text, grapple receipts, and benchmark validation.
9. Run keyboard/controller acceptance and fresh critic waves.
10. Apply one focused whole-slice polish pass, update handoff/progress, audit
    AppleDouble/provenance, and commit locally. Do not push without approval.

## 23. Definition of done

Slice 2A is done only when the Wayfarer can travel Gate → Retrieval Span → Crown
and back through production keyboard and controller input; the span is enjoyable
without reward; aim and outcomes are deterministic and camera-independent;
release/failure/recovery are honest; world/anchor state survives streaming; the
strict-voxel presentation remains coherent; all automated, human, critic,
performance, provenance, and repository gates pass; and no Slice 2B or later
system has begun.
