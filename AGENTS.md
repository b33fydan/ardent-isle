# Ardent Isle repository rules

These instructions apply to the entire repository.

## Authority

Resolve conflicts in this order:

1. The owner's latest explicit request.
2. The bounded Slice 2A mission in this file and
   docs/SLICE-2-PLAYER-GRAPPLE-SPEC.md.
3. The completed Slice 0/1 handoff in docs/HANDOFF.md.
4. docs/PRODUCT_SPEC.md for the wider product vision.
5. AgentVille only as audited visual reference.

The current platform override is authoritative: Slice 0 and Slice 1 are a Three.js, TypeScript, Vite browser proof. The source concept's Godot/native assumption is historical context, not an instruction for this branch.

## Bounded mission

The owner approved implementation of the Slice 2A player/fixed-anchor grapple
proof on 2026-08-12. `docs/SLICE-2-PLAYER-GRAPPLE-SPEC.md` is the implementation
contract. The accepted Slice 0/1 runtime remains the foundation.

Build only:

- Production ground movement and a single-authority player-action state graph.
- Deterministic fixed-anchor target selection, cable flight, controlled pull,
  release, falling, landing, and safe recovery.
- One authored cross-chunk Retrieval Span on the Gate-to-Crown road.
- Strict-voxel grapple presentation, bounded camera composition, local audio,
  controller parity, accessibility, action receipts, and honest performance
  instrumentation.
- Focused automated checks, observed keyboard and physical-controller play,
  fresh running-build criticism, exact 1600 by 900 captures, and live progress.

Do not implement attack, dodge, combat, enemies, damage, stamina, grapple-combat,
free swinging, jumping, object pulling, Tokens, crafting, construction,
Hallucinations, Drift, day/night, Generation progression, a second environment,
or broad content systems.

## Visual contract

- Strict voxel means axis-aligned cuboids and voxel-built silhouettes. Do not substitute smooth, rounded, or pointy pseudo-low-poly forms.
- Face-value separation must remain readable before post-processing.
- Use palette roles and shared materials, not ad hoc per-object colors and materials.
- Preserve a warm directional key, cool fill, readable cast/contact shadows, and bounded atmospheric depth.
- Landmarks must compose across chunk boundaries. Neither the starting view nor the traversal view may expose a board edge.
- Motion and feedback should be chunky, restrained, deterministic where practical, and subordinate to world readability.
- Ardent Isle must be an original product. Tunic is a quality bar for composition, tactile readability, mystery, and finish, never a source of copied art, level geometry, names, audio, text, or assets.

## World and performance contracts

- Stable inputs must produce equivalent chunk content at equivalent world coordinates.
- World facts are plain serializable data, independent of live Three.js objects.
- Terrain and repeated decoration must use merged or instanced geometry. Never create one scene object and one material per micro-voxel.
- Materials are shared by palette role.
- Collision and walkability data are simpler than render geometry.
- Chunk load/unload must be idempotent. Returning to a coordinate may not duplicate landmarks, lose state, or drift transforms.
- Record renderer calls, triangles, geometries, textures, scene object count, visible instance count, active chunk count, collision cost, frame-time percentiles, and transition behavior during the representative run.
- Target 60 FPS at 1600 by 900 on the development Mac, but report measurements and spikes honestly.

## Provenance and repository hygiene

- Never edit /Volumes/beefybackup/AgentVille.
- Read docs/PROVENANCE.md before adapting any AgentVille idea.
- Never copy AgentVille's Game, GameUI, GridManager, Tile, Skill Forge, curriculum, teaching UI, work orders, NPC simulation, farm persistence, or fixed camera/grid architecture.
- Never commit anything from AgentVille's assets/megavoxpack_local_preview directory. MEGAVOX models are local licensed material and prohibited here.
- Do not add a dependency, network call, telemetry, account, API key, runtime model, or CDN asset.
- Do not commit node_modules, dist, generated caches, or AppleDouble sidecars. Only the explicitly selected, visually inspected 1600 by 900 Ardent proof captures under `public/captures/` may be committed; rejected experiments and third-party comparison media remain ignored.
- On the external volume, prefix copy/install commands with COPYFILE_DISABLE=1 where applicable and audit for sidecars before staging.
- Preserve unrelated owner changes. Stage narrowly. Do not push without owner approval.

## Progress and review discipline

- Keep progress.md and public/progress.json current after meaningful implementation, verification, critic, or polish checkpoints.
- A critic must inspect the actual running build or fresh capture. Builder summaries are not evidence.
- Record the critic's verdict and single largest gap. A failed comparison returns one focused brief to the builder.
- Between major waves, use a fresh whole-slice reviewer to identify integration seams.
- Never mark a gate passed from code inspection alone when it requires runtime, visual, traversal, or performance evidence.

## Validation

Run, at minimum:

~~~sh
npm run check
npm run build
git diff --check
find . -name '._*' -not -path './node_modules/*' -not -path './.git/*'
~~~

Before a handoff, launch the real Vite entry, cross at least two chunk boundaries through the production input path, inspect a 1600 by 900 capture, and update docs/HANDOFF.md with measured results.
