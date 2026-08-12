# Ardent Isle — Product Vision and Build Specification

> **Authoritative adaptation note — 2026-08-11**
>
> This file is adapted from the owner-authored concept source at
> `/Volumes/beefybackup/AgentVille/docs/concepts/PROJECT-DRIFT-VISION-SPEC.md`.
> The working identity is now **Ardent Isle**. The current owner request overrides the
> source document's Godot/native assumption for **Slice 0 and Slice 1 only**: this proof
> is implemented in Three.js, TypeScript, and Vite for desktop-class browsers. The
> later-slice action-survival, mystery, construction, Drift, and Generation vision is
> preserved here as product direction. The owner has authorized an implementation-ready
> **Slice 2A player/fixed-anchor grapple specification**, but not its implementation;
> `docs/SLICE-2-PLAYER-GRAPPLE-SPEC.md` is the narrow authority for that next proof.
> AgentVille is visual reference only and must not be modified.

- **Status:** Concept checkpoint for a new game
- **Working title:** Ardent Isle
- **Vision-source engine:** Godot 4.6.x
- **Current Slice 0/1 implementation:** Three.js 0.179.x + TypeScript + Vite
- **Current target:** Desktop-class browsers (WebGL2)
- **Source of visual DNA:** AgentVille
- **Repository decision:** Create a separate repository; do not develop this as an AgentVille branch

## 1. Decision summary

Ardent Isle is a strict-voxel isometric action-survival adventure. The player explores and fights through a persistent authored world, uses a grapple as both a traversal weapon and a retrieval metaphor, gathers resources, builds a home, and survives nights when ungrounded parts of reality produce Hallucinations.

The hero believes they are a chosen guardian receiving instructions from a mysterious Voice. They do not know they are an AI agent. Their apparent terminal ailment is **Drift**: the world is changing beyond the distribution they were built to understand, while accumulated degradation makes their internal representation less reliable. The player seeks a cure before Collapse.

Failure begins a new **Generation**. A successor awakens with improved capabilities and selected knowledge compressed by the previous hero into the Archive. This creates a finite single-player roguelite structure that can later support authored Seasons without requiring a live-service model or forced online wipes.

### Decisions made

- Preserve AgentVille's strict-voxel visual identity, not its farm-simulation architecture.
- Build the new game in a new repository because its player controller, world streaming, combat, construction, persistence, and run structure are fundamentally different.
- Treat AgentVille as the audited source for reusable visual primitives, palette logic, lighting values, character construction techniques, and feedback language.
- Keep runtime behavior local-first and deterministic where practical. The AI fiction does not require an LLM, network connection, or generative runtime.
- Target desktop-class browsers first for the current proof. Native packaging remains a later product decision.
- Begin with one complete 15–20 minute Generation Zero loop, not a broad content build.

## 2. North-star promise

> Protect a voxel world from things that become real when nobody can prove they are false.

### Player-facing pitch

Ardent Isle is an isometric voxel action-survival game where you explore and fight by day, grapple through a handcrafted world, gather materials, and build a home capable of surviving the night. As reality begins to contradict itself, you must recover evidence, preserve memory, and find a cure for an ailment you do not yet understand.

### Deeper reading

Under its fantasy surface, the world follows the architecture of an AI agent: tokens constrain action, context limits working memory, the Archive provides long-term retrieval, tools extend capability, evidence grounds claims, and unsupported gaps produce Hallucinations. The player gradually discovers that the Voice's prophecies are instructions and that the hero is one execution in a succession of model generations.

## 3. Product hypothesis

The game succeeds if both of these readings work independently:

1. A nontechnical player experiences a responsive voxel action adventure about memory, survival, strange monsters, and an existential mystery.
2. An AI-literate player recognizes tokens, context, retrieval, grounding, tool use, drift, prompt injection, traces, and model generations without those concepts becoming a collection of jokes.

If the fantasy layer is confusing without AI knowledge, the mechanic is not ready. If the AI layer has no mechanical consequence, it is decoration rather than design.

## 4. Design pillars

### 4.1 Strict voxel, authored beauty

- Terrain, architecture, characters, equipment, enemies, pickups, and visible effects use voxel or cuboid construction.
- Strong face shading, warm key light, cool fill, readable silhouettes, restrained materials, and chunky motion preserve AgentVille's identity.
- The world is authored from reusable chunks and landmarks rather than generated as undifferentiated noise.
- No smooth, pointy character language is introduced to imitate another isometric adventure game.

