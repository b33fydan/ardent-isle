# Ardent Isle Slice 2B — Grounded Combat and Grapple-Interrupt Proof

Status: **approved for implementation on 2026-08-13**

Owner decision: after playing the completed Slice 2A checkpoint, the owner said,
“I like it. Proceed with the next slice.” This contract is the authority for that
next slice. It is intentionally smaller than the full combat and survival vision
in `PRODUCT_SPEC.md`.

## 1. The proof

Slice 2B must answer one question:

> Can a first-time player cross the existing Retrieval Span, read and defeat one
> grounded strict-voxel foe with a trustworthy primary chain and directional
> dodge, and deliberately grapple-strip its raised ward to cancel a telegraphed
> strike and create an attack opening—without loot, progression, spectacle, or
> copied reference language hiding weak action feel, and without regressing the
> accepted traversal proof?

This is a combat-feel proof, not a content slice. The complete playable arc is:

1. start at the existing Weeping Gate;
2. follow the existing ochre road and cross the Retrieval Span;
3. enter one small combat court on the far-pad-to-Cinder-Crown road;
4. read a single enemy's approach, tell, active strike, and recovery;
5. use a short primary chain and one directional dodge;
6. on a later tell, grapple the enemy's fixed ward socket to cancel the attack;
7. defeat the enemy during the resulting stagger;
8. leave and reload the owner chunk without duplicating or reviving it.

Slice 2A's final fresh critic still failed uncoached route/action legibility.
Slice 2B does not erase that result. The enemy must strengthen the destination
read from the far landing, and the final critic must begin at fresh spawn. A
teleport-only combat proof fails this slice even if the combat itself works.

## 2. In scope

- One fast two-step primary chain.
- One directional ground dodge with a pinned invulnerability window.
- Three fixed player health points and bounded court-entry recovery at zero.
- One strict-voxel grounded enemy with three fixed health points.
- Deterministic enemy phases: Dormant, Alert, Approach, Telegraph, Active,
  Recovery, Staggered, Defeated.
- One enemy close strike with a visible tell and exactly one hit opportunity per
  attack sequence.
- One fixed combat ward socket that exists only during a declared telegraph
  window. Grappling it cancels that attack and staggers the enemy; it never pulls
  the enemy or the player.
- One authored encounter definition owned by one chunk in the existing Crown
  road. No terrain edit is required.
- Persistent defeated state, deterministic reset state, live resident evidence,
  combat receipts, exact text-state truth, local audio, voxel feedback, camera
  composition, keyboard/gamepad mappings, and honest runtime measurement.
- Full regression of Slice 2A's fixed anchors, return grapple, release/fall/
  recovery, accessibility, streaming, receipts, and benchmark contracts.

## 3. Explicitly out of scope

Do not implement a second enemy, waves, a boss, ranged combat, weapons,
equipment, lock-on, stamina, mana, Tokens, loot, resources, XP, status effects,
deep combo trees, parry, block, jump, aerial combat, enemy body pulling,
juggling, free swinging, traps, environmental kills, object pulling, gathering,
Context inventory, Archive/home systems, crafting, construction, day/night,
Hallucinations, Drift, cure, Collapse, Generation progression, interiors, a
second region, a new biome, or a general-purpose encounter framework.

No dependency, network call, telemetry, runtime service, asset pack, API, CDN,
account, or model may be added.

## 4. Controls and input truth

Keyboard:

- movement: existing WASD / arrow mapping;
- grapple: existing Space mapping and Hold/Toggle accessibility behavior;
- primary attack: `KeyJ`;
- dodge: `KeyK`.

Gamepad:

- movement/aim: existing sticks and D-pad;
- grapple: existing R2 mapping;
- primary attack: face-left / standard X button (Gamepad API button 2);
- dodge: face-right / standard B button (Gamepad API button 1).

