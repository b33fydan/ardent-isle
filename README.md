# Ardent Isle

Ardent Isle is a strict-voxel isometric action-survival mystery. This repository currently contains the browser-native Slice 0/1 proof: a reusable visual kernel and a deterministic, chunk-streamed world that feels larger than the camera.

The immediate question is deliberately narrow:

> Can AgentVille's warm, tactile strict-voxel craft survive inside a larger player-controlled world without becoming a floating board?

Combat, grapple, crafting, Hallucinations, Drift, day/night, and Generation progression are later slices. They are described in the product vision, but they are not authorized in this build.

The implementation-ready next-slice contract is
[`docs/SLICE-2-PLAYER-GRAPPLE-SPEC.md`](docs/SLICE-2-PLAYER-GRAPPLE-SPEC.md).
It deliberately scopes Slice 2A to production movement and fixed-anchor grapple
traversal; it does not authorize implementation or begin combat.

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

## Validate

~~~sh
npm run check
npm run build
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

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for contracts and exact instrumentation.

## Authority and provenance

The owner-authored vision is frozen in [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md), with an explicit Three.js browser override for the current slices. [docs/PROVENANCE.md](docs/PROVENANCE.md) records what may be adapted from AgentVille and what is prohibited.

AgentVille is reference-only and must not be modified. Its farm, Skill Forge, curriculum, teaching interface, work-order systems, fixed-grid architecture, and local MEGAVOX models do not belong in Ardent Isle.

## Status

[docs/HANDOFF.md](docs/HANDOFF.md) is the technical handoff. [progress.md](progress.md) is the human-readable work log, and the live page reads [public/progress.json](public/progress.json).

No push is authorized by the current mission.
