# Slice 0/1 foundation + Slice 2A action architecture and measurement contract

Status: implemented contract for branch codex/player-grapple-proof

Platform: Three.js 0.179.x, TypeScript, Vite, desktop-class WebGL2 browser

Scope: accepted strict-voxel style kernel plus deterministic world-scale
streaming foundation for the active Slice 2A player/grapple contract

## Runtime architecture

The browser renderer is a disposable view of a stable world model:

~~~text
stable seed + integer ChunkCoord
              |
              v
      pure chunk descriptor  <---->  persistent WorldStateStore
              |
              v
       chunk render builder  ----->  shared palette materials
              |                       instanced/merged voxel geometry
              v
       live chunk registry   <---->  streaming radius from player chunk
              |
              +----> cheap walkability / height collision
              +----> instrumentation and transition receipts

production input -> single player action authority -> world position -> follow camera
                         |                    |              |
                         |                    |              +-> desired chunk set
                         |                    +-> grapple receipts / action timings
                         +-> fixed anchor selection / trajectory / recovery
~~~

Logical boundaries matter more than file count:

### Style kernel

Owns cuboid geometry, face-value rules, palette roles, material reuse, lighting intent, fog, shadow budgets, and voxel feedback primitives. Geometry is strict cuboid construction. Variation comes from scale, placement, stepped silhouettes, palette roles, and authored composition rather than smooth primitives.

### Deterministic world model

A ChunkCoord is an integer pair. The stable world seed plus ChunkCoord produces a plain ChunkDescriptor containing terrain heights, palette roles, authored landmark membership, decoration placements, and collision proxies. Generation must not read camera state, elapsed time, object identity, or load order.

Equivalent inputs must hash to equivalent descriptors. Authored landmarks use stable world coordinates and IDs so they cannot duplicate when adjacent chunks load.

### World state store

Stores stable facts keyed by world coordinate or stable entity ID. It owns no THREE.Object3D, Material, BufferGeometry, DOM node, or callback. Unloading a chunk removes its live view but not its facts.

For this slice, a cross-boundary receipt should preserve at least:

- Player world position and resolved chunk coordinate.
- Deterministic descriptor hash for every revisited chunk.
- Stable landmark IDs and transforms.
- Any deliberately mutated proof flag used by the lifecycle smoke.

### Renderer and chunk lifecycle

The chunk manager computes a desired coordinate set from the player's current chunk. It diffs desired versus resident sets, builds new chunks, and disposes departed chunk-owned resources without touching shared resources.

Repeated terrain and decoration use THREE.InstancedMesh or merged BufferGeometry grouped by shared palette role. A chunk may own a small number of scene nodes; it may not own one node or material per voxel.

Chunk lifecycle invariants:

1. ensure(coord) is idempotent.
2. release(coord) is safe once and leaves shared materials intact.
3. ensure after release reproduces the same descriptor hash.
4. One stable landmark ID exists at most once in the live registry.
5. The desired set is complete before a traversal frame can reveal absent ground.

### Production player and follow camera

Movement resolves on the XZ plane against cheap authored height/occupancy data.
The player silhouette remains strict voxel. Production input buffers keyboard or
controller edges until one fixed update consumes them exactly once.

The camera is orthographic, follows with bounded damping, looks along a fixed authored isometric axis, and frames enough foreground and horizon depth to reveal paths and landmarks. Fog and landform composition hide the finite perimeter; they may not conceal missing chunks near the player.

### Slice 2A action authority

One discriminated `PlayerActionController` owns movement for every 60 Hz fixed
update. The implemented states are `Grounded`, `Seeking`, `Firing`, `Pulling`,
`Landing`, `Falling`, and `Recovering`; there is no second controller or view-side
position writer.

~~~text
Input.sample()
    |
    v
PlayerActionController
    +--> Grounded / Seeking: ProductionPlayerMotor.updateGrounded
    +--> Firing / Pulling: pure fixed-step cable and pull samples + voxel sweeps
    +--> Falling: gravity, supported-contact check, recovery-volume truth
    +--> Landing / Recovering: bounded terminal transitions
    |
    v
ProductionPlayerMotor position
~~~

The controller's target decisions are camera-independent. Aim is the shipped
screen/world basis, candidates are resident stable facts, ordering is closed and
deterministic, and a candidate must win for three fixed updates before firing.
Firing and Pulling retain the locked anchor ID, socket, landing point, and digests;
live view state cannot retarget an active action.

### Retrieval Span facts

`src/world/retrievalSpan.ts` owns two traversal pads, two fixed anchors, the
strict-voxel cut, two recovery volumes, and one authored occlusion witness as
serializable data. The canonical route digest is
`retrieval-span-v1:6b157a89`. Chunk descriptors copy those facts into disposable
views, while target/landing/recovery queries read the stable data.

