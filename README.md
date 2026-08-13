# Ardent Isle

Ardent Isle is a strict-voxel isometric action-survival mystery. This repository
contains the accepted browser-native Slice 0/1 world foundation, the
keyboard-complete Slice 2A player/fixed-anchor grapple proof, and the active
Slice 2B grounded-combat proof branch.

The current question is deliberately narrow:

> Can a first-time player cross the Retrieval Span, read and defeat one
> grounded strict-voxel foe with a trustworthy primary chain and dodge, then
> deliberately grapple-strip its ward to cancel a telegraphed strike?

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

Open:

- Game: http://127.0.0.1:5173/
- Live build record: http://127.0.0.1:5173/progress.html

The in-game control card is the authority for controls in the current build.
Keyboard uses WASD or arrow keys to move, Space to grapple, J for primary, and K
for dodge. Gamepad mapping is left stick/D-pad, R2 grapple, X primary, and B
dodge. The accessibility card retains Hold/Toggle grapple, reduced camera
motion, and mute. Physical-controller feel remains an observed hardware gate.

## Validate

~~~sh
npm run check
npm run build
npm run smoke:input
ARDENT_URL='http://127.0.0.1:5173/?debug=1' npm run acceptance:grapple
ARDENT_URL='http://127.0.0.1:5173/?debug=1' \
  ARDENT_RUN_LABEL=local-slice2a npm run benchmark:grapple
git diff --check
find . -name '._*' -not -path './node_modules/*' -not -path './.git/*'
~~~

The final command must print nothing before a checkpoint is staged. Generated output, dependencies, AppleDouble sidecars, and local licensed assets are not source.

## Current architecture

- Three.js 0.179.x, TypeScript, and Vite; no runtime service or account.
- Stable world seed and integer chunk coordinates are authoritative.
- Chunk content is pure data before it becomes a live Three.js object.
- Terrain and repeated detail use batched or instanced geometry with shared palette-role materials.
- Collision uses cheaper authored height/occupancy data than the render mesh.
- An orthographic follow camera frames depth and landmarks while fog conceals, rather than exposes, the finite boundary.
- Production input feeds one 60 Hz player-action authority: Grounded, Seeking,
  Firing, Pulling, Landing, Falling, and Recovering. Slice 2B extends this same
  authority with attack, dodge, and Hitstun; no enemy may write player motion.
- Fixed-anchor selection and trajectory are pure world-space decisions. Live
  Three.js objects never own target, landing, recovery, or route truth.
- Resident-anchor evidence and immutable voxel/heightfield queries are cached by
  stable world revision/input; caches do not change targeting or collision truth.
- Every production attempt emits one immutable receipt with input edges, phase
  stamps, selection, sweeps, chunk snapshots, anchor integrity, literal 250 ms
  prehistory, and exactly 30 settled render frames.
- The tether is one fixed-capacity 24-instance batch. Grapple brackets and the
  landing punctuation share one existing fixed-capacity anchor batch and material;
  the final settled sample uses 16 anchor instances without another mesh.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for contracts and exact instrumentation.

## Authority and provenance

The owner-authored vision is frozen in [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md), with an explicit Three.js browser override for the current slices. [docs/PROVENANCE.md](docs/PROVENANCE.md) records what may be adapted from AgentVille and what is prohibited.

AgentVille is reference-only and must not be modified. Its farm, Skill Forge, curriculum, teaching interface, work-order systems, fixed-grid architecture, and local MEGAVOX models do not belong in Ardent Isle.

## Status

[docs/HANDOFF.md](docs/HANDOFF.md) is the technical handoff. [progress.md](progress.md) is the human-readable work log, and the live page reads [public/progress.json](public/progress.json).

The Slice 2A keyboard path is implementation-complete: 176 focused tests and the build
pass; five runnable semantic scenarios pass; the 120-second headed Chrome 151 /
Apple M4 Metal authority run passes 21 exact action receipts, 59.49 final rolling
FPS, 18.4 ms frame p95, 18.5 ms action-window p95, 0.20 ms target-query p95, and
0.30 ms grapple-update p95. Three exact 1600 by 900 Retrieval Span captures are
selected and inspected under `public/captures/`.

The final fresh critic still returns **FAIL**. One post-repair critic completed
the uncoached crossing, action, and recovery but found the landed route blended
into surrounding terrain; the landing-closure critic then failed to reach the
Span at all. Tunic won the blind comparison, and the dominant remaining gap is
uncoached route/action legibility. Native blur evidence is blocked because
automated Chrome retained document focus, and physical-controller acceptance is
blocked because no controller was present. These are reported as blocked, never
inferred from synthetic input.

The Slice 2A implementation is checkpointed locally as `68c4653`; its browser
acceptance harnesses and three inspected captures are checkpointed as `56f101c`.
Final hygiene removed 334 working-tree AppleDouble metadata files plus 20 more
from Git metadata, after which `git fsck --full --no-reflogs` passed with only
ordinary unreachable work objects. Slice 2B begins from the clean `2119887`
checkpoint on isolated branch `codex/player-combat-proof`; its contract is
locally checkpointed and implementation evidence is pending. Both branches are
intentionally unpushed.

No push is authorized by the current mission.