### 4.2 Responsive action first

- Movement, attacks, dodge, grapple, hit confirmation, and camera behavior must feel trustworthy before survival depth is added.
- Drift may challenge the hero's interpretation of the world, but it never randomly drops inputs, changes control bindings, fabricates damage, or makes basic movement unreliable.
- Combat outcomes remain legible: anticipation, active frames, recovery, hit reactions, and damage sources are visible and testable.

### 4.3 Build a home, not an inventory spreadsheet

- The home is shelter, expression, persistent memory, crafting station, and defensive anchor.
- Construction choices visibly change survival odds.
- Survival pressure creates expeditions and meaningful returns; it does not require constant hunger-bar maintenance.
- The Archive persists across Generations so failure preserves authored progress and player understanding.

### 4.4 One mechanic, many meanings

The grapple connects traversal, combat, gathering, building, puzzles, and the game's retrieval metaphor. It should receive depth before additional movement powers are introduced.

### 4.5 Mystery through evidence

- The game does not open by announcing that the hero is an AI agent.
- Players infer the truth from repeated runs, contradictory instructions, old traces, prior hero remains, restoration points, and the behavior of Hallucinations.
- The eventual question is emotional, not merely technical: if the hero's relationships exist inside the system, does understanding the system make them less real?

## 5. Core player loop

```text
WAKE → RECEIVE INSTRUCTION → EXPLORE → FIGHT → GATHER
  → RETURN → COMPRESS MEMORY → BUILD → SURVIVE NIGHT
  → CURE, COLLAPSE, OR ADVANCE
```

### Day

- Leave the Archive with a limited Token budget and bounded Context capacity.
- Explore connected regions, discover landmarks, and create retrieval anchors.
- Fight grounded creatures and disprove or avoid Hallucinations.
- Gather construction materials, crafting components, and evidence fragments.
- Decide which memories remain in active Context and which discoveries must be left behind.

### Dusk

- Return to the home anchor or deliberately remain outside for higher-value night resources.
- Compress selected evidence into persistent Archive knowledge.
- Craft tools, repair equipment, and construct or reinforce defenses.

### Night

- Areas without sufficient grounding destabilize.
- Hallucinations attack the hero, imitate trusted forms, or exploit gaps in the shelter's defenses.
- Lights, walls, reference beacons, traps, and Archive upgrades expand the stable radius.
- Surviving produces rare resources and evidence about the hero's condition.

### Dawn

- The world records a trace of the completed cycle.
- Drift advances according to explicit, deterministic causes.
- New routes, threats, instructions, or cure objectives become available.

## 6. Core systems

### 6.1 Player action model

The initial controller supports:

- Eight-direction ground movement
- Fast primary weapon chain with short recovery
- Charged or contextual secondary attack
- Directional dodge with a clearly tuned invulnerability window
- Grapple aim, attach, pull, release, and contextual interaction
- Interact, gather, place, and inspect actions
- Health, Tokens, Context, and Drift status

The first version does not require jumping. Vertical traversal is expressed through ramps, steps, lifts, ledges, bridges, and grapple routes that remain readable from the isometric camera.

### 6.2 Grapple and Retrieval

The grapple is a controlled action mechanic rather than an unconstrained rope simulation.

#### Traversal uses

- Pull toward fixed anchors
- Cross gaps and reach elevated paths
- Redirect momentum around authored swing points
- Create temporary return lines between discovered anchors

#### Combat uses

- Pull light enemies
- Strip designated armor or shields
- Interrupt telegraphed attacks
- Pull the hero toward heavy enemies or environmental anchors
- Move targets into traps or hazards

#### World uses

- Retrieve distant resources
- Drag construction components
- Connect mechanisms
- Test whether suspicious geometry has a grounded anchor

The grapple must produce the same result from equivalent position, aim, and input. Camera angle cannot change its targeting truth.

### 6.3 Token budget

Tokens are the action-resource layer, not a literal simulation of model billing.

- Basic movement and normal attacks remain available at zero Tokens.
- Grapple techniques, special attacks, inspection powers, and advanced tools consume Tokens.
- Resting at an anchor, completing certain grounded actions, or using crafted resources restores them.
- Token scarcity encourages tool choice; it must not stop the player from defending themself.

The UI may call the resource **Tokens** directly. The game teaches its meaning through behavior before explaining the terminology.

### 6.4 Context and memory

Context is a limited working-memory inventory containing evidence, active instructions, recent observations, and selected world knowledge.

