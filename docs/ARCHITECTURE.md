# Slice 0/1 foundation + Slice 2A traversal + Slice 2B combat architecture

Status: implemented contract for branch `codex/player-combat-proof`

Platform: Three.js 0.179.x, TypeScript, Vite, desktop-class WebGL2 browser

Scope: accepted strict-voxel streamed world, deterministic fixed-anchor
traversal, and one bounded grounded-combat encounter with a grapple interrupt

## Runtime architecture

The browser renderer remains a disposable view of stable world facts:

~~~text
stable seed + integer ChunkCoord
              |
              v
      pure chunk descriptor  <---->  persistent WorldStateStore
              |                            |
              |                            +--> encounter defeat by ID + digest
              v
       chunk render builder  ----->  shared palette materials
              |                       instanced/merged voxel geometry
              v
       live chunk registry   <---->  streaming radius from player chunk
              |
              +----> cheap walkability / height collision
              +----> resident anchor + encounter evidence
              +----> transition instrumentation

Input.sample()
      |
      v
GroundedEncounterController.planThreat()  -- read-only pre-player snapshot
      |
      v
PlayerActionController.update()          -- sole player position writer
      |                                      |
      |                                      +--> closed combat intents
      v                                      v
ProductionPlayerMotor position       GroundedEncounterController.commit()
                                             |
                                             v
                         immutable player/enemy/combat snapshots and events
                                             |
              +------------------------------+-------------------------+
              |              |               |                         |
          WorldView       camera/audio   batched presentation   text/receipts/perf
~~~

Logical ownership boundaries matter more than file count.

### Style kernel

The style kernel owns cuboid geometry, face-value rules, palette roles, shared
materials, lighting intent, fog, shadows, and pooled voxel feedback. Variation
comes from scale, placement, stepped silhouettes, palette roles, and authored
composition rather than smooth primitives.

### Deterministic world model and lifecycle

A stable seed plus integer `ChunkCoord` produces a plain `ChunkDescriptor` with
terrain heights, palette roles, authored landmark membership, decoration,
collision proxies, traversal anchors, and owned encounter definitions.
Generation never reads camera state, elapsed time, object identity, or load
order. Equivalent inputs hash to equivalent descriptors.

`WorldStateStore` keeps serializable facts by world coordinate or stable entity
ID. It owns no Three.js object, material, geometry, DOM node, or callback.
Unloading a chunk disposes its live view without discarding persistent facts.

`WorldView` diffs desired and resident coordinate sets, builds new chunks, and
releases departed chunk-owned resources without touching shared resources.
Ensure/release/ensure is idempotent; a stable landmark or encounter owner exists
at most once; the desired set must be complete before a traversal frame can
expose absent ground.

### Single player-action authority

One discriminated `PlayerActionController` owns player motion for every 60 Hz
fixed update. The implemented states are:

- Slice 2A: `Grounded`, `Seeking`, `Firing`, `Pulling`, `Landing`, `Falling`,
  and `Recovering`;
- Slice 2B: `AttackWindup`, `AttackActive`, `AttackRecovery`, `Dodging`, and
  `Hitstun`.

The two-step primary has exact 5/4/8 and 4/4/10 windup/active/recovery timing.
Facing locks on entry; there is no magnetic rotation or lunge. The second J/X
press queues only inside the declared first-step window. Each active step emits
at most one closed strike intent per target.

`Dodging` lasts 20 updates. Direction locks on entry, body motion is swept by
production collision, and invulnerability exists only on updates 2 through 9.
At zero of three health, the existing recovery cadence restores the player at
the court reset after 27 updates and emits a closed reset intent. Hitstun,
knockback, recovery, and combat hitstop remain writes of the same player
authority; no enemy or presentation object writes player motion.

### Cinder Court facts and encounter truth

`src/world/cinderRoadEncounter.ts` owns the plain-data encounter definition for
`cinder-court`, owned only by chunk `-3:-3`, with digest
`cinder-court-v1:a015d63f`. Its existing 4 by 4 road court changes zero terrain
cells, terrain voxels, or materials.

`EncounterResidentEvidence` and its revision-keyed cache expose the unique live
owner definition without making the live enemy view authoritative. The
`GroundedEncounterController` owns one three-health enemy with deterministic
phases: `Dormant`, `Alert`, `Approach`, `Telegraph`, `Active`, `Recovery`,
`Staggered`, and `Defeated`. The close strike checks contact exactly once, on
Active update 2. Each attack sequence can damage at most once.

Every fixed update has two gameplay phases:

1. plan a read-only threat from the current enemy state and pre-player position;
2. let the player authority consume input and emit intents;
3. commit those intents and advance the encounter exactly once;
4. publish immutable snapshots/events for presentation and evidence.

An already-invulnerable dodge defeats contact. Otherwise enemy contact resolves
before a new outgoing strike, and Hitstun suppresses a same-update trade. Combat
hitstop freezes only encounter progression and player combat timers/forced
motion; streaming, input-buffer aging, rendering, and noncombat truth continue.

### Grapple target truth