`PlayerInputSnapshot` gains two generalized edge-buffered digital actions:
`primary` and `dodge`. Each exposes `held`, `pressed`, and `released`. Keyboard
and gamepad presses are unioned and consumed once. A quick press survives at
least three fixed updates. Blur, disable, and controller loss clear the buttons
without manufacturing a later press. No combat code may install DOM listeners
or read `navigator.getGamepads()` directly.

Input priority while Grounded is exact:

1. forced release, unsupported floor, recovery volume, or externally committed
   hit response;
2. dodge press;
3. primary press;
4. grapple press;
5. ordinary movement.

An already active non-cancellable state owns its current update. Buffered input
may only be consumed at the explicitly declared transition below.

## 5. Authored encounter facts

All facts are frozen, JSON-safe, coordinate-pure data. No Three.js object,
material, geometry, callback, class instance, or mutable state enters the
definition.

Canonical definition:

```json
{"id":"cinder-court","title":"The Unanswered Court","ownerChunk":{"x":-3,"z":-3},"entryVolume":{"min":{"x":-32.5,"y":7.5,"z":-25.85},"max":{"x":-30.5,"y":10.5,"z":-25.35}},"floorY":8,"bodyCenterBounds":{"min":{"x":-32.66,"z":-28.66},"max":{"x":-29.34,"z":-25.34}},"floorCells":[{"x":-33,"z":-29},{"x":-32,"z":-29},{"x":-31,"z":-29},{"x":-30,"z":-29},{"x":-33,"z":-28},{"x":-32,"z":-28},{"x":-31,"z":-28},{"x":-30,"z":-28},{"x":-33,"z":-27},{"x":-32,"z":-27},{"x":-31,"z":-27},{"x":-30,"z":-27},{"x":-33,"z":-26},{"x":-32,"z":-26},{"x":-31,"z":-26},{"x":-30,"z":-26}],"reset":{"x":-31.5,"y":8,"z":-25.5},"enemy":{"id":"cinder-court:watcher","spawn":{"x":-31.5,"y":8,"z":-28.5},"facing":{"x":0,"z":1},"aggro":{"enter":5.25,"retain":6.25},"attack":{"acquire":1.55,"hit":1.25,"cancelBeyond":1.85},"grappleSocketHeight":1.35}}
```

Derived digest: `cinder-court-v1:a015d63f`.

The half-open encounter body-center bounds are `x [-32.66,-29.34)` and
`z [-28.66,-25.34)`. The sixteen floor cells are existing DEFAULT-seed Crown
road cells at height 8 with production radius 0.34 and two-voxel clearance. The
encounter changes zero terrain cells, zero terrain voxels, and zero materials.

The supported far-pad approach is:

```text
(-26.0,7,-19.0) -> (-26.5,8,-20.5) -> (-27.5,8,-21.5)
-> (-28.5,8,-22.5) -> (-29.5,8,-23.5) -> (-30.5,8,-24.5)
-> (-31.5,8,-25.5)
```

Every step is marked path, clear, and changes height by at most one. The trigger
only fires for a Grounded production player entering the entry volume. Debug
teleport may stage a visual fixture but never satisfies route acceptance.

## 6. Ownership and fixed-update order

`PlayerActionController` remains the sole writer of `ProductionPlayerMotor`.
No enemy, encounter, view, audio object, receipt, camera, or app helper may write
player position or velocity.

`GroundedEncounterController` owns only enemy state and encounter events. Each
fixed update is two-phase:

1. the encounter plans a read-only `CombatThreatSnapshot` from its current state
   and the pre-player-update position;
2. `PlayerActionController.update(input, dt, combatFrame)` consumes input and the
   planned threat, writes the player once, and emits zero or more closed
   `PlayerCombatIntent` records;
3. the encounter commits those intents, advances the enemy exactly once, and
   emits closed `CombatEvent` records;
4. presentation, audio, camera, text state, and receipts consume snapshots only.

The order for a contested update is deterministic:

- a dodge already inside its invulnerability window defeats the enemy hit;
- an enemy Active hit otherwise resolves before a new outgoing player strike;
- a player strike suppressed by Hitstun cannot trade on that update;
- an already-emitted hit from an earlier active update remains committed once;
- a grapple interrupt is legal only in Telegraph and therefore never races an
  Active hit.