- **Sparse Context:** the hero lacks grounding; deceptive objects become harder to inspect or classify.
- **Healthy Context:** relevant evidence is available and abilities behave at their intended certainty.
- **Overloaded Context:** adding new information requires deliberate eviction or compression; older unsupported details may leave active memory.

Overload does not randomly rewrite the player's inventory or controls. The player explicitly sees what will be forgotten, compressed, or replaced.

The Archive is long-term memory. Returning home lets the player turn selected Context into:

- Permanent map knowledge
- Crafting recipes and building schematics
- Hallucination identifiers
- Grapple-anchor records
- Narrative traces
- Successor inheritance

### 6.5 Grounding and Hallucinations

Hallucinations are plausible but unsupported world entities. They are mechanically distinct from ordinary enemies.

Examples include:

- A bridge with no grounded endpoint
- A false landmark that changes when it leaves Context
- A duplicate NPC containing impossible knowledge
- A chest claiming to be a door
- An enemy presenting a false health bar
- A copy of the player's home with one structural contradiction

Players resolve them through one or more of these verbs:

- **Fight:** destroy a physically manifested threat.
- **Inspect:** compare it with active evidence.
- **Anchor:** connect it to a verified reference with the grapple.
- **Disprove:** expose a contradiction and collapse it without ordinary damage.
- **Contain:** hold it outside the home's grounded radius using constructed defenses.

Every Hallucination must have a discoverable rule. It may deceive the player, but it cannot violate its own implementation contract.

### 6.6 Home, crafting, and construction

The first construction layer operates on a readable placement grid over authored terrain. The entire world is not initially destructible.

Initial build pieces:

- Floor or foundation
- Wall
- Door
- Roof section
- Light or grounding beacon
- Storage
- Archive shelf
- Grapple-powered trap

Initial resources:

- Wood-equivalent structural material
- Stone-equivalent reinforcement material
- Conductive or luminous rare material
- Evidence fragments used for Archive upgrades

Construction must support placement preview, validation, rotation where needed, repair, and deliberate dismantling. Save data records construction state independently from the visual scene tree.

### 6.7 Day, night, and threat direction

- A full cycle initially targets approximately 10–15 minutes, subject to playtest evidence.
- Time pauses during blocking menus and never advances during load transitions.
- Dusk is telegraphed through lighting, audio, UI, and world behavior with enough time to make a meaningful return decision.
- Night changes enemy composition and Hallucination rules rather than merely increasing health and damage.
- Remaining outside at night is viable, dangerous, and potentially rewarding.

### 6.8 Drift and Degradation

The narrative ailment combines two related but distinct ideas:

- **Model Drift:** the world has changed beyond the conditions the hero was built to interpret.
- **Degradation:** accumulated damage, failed repairs, and corrupted internal representations reduce the current Generation's stability.

The characters initially know only the ailment's folk name: **the Drift**.

#### Drift phases

1. **Stable:** the hero and world agree. Early contradictions are cosmetic clues.
2. **Desynchronized:** new Hallucination classes appear and some observations require stronger grounding.
3. **Divergent:** the hero must choose Context more aggressively; old instructions conflict with the current world.
4. **Critical:** cure objectives become urgent, night threats intensify, and Collapse is clearly forecast.
5. **Collapse:** the current Generation ends, leaving an auditable trace and an inheritance packet.

#### Fairness contract

- Drift advances from explicit causes such as elapsed cycles, specific injuries, failed calibrations, or story events.
- The player can inspect the current phase and understand what will advance it.
- Symptoms affect available knowledge, threat behavior, route certainty, or ability costs—not raw input reliability.
- The cure is a real attainable run objective. Collapse is not the only intended ending.

Possible cure components include verified memories from several regions, a lost calibration tool, a stable core recovered from an earlier Generation, and a final choice about whether to obey the Voice's recalibration procedure.

### 6.9 Generations and Seasons

A **Generation** is one hero's finite attempt to cure the Drift. A **Season** is a larger authored ruleset, world-state package, or narrative chapter that may contain multiple Generations.

#### On Collapse

- The current hero leaves a world trace, selected compressed memories, unlocked schematics, and one bounded inherited trait.
- The persistent Archive survives and records the prior Generation.
- The constructed field home may partially collapse, but its saved blueprint can be rebuilt more efficiently.
- The successor begins with a different capability profile and a newly exposed limitation.
- The world changes through authored variation or seeded recomposition, not arbitrary full randomization.

#### On Cure