Traversal anchors and combat sockets use one discriminated action target:
`fixed-anchor | fixed-combat-socket`. Dynamic selection remains camera
independent. Resident facts, range, aim cone, voxel line of sight, landing truth,
and stable ID/digest ordering determine the result.

The enemy ward socket exists only during Telegraph updates 6 through 35. When
eligible, it wins over a traversal anchor; after lock, ID/digest/residency/LOS
are revalidated without retargeting. Cable `Seeking` and `Firing` are shared.
Latch emits one `grapple-interrupt`, cancels the tell, enters `Staggered`, and
returns the player to Grounded. It deals no health damage and moves neither the
player nor enemy. Existing anchor cable, pull, landing, release, fall, recovery,
return, and receipt truth remain intact.

### Caches and collision truth

`GrappleResidentEvidenceCache`, `EncounterResidentEvidenceCache`,
`ImmutableVoxelOccupancyCache`, and the terrain heightfield cache memoize stable
queries by complete immutable inputs and world revisions. Cache hit and miss
must return identical selection, sweep, landing, support, and residency truth.
No cache owns mutable action state or Three.js object identity.

### Persistence

Encounter persistence is keyed by encounter ID and definition digest. Defeated
state retains one terminal transform and survives JSON round-trip, owner-chunk
unload/reload, and page reload. A mismatched digest is quarantined rather than
applied. Reloading cannot duplicate the enemy, replay defeat, restore health, or
drift the transform. Debug reset is exposed for diagnosis but is excluded from
authority evidence; the benchmark used ten production zero-health resets and
zero debug resets.

### Presentation, camera, and audio

`GroundedEnemyView` is one fixed-capacity 20-instance strict-cuboid
`InstancedMesh`, updated in place with one constructor-time unit-cuboid geometry
and the existing shared palette material. The source architecture probe records
one instanced-mesh construction and no generic Object3D, material, or raw
geometry constructors. The bounded post-critic presentation repair strengthened
enemy value bands, weapon/ward separation, damage flash, player attack/Hitstun
poses, combat-only cable scale, and event-specific pooled chips. Chips remain
prewarmed and never determine damage.

The existing 24-instance tether batch serves traversal and combat cables. Combat
presentation derives from committed truth so a mutation and its pose cannot
disagree for one frame. `GrapplePresentationTruth` retains an 18-update visual
interrupt latch, and its reusable frame cache plus the combat presentation
resolver preserve stable identities instead of allocating per frame. The
bounded combat camera keeps both bodies, court, and approach in frame without
entering target or hit truth. Reduced motion removes impulses/look-ahead but not
framing. Combat cues share the already-unlocked local Web Audio bus; mute is
authoritative and audio writes no gameplay state.

### Receipts and text state

`GrappleReceiptLedger` remains authoritative for traversal and cross-references
combat-interrupt attempts. `CombatReceiptLedger` is separate and opens only on
production aggro. Its bounded receipt records:

- encounter/owner facts, production input source and edges;
- player and enemy phase stamps, attacks, hit volumes, dodges, damage, resets,
  ward blocks, interrupts, defeat, and grapple cross-references;
- active/desired/resident snapshots and resident integrity;
- state digests and owner/page reload comparisons;
- literal render evidence from at least 250 ms before aggro through exactly 30
  contiguous settled resident-stable frames;
- frame, target, grapple, action, encounter, render-submit, collision, resource,
  continuity, and error evidence.

`render_game_to_text` exposes only current actionable combat truth. Historical
receipts remain in `window.__ARDENT__.getInstrumentation()`.

## Technical risks

### Voxel density becomes CPU and draw pressure

One scene object/material per voxel would inflate traversal, matrix updates,
garbage collection, and chunk transition cost. Terrain remains merged by shared
palette role; repeated detail and the enemy remain fixed batched/instanced views.

### View state leaks into gameplay or persistence

Camera-relative selection, live-object ownership, or view-side mutation would
make unload/reload and combat nondeterministic. All route, encounter, target,
collision, health, and persistence facts remain scene-independent data.

## Exact performance instrumentation

The production render loop measures CPU durations with `performance.now()` and
end-to-end frame intervals with `requestAnimationFrame` timestamps.

### Frame and action timing

- Keep a rolling 240-frame interval buffer after warm-up.
- Report FPS, p50, p95, p99, maximum, and counts above 16.7/25/33/50 ms.
- Transition receipts retain 250 ms of pre-crossing frames and settle after 30
  contiguous frames with the target desired ring resident.
- Grapple and combat receipts retain their own production-action frame windows.
- Slice 2B gates: global p95 at most 20 ms; combat receipt p95 at most 20 ms;
  zero combat-receipt frames above 25 ms after warm-up.

### CPU timings

Record last, mean, p50, p95, and maximum where applicable for collision, target
query, grapple update, player action update, encounter update, render submit,
worker build, and main-thread geometry commit. P95 ceilings are 0.25 ms target,
0.50 ms grapple, and 0.75 ms encounter.

### Renderer, scene, and streaming