Enemy Active is six presentation updates, but its single contact evaluation is
exactly Active update 2. That evaluation consumes the sequence whether it hits,
misses, or meets dodge invulnerability; updates 0-1 and 3-5 cannot damage. A
successful invulnerability result therefore cannot be hit later by the same
swing.

No time delta other than the existing fixed step enters combat truth. Render
interpolation and camera state never enter hit tests, target selection, damage,
or persistence.

## 7. Player action states and timing

Extend the existing action union with:

- `AttackWindup`;
- `AttackActive`;
- `AttackRecovery`;
- `Dodging`;
- `Hitstun`.

The existing Grounded, Seeking, Firing, Pulling, Landing, Falling, and
Recovering behavior remains unchanged when no encounter is active.

### Primary chain

At 60 fixed updates per second:

| step | windup | active | recovery | total |
|---|---:|---:|---:|---:|
| first | 5 | 4 | 8 | 17 updates |
| second | 4 | 4 | 10 | 18 updates |

An attack snapshots facing on entry. Movement speed is 0.35 of normal in
windup, zero during Active, and 0.20 in recovery. There is no implicit target
rotation, magnetic translation, or lunge in Slice 2B.

The second attack may be buffered by one primary press from first Active update
1 through first Recovery update 6 inclusive. It begins only after first
recovery completes. Presses outside that window do not queue. A sequence ID and
step index guarantee at most one damage event per target per active window.

The player hit volume is an axis-aligned planar/Y-band fact evaluated from the
locked attack facing: forward reach 1.10, half width 0.52, feet-relative Y band
`[0.10,1.55]`. Windup and recovery never damage. A successful hit deals one
enemy health point and schedules two fixed updates of encounter-local hitstop;
input buffers continue aging deterministically during hitstop.

### Dodge

`Dodging` lasts 20 updates. Direction is the normalized movement direction on
the press update, or the current facing when movement is neutral. The direction
cannot change until the dodge ends.

- updates 0-1: startup, 0.16 world units per update, not invulnerable;
- updates 2-9: travel, 0.22 units per update, invulnerable;
- updates 10-13: travel, 0.10 units per update, not invulnerable;
- updates 14-19: recovery, no forced displacement, not invulnerable.

Total unobstructed displacement is 2.48 world units. Every displacement uses
the production radius/body collision truth; collision clamps to the last clear
sample and never phases through a voxel. The state still completes on schedule.
The dodge has no stamina cost and cannot cancel attack, grapple, Falling,
Recovering, or Hitstun in this slice.

### Player damage and recovery

The player has exactly three health points. An enemy strike can apply at most
one point per enemy attack sequence. A successful strike enters Hitstun for 18
updates, clears attack/grapple action truth, and locks knockback direction from
enemy center to player center at contact (fallback: enemy facing when the
centers coincide). Knockback moves 0.18 world units on Hitstun updates 0-4,
0.10 on updates 5-7, and zero on updates 8-17: 1.20 unobstructed world units in
total. Every step is body collision-swept by the player authority and clamps to
the last clear sample. A hit source ID, sequence ID, position, before/after
health, and fixed update are recorded.

At zero health, use the existing recovery visual cadence, restore at the court
reset after 27 updates, restore health to three, and reset the enemy to its
authored spawn/Alert state. This is a bounded encounter retry, not a death,
save, inventory, or Generation system.

## 8. Enemy truth

The single enemy has three health points and these fixed phases:

- `Dormant`: no movement/attack before the Grounded entry trigger;
- `Alert`: 18 updates, faces the player and exposes its silhouette;
- `Approach`: moves on the court floor at 1.60 units/second until horizontal
  distance is at most 1.55;
- `Telegraph`: 42 updates, no translation, facing locked at entry;
- `Active`: 6 updates, one attack sequence and one legal hit opportunity;
- `Recovery`: 28 updates, no damage;
- `Staggered`: 54 updates after a legal grapple interrupt;
- `Defeated`: persistent, no collision, targeting, movement, or attack.

