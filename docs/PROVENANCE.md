# Visual extraction and provenance inventory

Audit date: 2026-08-11  
Audited source: /Volumes/beefybackup/AgentVille  
Source code license observed: AgentVille root MIT license, copyright Daniel Gmys-Casiano, 2026

This audit authorizes techniques and bounded owner-authored code adaptation; it does not authorize bulk copying. The current implementation is an original Three.js translation in a separate repository. AgentVille remains untouched.

## Classification meanings

- Reuse: generic owner-authored data or primitive may be copied with license notice when direct copying is actually useful.
- Adapt: study the owner-authored behavior, then implement a browser-native interface or batching model.
- Reference only: inspect for visual intent; do not transplant code or architecture.
- Local licensed: available only under a separate local license. It must not enter this repository or a commit.

## Inventory

| Candidate | Source | Class | Decision for Ardent Isle |
| --- | --- | --- | --- |
| Face-shaded cuboid mesh | godot/scripts/core/Voxel.gd | Adapt | Preserve readable top, X-side, Z-side, bottom, and lower-contact value separation. Reimplement with Three.js BufferGeometry vertex color or palette-role material data compatible with instancing. Do not carry Godot node creation. |
| Matte material intent | godot/scripts/core/Voxel.gd | Adapt | Preserve high roughness, zero-metallic, restrained-specular intent in a small shared material registry. Never allocate a material per voxel. |
| Warm key / cool fill / pale atmosphere | godot/scripts/core/Game.gd setup around environment and directional lights | Adapt | Preserve the relationship: warm dominant sun, weak cool directional/hemisphere fill, readable soft shadow, bounded pale fog. Tune for Ardent Isle's larger browser world rather than copying the scene. |
| Terrain palette families | godot/scripts/world/Tile.gd terrain colors | Reference only | Use the warm grass, soil, timber, stone, and accent relationships as a starting reference. Create a new named Ardent Isle palette with region roles and contrast checks. Do not copy tile construction. |
| Jointed cuboid character construction | godot/scripts/ai/AgentActor.gd visual builder | Adapt | Reinterpret head/body/limb planes and chunky motion as a distinct player silhouette. Do not copy agent logic, dialogue, state, work behavior, badges, or identity. |
| Seeded voxel-chip burst | godot/scripts/fx/VoxelBurst.gd | Adapt | Reimplement as a pooled, deterministic feedback primitive with browser-native timing. No floating teaching values are needed in this slice. |
| Orthographic camera feel | godot/scripts/camera/CameraController.gd | Reference only | Keep isometric legibility and deliberate easing. Reject farm-centering, pan limits, fixed framing, UI offsets, and grid authority; Ardent Isle follows a moving player across streamed chunks. |
| Authored prop silhouettes | godot/scripts/world/Tile.gd | Reference only | Study cuboid layering and color grouping. Build new trees, stones, ruins, beacon forms, and landmarks from repository-native primitives. |
| Farm world and persistence | godot/scripts/core/Game.gd, world/GridManager.gd, world/Tile.gd | Reference only / prohibited | Do not transplant. The 11 by 9 fixed-grid, per-tile scene, cardinal pathing, and farm save shape are incompatible with streamed world coordinates. |
| Teaching product systems | godot/scripts/ui/GameUI.gd, systems/SkillForge*, curriculum, work-order and NPC systems | Reference only / prohibited | Entirely out of product and architecture scope. No code, labels, flows, or UI patterns enter Ardent Isle. |
| Local MEGAVOX loader | godot/scripts/world/LocalMegavoxAssets.gd | Local licensed / prohibited | The loader identifies local preview assets and therefore marks a boundary; it is not an asset source for Ardent Isle. |
| MEGAVOX models | godot/assets/megavoxpack_local_preview/*.glb | Local licensed / prohibited | Never copy, transform, export, bake, screenshot into shipping art, or commit. |
| AppleDouble files | any ._* path | Prohibited | Filesystem metadata only. Never stage or use as source. |

## Concrete observations used

- Voxel.gd bakes distinct face tints and caches geometry by cuboid size.
- Game.gd uses a warm key color, a much weaker cool fill, soft shadows, pale sky/ground relationships, and bounded fog.
- Tile.gd uses seeded world-space variation but also constructs a dense fixed-grid farm one tile at a time; only the deterministic authored-density lesson transfers.
- VoxelBurst.gd uses a seed and short cuboid arcs, supporting reproducible capture feedback.
- AgentActor.gd proves expressive faces and limbs can remain cuboid, but its simulation and teaching state are inseparable from AgentVille's product.
- LocalMegavoxAssets.gd points to assets/megavoxpack_local_preview. Those models are present locally and are excluded regardless of visual fit.

## Originality rules

- Tunic is a quality comparison, not a provenance source.
- Do not trace or reproduce Tunic maps, compositions, characters, UI, text, sounds, puzzles, or assets.
- Do not make a fox replacement character or imitate Tunic's pointy low-poly silhouette language.
- A critic may compare legally available reference footage or screenshots with Ardent Isle for craft categories. Reference material may not be committed unless its license explicitly permits it.
- New landmarks, island topology, palette names, silhouettes, lore marks, and feedback motifs must originate in this repository.

## Commit audit

Before staging:

~~~sh
git status --short
find . -name '._*' -not -path './node_modules/*' -not -path './.git/*'
git diff --check
git diff --cached --name-only | rg -i 'megavox|agentville|node_modules|dist|(^|/)\._'
~~~

The final command should return no matching staged path. If any candidate's license is uncertain, classify it as local licensed and exclude it until the owner resolves the license.