Sample calls, triangles, points, lines, geometries, textures, program count,
Object3D count, mesh/InstancedMesh count, instance capacity/usage, materials,
active/desired/resident/queued/building chunks, missing terrain, descriptor
digests, duplicate IDs, transform mismatches, and transition receipts.

At the representative combat court:

- at most 47 draw calls;
- preferred at most 12,676 triangles and absolute maximum 15,000;
- preferred at most 94 scene objects and absolute maximum 96;
- preferred at most four live materials and absolute maximum five;
- one enemy instanced draw/object, zero enemy textures, and zero enemy materials;
- one 24-instance tether pool with zero runtime tether allocation.

### Capture protocol

The three selected Slice 2B captures are exact 1600 by 900 RGB PNGs at DPR 1:

1. far-pad approach with the enemy/court destination readable;
2. ward-interrupt latch with player, taut cable, socket, enemy, and Staggered;
3. defeat with the court and return route intact.

File existence is not visual proof. All three selected images were inspected at
full size. The refreshed interrupt image is additionally tied to a passive CDP
frame/state manifest: production Space input, selected combat socket, taut
combat latch, `Staggered` update zero, and 4.632 ms image/state correlation.

## Current measured authority

### Slice 2B combat authority

The authoritative report is ignored runtime output at
`output/playwright/slice2b-benchmark/report.json`. Headed system Chrome
151.0.7922.109 on Apple M4 Metal at exact 1600 by 900 measured 153,081.339 ms
after prewarm, including 147,633.198 ms before page reload.

- Ten production zero-health resets; zero debug resets.
- 53 enemy attack sequences, 11 directional dodges and invulnerable contacts,
  11 J/J chains, ten ward interrupts/cross-referenced grapple attempts, and 30
  sourced damaging contacts.
- A final normal no-interrupt path dodged, landed a two-hit chain, observed an
  outside-volume miss, and defeated the enemy with J without a grapple reset.
- The completed combat receipt retained 252.8 ms literal prehistory and exactly
  30 settled frames. Its full window measured 16.7 ms p50, 18.2 ms p95, 18.7 ms
  maximum, and zero frames above 25/33/50 ms.
- Final rolling window: 60.021 FPS, 16.7 ms p50, 18.3 ms p95, 18.7 ms maximum.
  Across 8,764 measured pre-reload frames, the cumulative counters disclosed
  eight intervals above 25 ms, seven above 33/50 ms, and one long task. The
  completed combat-receipt window separately retained zero frames above 25 ms.
- P95 CPU: 0.20 ms target, 0.20 ms grapple, 0.30 ms player action, 0.20 ms
  encounter, 0.10 ms collision, and 1.10 ms render submit.
- Representative combat-court sample: 45 calls, 11,898 triangles, 91 objects,
  four `InstancedMesh` nodes, 33 used instances, four live materials, 66
  geometries, one texture, and nine programs.
- Streaming settled at 25 active / 49 desired / 49 resident, queue zero and
  missing-visible zero. The run crossed 21 boundaries, visited nine unique
  chunks, completed return and outbound traversal, unloaded/reloaded owner
  chunk `-3:-3`, completed return/outbound grapple attempts 12/13, and retained
  equal defeat digest `combat-state-v1:3369b8c2`.
- Owner-reload and page-reload semantic equality passed. Console, page, crash,
  request, HTTP, external-origin, WebSocket, continuity, focus, and visible-
  terrain error lists were empty.
- The 21 transition receipts ended as 13 completed plus eight linked
  superseded, with zero cancelled, no active receipt, and zero receipt issues.

The post-page-reload spawn sample used 43 calls and 13,928 triangles: above the
court's preferred triangle target but below the explicit 15,000 absolute limit.
It is disclosed separately rather than substituted for the combat-court sample.

### Inherited Slice 2A authority

The accepted Slice 2A report remains canonical-worktree historical evidence at
`/Volumes/beefybackup/ardent-isle/output/grapple-benchmark/final-slice2a-landing.json`;
it is not duplicated into this isolated worktree's ignored output. That report
records 120.287 seconds, 21 exact grapple receipts, 59.49 final rolling FPS,
18.4 ms frame p95, 18.5 ms action p95, 0.20 ms target p95, 0.30 ms grapple p95,
and zero action frames above 25 ms. Its final fresh critic failed uncoached
route/action legibility. Slice 2B does not rewrite that historical result.

## Pass discipline

Static and browser authority are green. Both fresh Slice 2B critics returned
**FAIL**. The bounded presentation repair preserved gameplay truth and improved
route/destination and K-dodge readability, but the post-repair critic still
could not attribute close-range hit, damage-source, and ward-interrupt outcomes.
Exactly one dominant gap remains: combat silhouettes and outcome cues merge with
the Crown monument and foreground at engagement distance. Physical-controller
feel is blocked because no hardware was present; synthetic mapping tests are not
substitute evidence. The branch remains local-only and unpushed.
Source and evidence are checkpointed through `f4670aa`; only this documentation
closure is recorded in the current handoff commit.
