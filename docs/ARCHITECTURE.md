# Slice 0/1 architecture and measurement contract

Status: implementation contract for branch codex/world-style-foundation  
Platform: Three.js 0.179.x, TypeScript, Vite, desktop-class WebGL2 browser  
Scope: strict-voxel style kernel plus deterministic world-scale streaming proof

## Proposed architecture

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

player input -> debug movement -> world position -> follow camera
                                      |
                                      +-> desired chunk set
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

### Debug player and follow camera

The debug player exists only to measure world scale. Movement resolves on the XZ plane against cheap authored height/occupancy data. The player silhouette remains strict voxel.

The camera is orthographic, follows with bounded damping, looks along a fixed authored isometric axis, and frames enough foreground and horizon depth to reveal paths and landmarks. Fog and landform composition hide the finite perimeter; they may not conceal missing chunks near the player.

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

### Capture protocol

- Browser viewport: exactly 1600 by 900 CSS pixels.
- Device scale factor: record it.
- Start from a cold page load, then allow shaders and chunks to warm.
- Capture one starting composition and one traversal composition.
- The accepted capture must show the player silhouette, two recognizable landmarks, layered depth, lighting, shadows, and no visible outer edge.
- A human or vision-capable reviewer must inspect the images. File existence is not visual proof.

## Pass discipline

The target is 60 FPS at 1600 by 900 on the development Mac. A green performance gate requires real-browser measurements, the hardware/browser identification, and disclosed transition spikes. Placeholder values and headless synthetic loops remain pending.