The enemy never leaves the body-center bounds and never steps off height 8.
Approach uses deterministic planar collision and does not push the player.

The close strike is a feet-relative Y band `[0.10,1.60]`, forward reach 1.25,
and half width 0.60. It is evaluated only on Active update 2, as defined above,
and is absent in Telegraph and Recovery. The attack is cancelled without a hit
if distance exceeds 1.85 before Active begins. Telegraph always precedes
Active; no random timing is allowed.

The enemy is vulnerable to primary hits in Alert, Approach, Active, Recovery,
and Staggered. During Telegraph its raised ward blocks primary damage. A ward
block emits feedback but never damage or hitstop. On health zero, Defeated is
entered once and persisted by encounter ID + definition digest.

## 9. Grapple interrupt

The combat target is a discriminated, fixed descriptor—not a live Object3D:

```ts
type ActionGrappleTarget =
  | { kind: 'fixed-anchor'; record: GrappleAnchorRecord }
  | { kind: 'fixed-combat-socket'; definition: CombatSocketDefinition };
```

The authored socket is at enemy feet + 1.35 Y and follows only the enemy's
deterministic planar transform. Its ID and digest are locked on selection.

It is targetable only during Telegraph updates 6 through 35 inclusive, while
the owning encounter and owner chunk are resident, the enemy is undefeated,
horizontal range is at most 7, aim dot is at least 0.82, vertical delta is
inside the existing bound, and voxel LOS is clear. If any locked fact changes,
the attempt fails `target-unavailable` or `occluded`; it never retargets.

Target priority is exact: an eligible in-cone fixed combat socket wins over a
traversal anchor only during its declared ward window. Otherwise the existing
fixed-anchor selector, scoring, digests, lock, cable, pull, return, release,
fall, and recovery behavior is byte-compatible.

Seeking and cable Firing are shared. When a combat cable reaches the locked
socket, it emits exactly one `grapple-interrupt`, cancels the enemy attack,
enters enemy Staggered update 0, applies three fixed updates of encounter-local
hitstop, and returns the player to Grounded without pull or landing. It deals no
health damage and never moves either body.

Grapple receipt truth gains an additive completion kind
`traversal | combat-interrupt | failure`; existing Slice 2A records retain
`traversal` or `failure`. The combat receipt cross-references the grapple attempt
ID. Neither ledger may rewrite or erase the other.

Encounter-local hitstop freezes enemy phase progression and
`PlayerActionController` combat-state timers/forced motion for exactly its two-
or three-update duration. The player authority writes the held position with
zero velocity once per frozen update. Physical input is still sampled and its
bounded button buffers age normally, but no new action starts until hitstop
ends. Streaming, transition receipts, frame sampling, presentation rendering,
and noncombat world truth continue; existing traversal actions never receive
combat hitstop.

## 10. Streaming and persistence

`ChunkData` gains owned encounter definitions. Only chunk `-3:-3` owns
`cinder-court`; neighboring chunks carry no duplicate. Worker payloads and
committed resident metadata retain plain definitions and digests. `WorldView`
exposes resident encounter evidence plus a monotonic revision token using the
same truth discipline as grapple anchors.

Runtime enemy state is keyed by encounter ID and definition digest. Defeated
state survives JSON round-trip, owner-chunk unload/reload, and a page reload.
An incompatible digest quarantines the old state rather than applying it.
Reloading may not duplicate enemy instances, reset health, replay Defeat, or
drift a transform.

Debug reset may clear this one encounter for deterministic acceptance, but it
must be explicit in text state and may not be used to satisfy persistence.

## 11. Presentation, camera, and audio

The enemy is an original strict-voxel silhouette built only from axis-aligned
cuboids. It uses one fixed-capacity `InstancedMesh`, the existing unit cuboid
geometry/cache, and the existing shared voxel material. No per-part Object3D,
geometry, material, runtime allocation, smooth primitive, imported model, or
billboard is allowed.