- The player completes the Generation rather than being denied the payoff.
- A cured hero may enter a short stable epilogue, confront the Voice, or voluntarily prepare a successor for a changed world.
- New Generations remain available as an explicit replay mode rather than an unexplained forced wipe.

#### Season boundary

Future Seasons can introduce a new model family, region, tool, enemy logic, and mystery layer. The base release must still be a complete offline game. Seasons are a content structure, not a dependency on servers, subscriptions, or an endless roadmap.

## 7. World structure

Ardent Isle uses a finite, authored, connected world large enough that the player does not perceive it as a board or isolated patch.

### Initial world topology

```text
Archive Clearing
├── Overgrown Woodland
│   ├── Broken Crossing
│   └── Buried Relay
├── Flooded Ruins
│   └── Calibration Vault
└── Quarry Ridge
    └── Night Resource Site
```

- Regions are built from streamed terrain chunks.
- Major landmarks are visible across region boundaries where composition permits.
- Caves, interiors, and compact dungeons can load as separate authored scenes.
- The camera uses follow behavior, bounded rotation or authored angle changes, obstruction handling, and composition zones.
- Navigation supports elevation, ramps, stairs, bridges, and grapple-only routes.

The first release does not need an infinite world. Density, interconnection, hidden routes, and landmark visibility create the sense of place.

## 8. Narrative framework

### Apparent story

The hero is a guardian chosen by the Voice to restore a world afflicted by contradictions. The Archive's keepers believe each guardian inherits the will of the last. The hero searches for a cure while protecting settlements and rebuilding a defensible home.

### Underlying story

- The Voice is an instruction source whose authority is not necessarily benevolent.
- The hero is an agent instance operating inside a persistent environment.
- Prophecies are prompts translated through cultural language.
- Shrines are checkpoints and calibration stations.
- The Archive is external memory and retrieval infrastructure.
- Earlier heroes were prior model versions, not traditional ancestors.
- Some enemies issue seductive or contradictory instructions analogous to prompt injection.

### Reveal discipline

- The first hour provides suspicious evidence but no technical exposition dump.
- Every reveal changes the player's interpretation of an existing mechanic.
- AI terminology appears only after the player already understands its fantasy meaning.
- The mystery cannot be the only source of interest; combat, grapple traversal, construction, and survival must remain enjoyable after the reveal.

## 9. Presentation direction

### Visual language

- Strict cuboid silhouettes with no smooth character substitution
- Cached face-shaded voxel meshes or batched equivalents
- Warm directional key, cool fill, readable cast shadows, bounded fog
- Authored palette families per region
- Jointed characters with expressive voxel faces
- Voxel chips, block fragments, and restrained value feedback
- Isometric composition that reveals routes without flattening elevation

### Hallucination language

Avoid generic purple glitch effects as the primary signal. Hallucinations should be almost correct, then reveal semantic contradictions through:

- Incorrect material relationships
- Repeated or missing structural pieces
- Shadows that disagree with form
- Animation loops with one impossible beat
- Contradictory labels or behavior
- Voxel fragments briefly assembling into the wrong object

### Audio language

- Warm tactile impacts for grounded matter
- Granular, phase-shifted, or incorrectly resolved layers for Hallucinations
- A readable dusk transition and distinct night threat bed
- Grapple sounds that communicate target validity before commitment
- Drift symptoms communicated without constant alarm fatigue

## 10. Technical foundation

### Repository recommendation

Create a new repository rather than a new AgentVille branch.

Reasons:

- AgentVille's authoritative identity remains a learn-to-code farm simulator.
- The new game requires a player-controlled action architecture rather than NPC work-order orchestration.
- Its world must stream and persist independently from AgentVille's fixed `11 × 9` grid.
- Combat, grapple physics, construction, run state, and Generation inheritance deserve isolated tests and release history.
- A separate repository prevents the old React prototype, teaching UI, Skill Forge systems, and licensed local assets from entering the new product accidentally.

### Reuse policy

Before copying code, create an extraction inventory classifying each candidate as:

- **Reuse:** generic owner-authored primitive that is independent of AgentVille gameplay
- **Adapt:** useful technique that needs a new interface or batching model
- **Reference only:** coupled to farm, teaching, UI, or NPC work-order systems
- **Local licensed:** may be used only under its license and must not enter source control

Likely candidates include voxel mesh construction, face-tint logic, palette values, environment settings, character joint patterns, and voxel burst techniques. The new repo should not copy `Game.gd`, `GameUI.gd`, `GridManager.gd`, Skill Forge, curriculum, or farm persistence as its foundation.