The authored obstruction witness at the Crown is acceptance evidence that a
resident/in-range anchor is still rejected as `occluded`. Closed rejection
reasons distinguish no aim, unavailable target, range, cone, occlusion, invalid
landing, and path blockage rather than collapsing failure into presentation.

### Caches and truth boundary

`GrappleResidentEvidenceCache` memoizes the immutable resident anchor index and
integrity evidence by `WorldView`'s actual anchor-evidence revision. It invalidates
when resident anchor ownership changes, not on a timer or camera frame.

`ImmutableVoxelOccupancyCache` and the terrain-probe heightfield cache memoize
exact stable world-coordinate samples. Their keys include every input needed to
reproduce the answer. They are performance layers only: cache misses and hits
must yield identical target, sweep, landing, and support truth.

Grounded and Seeking share one post-move target query per update. Locked phases
do not recompute dynamic target selection. No cache owns mutable action state or
Three.js object identity.

### Grapple presentation and audio

The tether is one fixed-capacity `InstancedMesh`, at most 24 strict cuboids, built
once and updated in place. Grapple brackets and landing punctuation share one
cuboid geometry, one palette material, and one existing fixed-capacity batch; the
final settled sample uses 16 instances without adding a mesh or material. The
presentation repairs do not change anchor coordinates or target scores.

Firing, latch, tension, release, landing, invalid, and recovery cues use local Web
Audio unlocked by the real entry gesture. Mute and reduced-camera-motion settings
are local accessibility choices. There is no network audio, asset CDN, service,
telemetry, or account.

### Action receipts

`GrappleReceiptLedger` opens one receipt only on a real production
Grounded-to-Seeking edge. Each receipt records:

- Attempt ID, fixed-update/time bounds, input source, and consumed press/release.
- Considered anchors with closed rejection reasons, locked selection, and target
  plus landing descriptor digests.
- Seeking/fire/latch/pull/release/landing/falling/recovering phase stamps.
- Cable and player sweep counts, live anchor-integrity evidence, and latch/landing
  active/desired/resident chunk snapshots.
- Final position, failure/interruption reason, literal 250 ms rendered prehistory,
  and exactly 30 stable rendered frames after the action settles.

Prehistory is retained literally per receipt but excluded from the aggregated
press-to-settlement timing gate. Post-press rendered frames are de-duplicated
before percentiles and threshold counts are calculated.

## Top two technical risks

### 1. Voxel density becomes CPU and draw-call pressure

The attractive failure mode is to model every visible block as an object. That inflates scene traversal, matrix updates, material changes, garbage collection, and chunk transition cost before the GPU becomes the only concern.

Mitigation: shared immutable geometry and materials, instances or merged chunk surfaces, deterministic sparse decoration, disposal accounting, and renderer.info evidence captured during real movement.

### 2. Streaming view state leaks into world truth

If generation or mutation lives in scene objects, unload/reload can duplicate landmarks, reset state, or shift coordinates. Camera-relative placement can also accumulate floating-point drift.

Mitigation: integer chunk coordinates, stable local-to-world transforms, pure descriptor generation, a scene-independent state store, revisit hashes, and an automated route that leaves and re-enters chunks.

## Visual primitives proposed for adaptation

The full decision record is in docs/PROVENANCE.md.

- Adapt face-value separation from AgentVille's owner-authored Voxel.gd into vertex colors or palette-role materials suitable for instancing.
- Adapt its matte, low-specular material intent into a small shared Three.js material registry.
- Adapt the warm key, cool fill, soft shadow, pale atmosphere relationship rather than copying an entire scene setup.
- Adapt jointed cuboid character proportions and readable face planes into a distinct Ardent Isle silhouette.
- Adapt seeded voxel-chip feedback as a pooled browser primitive.
- Reference terrain palette families and authored clustered dressing, but design new island landforms and landmarks.

## Exact performance instrumentation

The production render loop must expose a snapshot suitable for the progress page, test assertions, and handoff. Use performance.now for CPU durations and requestAnimationFrame timestamps for end-to-end frame intervals.

### Frame timing

- Keep a rolling 240-frame interval buffer after a 120-frame warm-up.
- Report current FPS, median frame time, p95, p99, and maximum frame time in milliseconds.
- Record a separate transition window from 250 ms before a player chunk change until the desired resident set is complete and stable for 30 frames.
- Count frames above 16.7 ms, 25 ms, and 50 ms.
- Do not infer browser frame time from a synchronous test loop.
- For grapple actions, separately aggregate each production press through its
  30-frame settled tail. Report p50/p95/p99/max and counts above 25/33/50 ms.
