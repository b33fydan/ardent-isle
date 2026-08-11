# Ardent Isle live build record

Updated: 2026-08-11 17:31 EDT

## Owner request, condensed

Build Ardent Isle as a mysterious, tactile, beautiful, quietly unsettling strict-voxel isometric action-survival game for the browser, with Tunic as a quality bar rather than a copying target. Decompose quality into independently judged pieces, use separate builders and harsh fresh-context critics who inspect the actual running game, return the single biggest gap, and repeat. Maintain a live progress page.

The authoritative bounded implementation prompt narrows this checkpoint to Slice 0 and Slice 1:

- Repository authority, provenance, and strict-voxel style kernel.
- Deterministic world-scale rendering and chunk streaming.
- Minimum debug movement and isometric follow camera.
- Two authored landmarks, no visible board edge, focused smokes, 1600 by 900 capture, and honest performance evidence.
- No combat, grapple, crafting, Hallucinations, Drift, day/night, or Generation progression yet.

## Current stage

World/style foundation is running on codex/world-style-foundation. Seventeen focused tests, typecheck, production build, and diff checks pass. The first browser harness crossed eight boundaries with zero missing ground or digest failures. Wave 1's fresh critic found a real production input hard failure: quick key taps can be lost between fixed updates. That one gap is in focused repair before visual parity work resumes.

## Pieces and gates

- [x] Freeze Ardent Isle identity and browser override in docs/PRODUCT_SPEC.md.
- [x] Audit AgentVille visual primitives and prohibit farm/teaching/MEGAVOX transfer.
- [x] Define deterministic chunk, state, rendering, collision, and instrumentation contracts.
- [x] Create the live progress surface and source-controlled JSON feed.
- [x] Boot the real Three.js entry without console or script errors.
- [x] Verify strict cuboid geometry, shared palette-role materials, face shading, lighting, shadow, and fog contracts in focused tests.
- [x] Verify deterministic chunk descriptor hashes and idempotent lifecycle.
- [ ] Repair quick-tap sampling, then re-run a fresh production-input two-boundary traversal.
- [ ] Inspect starting and traversal views for a player silhouette, two landmarks, depth, and no outer edge.
- [ ] Record the complete 1600 by 900 browser metrics ledger.
- [ ] Run a fresh paired visual critic under docs/REVIEW_PROTOCOL.md.
- [ ] Apply one focused whole-slice coherence polish pass.
- [ ] Run npm checks, production build, git diff --check, dependency/network audit, and AppleDouble staged-path audit.
- [ ] Update docs/HANDOFF.md with final evidence and next player-action/grapple deep dive.

## Checkpoints

### 2026-08-11 — Authority and provenance

- Confirmed repository /Volumes/beefybackup/ardent-isle, remote b33fydan/ardent-isle, branch codex/world-style-foundation, and base c07330c.
- Preserved the full product vision under the Ardent Isle identity.
- Recorded Three.js/browser authority for the current slices.
- Audited owner-authored visual candidates and excluded AgentVille architecture and local MEGAVOX assets.
- Defined exact runtime instrumentation and fresh critic protocol.

### 2026-08-11 — First integrated runtime and critic

- Passed 17/17 focused tests, strict TypeScript, production multipage build, and `git diff --check`.
- Moved approximately 73–89 ms chunk generation off the main thread into two workers; one completed geometry is committed per fixed update.
- The first held-input browser route crossed eight boundaries with 25 visible chunks, 40 draw calls, 15,976 triangles, 83 scene objects, zero missing ground, and zero content-digest failures.
- Visually inspected both traversal captures. They are functional evidence, not final presentation captures.
- Wave 1 fresh critic reported one hard gap: quick production key presses can rotate/animate without dependable movement because they can fall between fixed samples.
- Sent that exact gap to a dedicated input builder. No later-slice system was added.

### Next update

Re-run Wave 1 acceptance after the input buffer lands, then start a fresh visual critic on the actual running traversal and repair only its single highest-leverage presentation gap.