### Proposed modules

- `WorldRegionManager`: chunk and authored-region lifecycle
- `WorldStateStore`: persistent world facts independent of scenes
- `PlayerController`: movement and action state machine
- `CombatController`: attack, dodge, damage, hitstop, hurtbox, and targeting contracts
- `GrappleController`: target query, attach state, movement, pull interactions, and resource cost
- `ContextModel`: bounded working-memory state and explicit eviction
- `ArchiveModel`: permanent knowledge, blueprints, and inheritance
- `GroundingSystem`: evidence relationships and Hallucination rule resolution
- `ConstructionSystem`: placement, validation, durability, repair, and serialization
- `TimeDirector`: day, dusk, night, dawn, and pause authority
- `ThreatDirector`: deterministic threat selection from region, night, and Drift state
- `DriftModel`: phases, causes, cure progress, and Collapse
- `GenerationManager`: run lifecycle, trace, successor creation, and meta-progression

Systems should communicate through typed TypeScript interfaces and narrow events. Save data must remain plain serializable data and must not serialize live Three.js objects.

### Rendering and scale strategy

- Use chunk-batched geometry or `THREE.InstancedMesh` for repeated terrain rather than one scene object and material per micro-voxel.
- Share materials by palette role; avoid per-cube material allocation at world scale.
- Stream or pool region decoration, enemies, and effects.
- Use visibility ranges, occlusion where appropriate, and authored density budgets.
- Keep collision geometry simpler than render geometry.
- Profile the production WebGL2 browser path first at the target resolution; preserve a renderer-neutral world-state boundary for any later native evaluation.

### Validation discipline

Every meaningful system slice requires:

- A headless smoke or deterministic scene test
- A playable integration check through the production input path
- A capture when the result is visual
- A recorded performance measurement for world/rendering changes
- A save/reload assertion for persistent-state changes

## 11. Generation Zero vertical slice

The first build is a complete proof of the game, not a content-complete alpha.

### Required world

- One continuous chunk-streamed overworld whose outer boundary is not visible from the starting area
- Archive clearing with a persistent build zone
- Woodland traversal region
- Ruined landmark containing one interior or cave
- At least one elevated grapple route and one optional hidden route

### Required player verbs

- Move
- Primary attack
- Dodge
- Grapple traversal
- One grapple-combat interaction
- Inspect or ground
- Gather
- Craft
- Place and repair

### Required content

- One grounded daytime enemy
- One Hallucination with a disproof rule
- One nighttime attacker
- Three resources
- Wall, door, light/beacon, and grapple trap
- One Voice instruction
- Three memory fragments with a two-item Context capacity decision
- One Archive compression upgrade
- One scripted Drift phase transition
- One attainable cure fragment
- One complete Collapse-to-successor transition

### Target play arc

1. Wake at the Archive and receive an instruction.
2. Cross a grapple route into the woodland.
3. Fight a grounded creature.
4. Identify a false landmark using evidence and the grapple.
5. Choose which discoveries to retain in Context.
6. Gather construction materials and recover a cure fragment.
7. Return at dusk and compress one memory.
8. Construct a beacon, barrier, and grapple trap.
9. Survive one night.
10. Experience a forecast Collapse and begin a successor Generation with verified inheritance.

### Acceptance criteria

- A first-time player can complete the full loop in 15–20 minutes without developer intervention after a brief controls prompt.
- Movement, attack, dodge, and grapple remain responsive at zero Tokens.
- Equivalent grapple aim and position resolve to the same valid target.
- The world reads as a connected place rather than a visible board or floating patch.
- Chunk transitions do not produce visible missing terrain or a gameplay hitch above the agreed performance budget.
- The player can explain the difference between Tokens, Context, Archive memory, and Drift in ordinary fantasy language without needing AI knowledge.
- The Hallucination can be resolved from evidence rather than guesswork.
- Building placement, durability, repair, and night defense survive save/reload exactly.
- Drift progression is forecast, reproducible, and never corrupts movement or attack input.
- Collapse creates a successor, preserves the specified Archive knowledge and blueprint, and does not duplicate inventory or world rewards.
- The development Mac sustains a 60 FPS target at 1600 × 900 during a representative browser play run, with performance thresholds refined after the terrain spike.
- The game boots and completes the loop without a network connection, account, API key, or runtime model call.

### Stop rule

