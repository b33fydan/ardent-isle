# Ardent Isle

Ardent Isle is a strict-voxel isometric action-survival mystery. This repository
contains the accepted browser-native Slice 0/1 world foundation, the completed
Slice 2A player/fixed-anchor grapple proof, and the implemented Slice 2B
grounded-combat proof.

The current question is deliberately narrow:

> Can a first-time player cross the Retrieval Span, read and dodge one grounded
> strict-voxel foe, deliberately grapple-strip its raised ward to cancel a later
> telegraphed strike, and defeat it with a trustworthy primary chain?

[`docs/SLICE-2B-GROUNDED-COMBAT-SPEC.md`](docs/SLICE-2B-GROUNDED-COMBAT-SPEC.md)
is the active contract. It adds only one two-step primary chain, one directional
dodge, one enemy, one grapple-interrupt tell, fixed health/recovery, and one
existing-road court. Crafting, loot, progression, multiple enemies, ranged
combat, Hallucinations, Drift, day/night, and Generation progression remain out.

## Run

Requirements: a current Node.js LTS release and npm.

~~~sh
COPYFILE_DISABLE=1 npm ci
npm run dev
~~~

The default local surfaces are:

- Game: http://127.0.0.1:5173/
- Live build record: http://127.0.0.1:5173/progress.html

The current isolated handoff instance runs from `/tmp/ardent-isle-slice2b` on
branch `codex/player-combat-proof`:

- Game: http://127.0.0.1:5176/
- Live build record: http://127.0.0.1:5176/progress.html

The in-game control card is the authority for controls in the current build.
Keyboard uses WASD or arrow keys to move, Space to grapple, J for primary, and K
for dodge. Gamepad mapping is left stick/D-pad, R2 grapple, X primary, and B
dodge. The accessibility card retains Hold/Toggle grapple, reduced camera
motion, and mute. Physical-controller feel remains an observed hardware gate.

## Validate

Start the real Vite entry first, then use its printed port for `ARDENT_URL`.

~~~sh
npm run check
npm run build
npm run smoke:input
ARDENT_URL='http://127.0.0.1:5176/?debug=1' npm run acceptance:combat
ARDENT_URL='http://127.0.0.1:5176/?debug=1' npm run benchmark:combat
git diff --check
find . -name '._*' -not -path './node_modules/*' -not -path './.git/*'
~~~

The final command must print nothing before a checkpoint is staged. Generated
output, dependencies, AppleDouble sidecars, and local licensed assets are not
source.

## Current architecture

- Three.js 0.179.x, TypeScript, and Vite; no runtime service or account.
- Stable world seed and integer chunk coordinates are authoritative. Chunk and
  encounter definitions are plain data before they become live Three.js views.
- Terrain and repeated detail use batched or instanced geometry with shared
  palette-role materials. Collision uses cheaper authored height/occupancy data.
- Production input feeds one 60 Hz player-action authority. The Slice 2A states
  remain intact, and Slice 2B adds `AttackWindup`, `AttackActive`,
  `AttackRecovery`, `Dodging`, and `Hitstun`; no enemy writes player motion.
- Each fixed update plans a read-only combat threat, lets the player authority
  emit closed intents, then commits the encounter once. Presentation, audio,
  camera, debug text, and receipts consume snapshots only.
- The Cinder Court is one zero-terrain-edit encounter owned by chunk `-3:-3`,
  digest `cinder-court-v1:a015d63f`. Defeat survives owner-chunk unload/reload
  and page reload by stable encounter ID and digest.
- Fixed traversal anchors and transient combat sockets share a discriminated
  targeting path. A legal ward socket temporarily wins priority, interrupts the
  telegraph without damage or pull, and never changes traversal-anchor truth.
- Grapple and combat use separate immutable receipt ledgers. The combat receipt
  retains production input, phase/hit truth, persistence comparisons, literal
  250 ms render prehistory, and exactly 30 settled frames.
- The enemy is one fixed-capacity strict-cuboid `InstancedMesh` using one
  constructor-time cuboid geometry and an existing shared palette material.
  Combat camera and local audio remain
  bounded, muted/reduced-motion aware, and gameplay-read-only.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the ownership and
instrumentation contracts.

## Authority and provenance

The owner-authored vision is frozen in [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md),
with an explicit Three.js browser override for the current slices.
[docs/PROVENANCE.md](docs/PROVENANCE.md) records what may be adapted from
AgentVille and what is prohibited.

AgentVille is reference-only and must not be modified. Its farm, Skill Forge,
curriculum, teaching interface, work-order systems, fixed-grid architecture,
and local MEGAVOX models do not belong in Ardent Isle.

## Status

[docs/HANDOFF.md](docs/HANDOFF.md) is the technical handoff. [progress.md](progress.md)
is the human-readable work log, and the live page reads
[public/progress.json](public/progress.json).

Slice 2B is implementation- and browser-authority-complete, but not visually
closed. The current source passes 305 focused tests and the production build.
The refreshed 127.499-second, 1600 by 900 headed Chrome smoke crossed four
chunk boundaries from spawn, completed visible damage and zero-health recovery,
a production-key ward interrupt, a J/J chain, a separate normal no-interrupt
dodge/defeat, owner unload/reload, page reload persistence, and Slice 2A
outbound/return traversal with no recorded browser or runtime error.

The final-source Chrome 151 / Apple M4 Metal benchmark measured 153.081 seconds
(147.633 seconds before page reload). It completed ten production zero-health
resets, 53 enemy attack starts, 11 directional dodges with invulnerable contacts,
11 two-step primary chains, ten ward interrupts, 30 sourced hits, a final
no-interrupt defeat, persistent owner
and page reload equality, and outbound/return traversal. Its combat receipt held
18.2 ms frame p95 and zero frames above 25 ms. The final rolling sample measured
60.021 FPS / 18.3 ms p95 with 45 calls, 11,898 triangles, 91 objects, and four
materials at the combat court.

Three refreshed exact 1600 by 900 Slice 2B captures are selected and visually
inspected under `public/captures/`. The interrupt frame is tied to a passive
running-build manifest that records production Space input, the selected combat
socket, a taut latch, `Staggered` update zero, and 4.632-millisecond image/state
correlation.

Both fresh Slice 2B critics returned **FAIL**. After one bounded readability
repair, the second uncoached critic passed the route and read the K dodge, but
could not reliably attribute close-range hit, damage, or ward-interrupt outcomes.
The one remaining dominant gap is combat silhouette separation: at engagement
distance, the player, Watcher, tell, ward, strike/result poses, monument, and
foreground still merge in the composite. The inherited Slice 2A critic failure
remains historical evidence. Physical-controller acceptance is blocked because
no controller was present; synthetic gamepad tests prove mapping, not feel.

Source and evidence are checkpointed locally at `ae8878d` and `f4670aa`.
This documentation closure is recorded in the current handoff commit. The
branch is local-only and unpushed; no push is authorized by the current mission.
