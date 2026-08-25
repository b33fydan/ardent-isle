# Ardent Isle repository rules

These instructions apply to the entire repository.

## Authority

Resolve conflicts in this order:

1. The owner's latest explicit request.
2. The approved Slice 3A mission in this file and
   docs/SLICE-3A-ARCHIVE-RETURN-FIRST-NIGHT-SPEC.md, including the owner's
   walking-camera stability amendment.
3. The completed Slice 2B mission in
   docs/SLICE-2B-GROUNDED-COMBAT-SPEC.md.
4. The completed Slice 2A contract in
   docs/SLICE-2-PLAYER-GRAPPLE-SPEC.md and its checkpoint in docs/HANDOFF.md.
5. docs/PRODUCT_SPEC.md for the wider product vision.
6. AgentVille only as audited visual reference.

The current platform override is authoritative: Slice 0 and Slice 1 are a Three.js, TypeScript, Vite browser proof. The source concept's Godot/native assumption is historical context, not an instruction for this branch.

`docs/SLICE-3B-CONTEXT-ARCHIVE-COMPRESSION-SPEC.md` is a draft proposal, not
implementation authority. It enters the authority order only after explicit
owner approval and a corresponding update to this file.

## Bounded mission

The owner approved implementation of the bounded Slice 3A First Return / Beacon
Night proof on 2026-08-24. The completed Slice 0/1 world, Slice 2A
player/fixed-anchor grapple, and Slice 2B grounded-combat runtime remain the
foundation. Gate 0's walking half passed and its combat-readability half failed.
On 2026-08-25 the owner explicitly instructed Codex to commit, push, and proceed
to the next slice. That latest request overrides the original Gate 0 stop for
this branch; the failed combat-readability verdict remains explicit acceptance
debt and may not be rewritten as a pass.

Build only:

- Gate 0's walking-camera stability fix and single bounded combat-readability
  repair. Both require focused tests and fresh exact-1600-by-900 running-build
  evidence before any return/night system source begins.
- One keyboard/gamepad context interaction, one collect-once Ward Ember, one
  authored Archive Threshold 3-by-3 placement zone, and one non-colliding
  Grounding Beacon.
- One event-gated dusk return, dusk arming, First Night, Ash Prowler, one
  zero-damage Beacon stagger pulse, and permanent First Dawn.
- Exact-two encounter coordination, scalar persistence/migration, strict-voxel
  presentation, local audio, accessibility, bounded receipts, honest
  instrumentation, focused checks, production-input play, and fresh criticism.

Do not implement inventory, loot, crafting, general construction, recurring
time, waves, survival meters, Hallucinations, Context, Drift, Generations,
another weapon, grapple-combat behavior, another region, or any wider system in
the spec's exclusions. The owner override unlocks only the already-approved
Ward Ember, Archive Threshold, Beacon, dusk, and First Night sequence; it does
not authorize another combat-repair wave or any broader product system.

## Slice 3B draft branch

The owner's 2026-08-25 request to commit, push, and proceed authorizes a bounded
next-slice contract on `codex/slice3b-context-compression-proof`. On this branch,
build only the contract and its audits. Do not edit gameplay source, add world
facts, migrate saves, change input, or begin Context/Archive implementation
until both conditions are met:

1. the owner explicitly approves the Slice 3B contract; and
2. the remaining Slice 3A acceptance debt is closed or the owner explicitly
   accepts or waives each open item.

The draft must keep the inherited close-range combat-readability failure, clean
no-fixture Slice 3A loop, reload matrix, receipt-global observer gap, selected
capture/critic gap, and physical-controller block visible. Drafting Slice 3B may
not silently convert any of them into a pass.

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