Required readable beats:

- Alert: upright dark mass and one restrained ember eye/ward pin;
- Telegraph: weapon-side body opens, pale ward rises, warm pulse counts toward
  Active without a UI timer;
- Active: one chunky directional strike silhouette;
- Recovery: visibly spent posture;
- Staggered: ward stripped, center mass lowered, clear attack opening;
- Defeated: settled voxel collapse, no ambiguous active silhouette.

Reuse `VoxelChipPool` for bounded cosmetic chips. Damage truth never depends on
particles. Hit confirmation uses a short value flash, two-update hitstop, local
audio, and restrained camera impulse; enemy attacks use distinct telegraph,
impact, ward-block, interrupt, and defeat cues.

Combat state overrides the nearby Retrieval Span grounded camera composition.
The bounded combat target is `{x:-31.5,y:11.2,z:-27.0}` and must keep both bodies,
the court edge, and approach road in frame without changing yaw, elevation,
orthographic span, or target truth. Reduced-camera-motion suppresses combat
impulses and velocity look-ahead but not world framing.

Combat audio must share the already-unlocked local action audio context/bus.
No cold context construction may occur on first attack or first interrupt.
Mute remains authoritative and audio never writes gameplay state.

## 12. Receipts, debug text, and measurement

Add a bounded `CombatReceiptLedger`; do not repurpose transition or grapple
receipts. A receipt begins on production aggro and records:

- encounter ID/digest and live owner evidence;
- production input source and real primary/dodge/grapple edges;
- player/enemy phase stamps and fixed updates;
- every attack sequence, hit-volume result, dodge invulnerability result,
  damage source/target, health delta, ward block, interrupt, defeat, and reset;
- cross-referenced grapple attempt ID and immutable combat-socket digest;
- aggro/defeat active, desired, and resident chunk snapshots;
- state digest before/after and unload/reload equality;
- literal render prehistory from at least 250 ms before aggro through exactly 30
  contiguous settled resident-stable frames;
- frame percentiles/thresholds, target query, action, encounter, render-submit,
  worker/commit, collision, resource, continuity, and error evidence.

`render_game_to_text` adds only current truth: encounter ID, phase, enemy ID,
enemy phase/position/facing/health, player health, attack chain/phase, dodge
phase/invulnerability, current telegraph/active hit volume, ward target/window,
last combat event, and persistence status. Histories remain in instrumentation.

## 13. Automated contracts

At minimum, pin all of the following:

1. exact encounter canonical JSON, digest `a015d63f`, unique owner, floor/support,
   approach, LOS, range, load-order independence, and zero terrain delta;
2. keyboard/gamepad primary and dodge edges, tap buffering, union behavior,
   blur/disable/disconnect safety, and no invented re-press;
3. every legal/illegal player state transition and priority;
4. attack active-only damage, max one hit per target/swing, exact chain buffer,
   locked facing, and no magnetic movement;
5. dodge displacement/collision and invulnerability boundary updates 2 and 9;
6. same definition + fixed inputs produce identical enemy states/events/digests;
7. Telegraph always precedes Active and one sequence hits at most once;
8. simultaneous hit/dodge ordering and Hitstun suppression are exact;
9. combat socket window, priority, lock-by-ID/digest, LOS/revalidation, interrupt,
   no pull, and no damage;
10. every existing traversal-anchor targeting/trajectory/release/recovery test is
    unchanged and the 21-receipt Slice 2A benchmark contract still passes;
11. zero-health reset, persistent defeat JSON round-trip, unload/reload equality,
    no duplicate enemy, no transform drift, and mismatched-digest quarantine;
12. one shared enemy batch, strict cuboids, shared material, bounded instances,
    and no per-update object/geometry/material allocation;
13. combat receipt prehistory, phases, hits, health, socket cross-reference,
    snapshots, 30-frame settlement, defensive copies, and capacity;
14. text state hides stale socket/attack truth outside legal phases.