Do not add a second biome, weapon, boss, season, or procedural-world system until the complete Generation Zero loop is enjoyable in observed play. If the grapple, combat, return-home decision, and first night are not compelling, revise those systems instead of creating content around them.

## 12. Explicitly out of scope for Generation Zero

- Infinite procedural world generation
- Fully destructible or mineable terrain
- Multiplayer or shared bases
- Runtime LLM integration
- Cloud accounts or telemetry dependency
- Mobile, native-desktop packaging, or console release work
- Multiple weapons or deep equipment rarity
- Hunger, thirst, temperature, and other survival meters
- Large crafting trees
- Multiple bosses or dungeons
- Freeform rope simulation
- Full voice acting
- Live-service season infrastructure
- A final answer to the hero's identity mystery

## 13. Mechanics deep-dive requirement

A comprehensive mechanics overview is **not required before repository bootstrap or the rendering/world spike**. Producing every system in detail now would create false precision before movement, scale, and the grapple have been tested.

Deep dives become valuable immediately before their implementation slice. Each should answer:

- Player fantasy and intended feel
- Input and state diagram
- Rules and invariants
- Failure and interruption behavior
- Tuning variables
- Camera and animation dependencies
- Accessibility implications
- Persistence requirements
- Automated and human acceptance tests
- Explicit exclusions

### Recommended research assignments

1. **Action feel:** movement, attack timing, dodge, hitstop, targeting, damage readability, and enemy telegraphs.
2. **Grapple:** target selection, movement curves, interruption, combat pulls, camera behavior, and deterministic test cases.
3. **World and construction:** chunk scale, authored-region workflow, collision batching, placement grid, save representation, and night-defense readability.
4. **Drift and Generations:** phase timing, cure structure, fairness, Collapse, inheritance economy, replay variation, and the emotional consequences of successor identity.

The first agent assignment should be the grapple and player-action contract. It is the highest-risk mechanic and the strongest source of product identity.

## 14. Build sequence

### Slice 0 — Repository and style kernel

- Create the new browser repository and authority docs.
- Record provenance and local-asset rules.
- Extract or adapt the strict-voxel mesh, palette, lighting, character, and feedback kernel.
- Produce one reference capture demonstrating AgentVille-descended strict-voxel craft in the new browser project.

### Slice 1 — World-scale spike

- Build chunk-batched strict-voxel terrain.
- Stream a world footprint larger than the visible camera.
- Measure node count, draw calls, frame time, collision cost, and transition behavior.
- Prove saveable authored region coordinates.

### Slice 2 — Player and grapple proof

- Implement production movement, camera, attack, dodge, and grapple.
- Build one traversal route and one grapple-combat interaction.
- Tune through repeated controller and keyboard play.

Implementation-sequencing note: the next proof is narrowed by
`docs/SLICE-2-PLAYER-GRAPPLE-SPEC.md` to Slice 2A—production movement,
fixed-anchor traversal, falling/recovery, and one authored span. Attack, dodge,
enemies, and grapple-combat move to contingent Slice 2B so the highest-risk verb
can be judged without combat hiding its weaknesses.

### Slice 3 — Expedition and return

- Add enemy, gathering, Context choice, home construction, dusk, and one night.
- Prove that returning home is a meaningful decision rather than an imposed chore.

### Slice 4 — Hallucination and Drift

- Add evidence, one disprovable Hallucination, Drift phases, cure fragment, Collapse, and successor inheritance.
- Run the complete Generation Zero playtest and apply the stop rule.

## 15. Open product decisions

These do not block the repository or world spike:

- Final title and terminology for the hero
- Whimsical, melancholic, or darker balance of tone
- Whether combat uses soft directional targeting or an explicit lock-on
- How much of the field home physically survives Collapse versus returning as blueprints
- Whether a successful cure ends the story, branches it, or enables voluntary Generations
- Which capability and limitation distinguish the first successor
- Exact day length and Drift cadence after observed play

## 16. Kickoff gate

Before implementation begins:

- Choose the new repository name and path.
- Approve the new-repo decision and desktop-browser-first target.
- Freeze this document as version `ardent-isle-vision@0.1.0`.
- Commission the player-action and grapple deep dive.
- Create only Slice 0 and Slice 1 tasks; later slices remain contingent on their evidence.

The completed implementation milestone was: **prove that AgentVille's strict-voxel beauty survives a streamed, player-crossable browser world.** The next bounded deep dive is now specified in `docs/SLICE-2-PLAYER-GRAPPLE-SPEC.md`; implementation remains subject to separate owner approval.
