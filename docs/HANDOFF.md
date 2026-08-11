# Ardent Isle Slice 0/1 handoff

Updated: 2026-08-11  
Repository: https://github.com/b33fydan/ardent-isle  
Working directory: /Volumes/beefybackup/ardent-isle  
Branch: codex/world-style-foundation  
Base commit: c07330c  
Push status: not authorized

## Mission

Prove a new Three.js browser world can inherit AgentVille's strict-voxel craft without inheriting its farm or teaching architecture. The proof ends at a deterministic chunk-streamed world, minimum traversal player/camera, focused checks, visual capture, and measured browser performance.

Later systems are intentionally absent: combat, grapple, crafting, Hallucinations, Drift, day/night, and Generations.

## Documentation checkpoint

- docs/PRODUCT_SPEC.md preserves the complete concept with the Ardent Isle identity and current browser override.
- docs/PROVENANCE.md records the audited adaptation and prohibition boundary.
- docs/ARCHITECTURE.md freezes world-state, streaming, batching, and performance contracts.
- docs/REVIEW_PROTOCOL.md defines fresh-runtime criticism and blind paired visual comparison.
- AGENTS.md makes those constraints repository-wide.
- /progress.html polls /progress.json without a service or network dependency.

## Run

~~~sh
cd /Volumes/beefybackup/ardent-isle
COPYFILE_DISABLE=1 npm ci
npm run dev
~~~

Expected local surfaces:

- http://127.0.0.1:5173/
- http://127.0.0.1:5173/progress.html
- http://127.0.0.1:5173/progress.json

## Validate before handoff

~~~sh
npm run check
npm run build
git diff --check
find . -name '._*' -not -path './node_modules/*' -not -path './.git/*'
git status --short
~~~

Also perform a production-path browser run at 1600 by 900, cross at least two chunk boundaries, revisit a prior chunk, and visually inspect both starting and traversal captures.

## Evidence ledger

Do not convert any row from pending based on implementation claims alone.

| Gate | Status | Required evidence |
| --- | --- | --- |
| Real entry boots without console/script error | Pending implementation verification | Browser load plus console inspection |
| Strict-voxel style contracts | Pending implementation verification | Automated check plus inspected capture |
| Chunk lifecycle | Pending implementation verification | Focused test and runtime resident-set receipts |
| Cross-boundary state stability | Pending implementation verification | Two-boundary route, revisit hashes, no duplicate landmark |
| No visible outer edge | Pending visual inspection | Starting and traversal captures |
| 1600 by 900 presentation capture | Pending | Inspected image with player, two landmarks, depth, lighting |
| 60 FPS target | Pending measurement | Browser/hardware ID, p50/p95/p99/worst and transition spikes |
| Dependency/network/local asset boundary | Pending final audit | Dependency review, network inspection, staged path audit |
| git diff --check | Pending final run | Command output |
| AppleDouble exclusion | Pending cleanup/audit | No sidecar in staged/source paths |

## Representative-run metrics

Values remain deliberately blank until sampled from the actual browser build.

| Measurement | Result |
| --- | --- |
| Browser and hardware | Pending |
| Viewport and device scale factor | Pending |
| FPS / frame time p50 | Pending |
| Frame time p95 / p99 / maximum | Pending |
| Frames above 16.7 / 25 / 50 ms | Pending |
| Draw calls / triangles | Pending |
| Geometries / textures / programs | Pending |
| Object3D / Mesh / InstancedMesh count | Pending |
| Visible and allocated instance count | Pending |
| Active / desired chunk count | Pending |
| Collision query p50 / p95 | Pending |
| Worst transition build time | Pending |
| Missing-terrain frames | Pending |
| Duplicate landmarks / transform mismatches | Pending |
| Descriptor hash mismatches after revisit | Pending |

## Current risks and cautions

- The repository lives on an external volume and currently produces AppleDouble sidecars during ordinary operations. They must be removed or ignored before staging; never stage them.
- A visually dense strict-voxel world can quietly regress into object-per-cube rendering. Renderer and scene counts are mandatory evidence.
- The owner asked for an open-ended quality loop. Within this checkpoint, that loop may polish only style, world scale, traversal presentation, streaming, and coherence. Later systems remain out of scope.
- A Tunic-level claim requires fresh paired visual and runtime criticism under docs/REVIEW_PROTOCOL.md. No such claim should be made from builder self-review.

## Next bounded action after acceptance

Commission the player-action and grapple deep dive. It should specify the movement/action state graph, target selection truth, attach/pull/release invariants, interruption rules, camera dependencies, tuning variables, and deterministic human/automated acceptance tests before Slice 2 implementation begins.

Do not begin that slice from this branch without owner approval.