## 14. Running-build acceptance

All runtime evidence uses the real Vite entry at exactly 1600×900 CSS/canvas,
DPR 1, headed system Chrome on Apple Metal, and production keyboard events. No
teleport, `advanceTime`, direct state mutation, synthetic DOM event dispatch, or
debug-side action invocation may satisfy the route/action gates.

Required fresh scenarios:

1. uncoached spawn -> Gate -> Retrieval Span -> court, crossing at least two
   chunk boundaries; reviewer must identify the destination and reach the court;
2. normal path: read one tell, dodge its strike, land a legal two-hit chain, and
   defeat the enemy with primary attacks;
3. interrupt path from a clean encounter: intentionally wait for the ward,
   grapple the fixed socket, observe cancel/Staggered, then defeat it;
4. failure path: take visible damage, reach zero health, recover at court entry,
   and explain the hit source without debug text;
5. repeat/reset soak: ten encounter resets with no duplicate hit, stale target,
   deadlock, input loss, transform drift, or enemy duplication;
6. unload/reload and page reload preserve Defeated exactly;
7. return to the Retrieval Span and complete the fixed return grapple;
8. physical-controller parity on available hardware; if no controller exists,
   record a blocked external gate rather than substituting synthetic proof.

A fresh whole-slice critic gets one uncoached running-build attempt. They answer:

- Can I predict the enemy's next damaging beat before committing?
- Can I identify the exact dodge success/failure boundary?
- Does every hit have a visible source and one result?
- Does the raised ward make the grapple interrupt predictable before pressing?
- Do latch, cancel, stagger, opening, hit, and defeat read as distinct beats?
- Does the enemy strengthen the far-pad-to-Crown destination rather than obscure
  the already-weak route?
- Would I voluntarily repeat the fight once?

Any “no” returns exactly one dominant gap to one bounded builder pass.

## 15. Performance and resource gates

Inherited full-scene Slice 2A authority: 45 calls, 12,076 triangles, 90 scene
objects, 4 live materials, 25 active / 49 desired / 49 resident chunks.

Slice 2B hard limits at the combat court:

- final rolling FPS at least 58 and global frame p95 at most 20 ms;
- combat/action-window p95 at most 20 ms and zero action frames above 25 ms after
  warm-up;
- target query p95 at most 0.25 ms;
- grapple update p95 at most 0.50 ms;
- encounter update p95 at most 0.75 ms;
- renderer calls at most 47;
- triangles at most 12,676 for the preferred additive budget and never above
  15,000 without explicit owner approval;
- scene objects at most 94 preferred and never above 96;
- live materials at most 4 preferred and never above 5;
- enemy view adds at most one instanced draw, one scene object, zero textures,
  and zero materials;
- zero visible missing terrain, continuity failures, duplicate enemy records,
  digest mismatches, console/page/request/crash errors, or external requests.

Measure a representative headed run for at least 120 seconds after audio/view
prewarm. Include at least ten enemy attack sequences, ten dodges, ten primary
chains, five legal ward interrupts, ten encounter resets, one unload/reload,
one persistent defeat reload, and an outbound/return traversal regression.

## 16. Required artifacts and handoff

Select and visually inspect exactly three final Ardent captures for commit:

1. 1600×900 far-pad approach with the enemy/court destination readable;
2. 1600×900 ward-telegraph grapple interrupt with player, cable, socket, enemy,
   and attack direction legible;
3. 1600×900 stagger/attack or defeat with the court and return route intact.

Rejected experiments, videos, comparison media, raw reports, `output/`, `dist/`,
dependencies, and AppleDouble files remain ignored.

Before handoff run:

```sh
npm run check
npm run build
git diff --check
find . -name '._*' -not -path './node_modules/*' -not -path './.git/*'
```

Update `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/HANDOFF.md`,
`progress.md`, and `public/progress.json` with measured facts and the critic's
actual verdict. Stage narrowly. Local checkpoint commits are allowed; do not
push without the owner's explicit approval.