- The Slice 2A action gate is 20 ms p95 and zero action-window intervals above
  25 ms. Full-run spikes remain disclosed separately even when outside actions.

### Renderer

Sample after renderer.render:

- renderer.info.render.calls
- renderer.info.render.triangles
- renderer.info.render.points
- renderer.info.render.lines
- renderer.info.memory.geometries
- renderer.info.memory.textures
- renderer.info.programs length when available

Reset behavior must be explicit. If renderer.info.autoReset is true, sample before Three.js clears the counters.

### Scene and instances

Once per second, traverse the live scene and report:

- Object3D count.
- Mesh and InstancedMesh node counts separately.
- Visible instance capacity and used instance count.
- Shared material count by palette role.
- Active, desired, pooled, building, and retiring chunk counts.

### Collision

Around the player collision/height query, record:

- Proxy or walk-cell count in the active neighborhood.
- Queries per frame.
- Collision CPU milliseconds per frame, plus rolling median and p95.
- Corrections or blocked moves.
- Grapple target-query and whole grapple-update CPU timing: retained last, mean,
  p50, p95, and max. Slice 2A ceilings are 0.25 ms and 0.50 ms p95 respectively.
- Cable and player sweep sample counts per attempt. Do not infer swept collision
  from start/end points alone.

### Chunk transitions and stability

Every player chunk change emits a receipt with:

- From and to ChunkCoord.
- Desired/resident coordinate lists.
- Chunks added, removed, and retained.
- Milliseconds spent generating descriptors and building render data.
- Frames with a missing desired chunk.
- Descriptor hashes before unload and after revisit.
- Live landmark IDs, duplicate count, and transform mismatch count.
- Player world position before and after the transition.

Cross at least two boundaries and revisit one prior chunk in the representative run.

### Action resource budgets

At representative 1600 by 900 settlement, disclose:

- Draw calls at or below 47.
- Triangles at or below 16,500.
- Live scene objects at or below 100.
- Unique materials at or below 5.
- Tether used-instance maximum at or below 24, exactly one pool construction,
  and zero runtime tether allocation.

Anchor brackets and tether voxels may be separate fixed batches because they have
different lifetimes, but neither may become one object/material per voxel or per
anchor. Terrain remains merged per chunk.

### Capture protocol

- Browser viewport: exactly 1600 by 900 CSS pixels.
- Device scale factor: record it.
- Start from a cold page load, then allow shaders and chunks to warm.
- Capture one starting composition and one traversal composition.
- The accepted capture must show the player silhouette, two recognizable landmarks, layered depth, lighting, shadows, and no visible outer edge.
- A human or vision-capable reviewer must inspect the images. File existence is not visual proof.

## Current measured authority

The authoritative Slice 2A report is ignored runtime output at
`output/grapple-benchmark/final-slice2a-landing.json`. Headed system Chrome
151.0.7922.109 on Apple M4 Metal at exact 1600 by 900 ran 120.287 measured
seconds, one deliberate early-release recovery, and ten outbound/return pairs.

- 21/21 expected receipts completed; zero unexpected receipt.
- Literal prehistory minimum: 250.2 ms; settled tail: exactly 30 frames each.
- Action window: 16.7 ms p50, 18.5 ms p95, 18.8 ms max, zero frames above 25 ms.
- Target query: 0.20 ms p95. Whole grapple update: 0.30 ms p95.
- Final rolling window: 59.49 FPS, 18.4 ms p95.
- Representative resources: 45 calls, 12,076 triangles, 90 objects, four
  materials, one 24-instance tether pool, and 16 used anchor/landing instances
  in the existing batch, with zero runtime tether allocation.
- Streaming: 25 active / 49 desired / 49 resident; zero visible missing terrain.
- No console, page, crash, request, HTTP, external-origin, WebSocket, continuity,
  focus, or visibility failure; no recorded long task.

The full rolling window contained one disclosed 51.0 ms interval outside every
action window. It is not erased or reclassified; the action gate passes because
all production press-to-settlement intervals remained at or below 18.8 ms.

## Pass discipline

The target is 60 FPS at 1600 by 900 on the development Mac. A green performance gate requires real-browser measurements, the hardware/browser identification, and disclosed transition spikes. Placeholder values and headless synthetic loops remain pending.

Keyboard implementation is complete, but total Slice 2A closure remains blocked
until native blur is observed in an environment that actually transfers document
focus and physical-controller feel is played on real hardware. Three exact 1600
by 900 source captures are selected and inspected. Fresh closure criticism is no
longer pending: it fails the slice on uncoached route/action legibility, with
Tunic winning blind. Synthetic controller or focus mutation is not acceptable
substitute evidence.
