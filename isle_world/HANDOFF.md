# First Flame world: handoff for the Windows visual pass

Everything in this folder was built on the Mac for the First Flame journey. It adds two things to Ardent Isle and changes nothing outside `res://isle_world/`.

- `FirstFlameWorld.tscn` is the world: scenery, collision, markers and the lights coming back. It has no camera, player, environment, sunlight, input or story.
- `preview/Walkthrough.tscn` is a playable adventure built on that world, from the cottage door to the Phoenix and home again. It is one possible host. Another controller, renderer or lighting rig can replace it without touching the world.

The project's default scene is still `res://clearing.tscn`, and the Phoenix fight still runs on its own exactly as before.

## Run it

Godot 4.5.1, from the repository root:

```sh
GODOT="/path/to/Godot 4.5.1"
"$GODOT" --headless --path . --import
"$GODOT" --path . res://isle_world/preview/Walkthrough.tscn
```

| Control | Action |
| --- | --- |
| WASD or arrow keys | Move. Forward is always up the route; A and D arc the view round; holding back turns Red Scarf and the camera to face down the route |
| Mouse | Aim. Moving the pointer to a screen edge leans the view that way |
| Left click | Cast at the lantern under the pointer |
| F | Cast at the nearest cold lantern ahead, no aiming needed |
| Hold right click | Focus: zoom in and slow down |
| Space | Jump |
| Shift | Dodge, toward the side with more room, or the side A or D is holding |
| R | Back to the last checkpoint. In the fight, a fresh fight. After the ending, play again |
| H | Hide or show the hints |
| Esc | Quit |

The whole route can be played on the keyboard alone: WASD, F, Space, Shift and R. There are no other keys, no debug shortcuts and no command-line switches.

## The interface

### Scene shape

`FirstFlameWorld` is a `Node3D` at identity. Metres, +Y up, travel toward −Z.

```
FirstFlameWorld (Node3D, world.gd)
├─ Markers (Node3D, identity)      11 Marker3D children, listed below
├─ Scenery (Node3D)                Ground, Home, Village, Orchard, Crossing, Ascent, Skyline, Lanterns (imported GLB scenes)
├─ Collision (Node3D)
│  ├─ Footing (StaticBody3D)       layer 1: Village, Funnel, Deck, Landing, Ramp, Plateau
│  ├─ Boundaries (StaticBody3D)    layer 1: North, South, Wall0–Wall9
│  └─ Obstacles (StaticBody3D)     layer 1: Solid0–Solid20 (cottages, trunks, posts, the grass island)
├─ Targets (Node3D)                TargetHearth, TargetPear, TargetPlum: Area3D on layer 2, not monitoring
└─ Glow (Node3D)                   LightHearth, LightPear, LightPlum: OmniLight3D, off until lit
```

At run time `world.gd` adds five `MultiMeshInstance3D` (Panes, LampHearts, Halos, GuideMotes, DawnWave) and one more `OmniLight3D` (DawnWaveLight). It never adds anything after `_ready`.

The scene contains no `Camera3D`, `CharacterBody3D`, `WorldEnvironment`, `DirectionalLight3D`, `AudioStreamPlayer`, `AnimationPlayer` or `Timer`. Only the root has a script, and that script has no `_input`, `_unhandled_input` or `_physics_process`. The world test checks all of this.

### Markers

All are `Marker3D`, direct children of `Markers`, with these exact names and positions.

| Name | Position | What is there |
| --- | --- | --- |
| Spawn | (0, 0, 0) | Outside Red Scarf's cottage, facing the square |
| Hearth | (2, 1.4, −10) | Centre of the square's hanging lantern |
| Orchard | (0, 0, −32) | The orchard gate, where the path forks |
| Pear | (−4, 1.4, −46) | Centre of the pear lantern, left path |
| Plum | (4, 1.4, −58) | Centre of the plum lantern, right path |
| Bridge | (0, 0, −76) | Start of the crossing |
| Wave | (0, 0, −88) | Where the ember wave is met |
| Pass | (0, 0, −105) | Where the low pass crosses |
| Ascent | (0, 0, −120) | Foot of the ramp |
| Summit | (0, 12, −180) | Top of the ramp, under the last arch |
| Vista | (0, 15, −185) | The look back toward the Hearth, 175 m away |

### Ground and collision

- Footing is continuous from Z = +6 to Z = −190. The floor is y = 0 through z = −120, y = (−z − 120) / 5 on the ramp to z = −180, then y = 12.
- The clear path is at least 10 m wide everywhere and opens to 17 m in the village and orchard. The bridge is 10 m between its rails.
- Footing, boundaries and solid obstacles are `StaticBody3D` on collision layer 1.
- The footing is six solid slabs that overlap by half a metre, not a triangle mesh. A character-sized body walks the village, the funnel onto the bridge, the deck, the foot of the ramp and the crest without a snag, a stall or a frame in the air, uphill and down. The first build used a triangle mesh and a walking body dipped up to 0.23 m into the ramp for single frames; the slabs fixed it.
- Nothing solid stands between the path and a lantern, checked by ray from eight standing points, including the fork for both fruit lanterns.

### Lanterns

Hearth, Pear and Plum each hang as a visible unlit paper shape with a cold glass heart. **The host decides when a cast hits.** The world has no opinion: it shows what the mask says. `Targets/Target*` are optional pick volumes on layer 2 for a host that prefers a ray or an area test; the walkthrough does not use them and tests against the marker positions on screen instead.

### The two calls

```gdscript
func set_lantern_mask(mask: int) -> void
func set_dawn(amount: float) -> void
```

- Mask bits 1, 2 and 4 are Hearth, Pear and Plum. Mask 0 is dark, 7 is all three. Other bits are ignored.
- `set_dawn(0.0)` respects the mask. `set_dawn(1.0)` lights every lamp and every window whatever the mask says. Values between scrub the cascade, forward or back.
- The cascade runs downhill: ramp lamps first, then the crossing, the orchard, the village, Red Scarf's door lamp and chimney at 0.875, and last the little round window, which starts at 0.94 and is full at 1.0. Every other light is full by 0.934.
- Both calls only store a number. The picture eases toward it in `_process`, so they are safe to call every frame, in any order, any number of times. Twelve hundred calls leave the node, object and resource counts unchanged.
- With the Hearth lit, windows facing it catch a faint reflection (3 % of full). With both fruit lanterns lit, the torn veil at the bridge draws back and the bridge lamps come on.

### Optional extras

None of these is required. The walkthrough uses them; a new host can ignore them.

| Call | Use |
| --- | --- |
| `get_lantern_mask()`, `get_dawn()` | The values last set |
| `lantern_level(bit)` | 0 or 1: what that lantern is heading for |
| `home_window_level()` | 0 to 1: what the round window is heading for |
| `home_window_position()` | World position of the round window, for framing the reveal |
| `light_levels()` | Target level of every pane, then every lamp, in scene order |
| `bridge_invitation()` | 0 closed, 1 open: how far the veil is drawn back |
| `set_gust(amount)` | 0 to 1: a burst of wind through grass, bunting and hanging strips |
| `settle()` | Skip the easing and show the current mask and dawn at once |

## How the walkthrough is built

Everything that plays lives in `preview/`, separate from the scenery.

| File | Job |
| --- | --- |
| `journey.gd` | Root of `Walkthrough.tscn`. Acts (explore, summit, awakening), casting, checkpoints, the gate at the bridge, sound, replay |
| `explorer.gd` | Red Scarf as a `CharacterBody3D` with a chase camera above and behind. The camera shortens its arm at walls before it moves, and stands on whichever side keeps cold lanterns clear of the body |
| `stage.gd`, `night.gdshader` | Preview lighting only: sky, fog, moon, a warm rim from the summit, a small fill on the hero |
| `cues.gd`, `shadow.gdshader` | The wing shadow over the square, the ember wave to jump, the low pass to dodge |
| `hud.gd` | Three lantern pips, one short hint at a time, the dodge lane, the closing card |
| `summit.gd` | Wrapper around the real boss scene |
| `awakening.gd` | The return shot from Vista |

**Journey.** Control begins at once outside the cottage while the camera comes round from Red Scarf's face and a wing shadow runs across the square toward the Hearth. One cast at the Hearth kindles it and embers lead to the orchard. The two fruit lanterns can be lit in either order. The bridge stays veiled, with the hint "Both fruit lanterns must glow", until both are lit. On the crossing one ember wave rolls down to be jumped, then a shadow settles on the deck ahead, a lane is marked and the low pass comes through it. A miss puts Red Scarf back at the start of the crossing in about a second with every lantern still lit, and a hazard already cleared stays cleared. On the ascent, standing still for a moment turns the view back to the village.

**Checkpoints** are Spawn, Orchard, Bridge and Ascent. R returns to the last one reached.

**Summit.** At the arch the exploration scene is detached whole from the tree, then `res://clearing.tscn` is instanced untouched at identity. Only one camera, one environment and one set of inputs exist at a time. `summit.gd` reads the boss's own `lit`, `ending` and `bow`, hides the boss's "Play again" card once the third mark is lit, and catches R before the boss sees it, because the boss answers R by reloading the running scene, which would restart the whole journey. A retry gives a fresh fight instead. When the bow has been seen, the journey moves on.

**Awakening.** The world comes back with a new camera at Vista looking down the mountain at the Hearth. The night silhouette holds for 1.8 s, then `set_dawn` runs from 0 to 1 over 9.8 s while the lens closes from 30° to 9.4° on the cottage. The boss fog ends at 54 m, so this shot has its own: depth fog from 70 m to 520 m and a 900 m far plane. A note is cued as the light reaches each tier, but the cascade reads with the sound off.

**Handling.** After the handoff was packed, the walk up was retuned to feel lighter. Everything is a named constant at the top of `preview/explorer.gd`. The figures below were measured from key presses in a headless run, apart from the "before" column, which is worked out from the old constants.

| | Before | Now |
| --- | --- | --- |
| Walk speed uphill | 6.25 m/s | 7.8 m/s, sideways 6.2 |
| Time to full speed, and to stop | about 0.2 s | 0.22 s and 0.20 s |
| View turn with A or D | 54° a second | 108° a second |
| Turn about when holding back | after 0.45 s | after 0.3 s, and faster |
| Leap | 1.3 m, 0.78 s in the air | 1.6 m, 0.62 s, falling faster than it rises |
| Dodge | 2.85 m in 0.36 s | 3.3 m in 0.33 s, ready again sooner |
| Walk speed while focusing | 60 % | 80 % |
| Hero drawn at | full size, 2.8 m to the comb | 80 % |
| Camera | 51° lens, 4.9 m back, 1.4 m up | 58° lens, 6.8 m back, 3.0 m up, looking a little down |
| Hero's share of the screen height | about 58 % | 30 % |

The feet step faster than the shared rig takes them, and the body stretches a little on take-off and squashes on landing. The camera now sits above the comb, so a lantern down the path shows over Red Scarf's head; `journey.gd` knows the hero's outline, scarf included, when it picks which side the camera stands. The look back down the mountain keeps its old seat and lens.

The boss scene is untouched and keeps the older handling, the close camera and the full-size hero. See Known gaps.

## Notes for the visual pass

**What the world gives you.** Four lights in total: one `OmniLight3D` per lantern (range 9 m, energy 0 to 3.2) and one that travels with the dawn wave. Every window, lamp and halo is an unlit emissive `MultiMesh` instance. There are no per-window lights, and adding them is not needed for the cascade.

**What the preview stage does**, as a starting point to replace:

- Moon: `DirectionalLight3D` at (−42°, 26°, 0), `#b9c4ff`, energy 0.74 in the village falling to 0.54 near the summit, shadows to 52 m.
- Rim from the summit: (−15°, 172°, 0), `#ff9d4d`, energy 0.1 in the village rising to 1.25. This is what makes the burnt paper edges glow on the ascent.
- Ambient colour `#9a8fe6`, energy 0.4. Filmic tonemap, white 4. Glow intensity 1.1, bloom 0.04, threshold 1.05. SSAO radius 0.6, intensity 2.2.
- Depth fog 20 m to 185 m in the village, 16 m to 120 m near the summit, 70 m to 520 m from Vista.

**Recommendations.**

1. Keep the fog long. The village must be readable from the ramp and from Vista; reusing the boss environment hides it at 54 m.
2. Keep one warm key from uphill. The red scarf is the clearest accent on the way up because the scenery stays cool, its warm notes are orange and gold, and the only other red is the fire beyond the last arch.
3. Emission is tuned for a glow threshold near 1. If exposure or tonemapping changes, rebalance `materials/halo.tres` (strength 0.55) and the energies in `lamp.gdshader` and `window.gdshader` together, or the round window loses its cross.
4. The scenery is static and vertex-coloured. Meshes carry no UVs and no tangents; the paper grain is mapped from model position in `paper.gdshader`. A lightmap bake needs UV2 generated on import first. Vertex shading or a baked occlusion term in vertex colour would be cheaper.
5. `paper.gdshader` fades the relief where a texel is smaller than a pixel. The shared cardstock textures have no mipmaps, and without the fade the rim light sparkles on the ascent walls.
6. Transparent layers are few on purpose: additive halos, the guide embers, the dawn wave and the wing shadow. Everything else is opaque.
7. The Compatibility renderer draws this project darker than Forward+. See the next section before judging colour in a browser.

**Replacing the host.** A different controller needs only the markers, layer 1 and the two calls. The gate at the bridge, the hit test, the hazards, the checkpoints and the summit handoff are all in `preview/` and can be taken, rewritten or dropped.

## What was measured

One Mac with an Apple M4, macOS 27.2.1, one 1920 × 1080 display at 75 Hz. Every figure below is capped by that display: 75 means "at the cap", not "75 at best". All runs are the full journey played by `tests/capture.gd` with real input events.

### Native, Forward+ (Metal), Godot 4.5.1

| Run | Exploring | Boss | Awakening |
| --- | --- | --- | --- |
| 1280 × 720 window, three runs, median / lowest 5 % | 75 / 62–68 | 75 / 43–69 | 75 / 62–64 |
| 1920 × 1080 window, final run, median / lowest 5 % | 75 / 62 | 75 / 46 | 75 / 47 |

After the handling pass the same 1920 × 1080 run gave 75 / 62 exploring, 75 / 49 in the boss and 75 / 48 in the awakening. Compatibility and the browser were not run again after that pass, so the figures in the next two sections are for the earlier handling and camera.

### Native, Compatibility (OpenGL 4.1 on Metal), Godot 4.5.1

Run in isolation with `--rendering-method gl_compatibility`; the project setting was not changed.

| Run | Exploring | Boss | Awakening |
| --- | --- | --- | --- |
| 1920 × 1080 window, final run, median / lowest 5 % | 74 / 60 | 75 / 63 | 75 / 44 |

The whole journey plays and every beat reads. The picture is not the same as Forward+:

- Compatibility is darker in the shadows. Measured on matching frames before any correction, the darkest tenth of the village frame fell from 3.7 % to 0.4 % of full brightness, and unlit roofs sank to pure black. The existing boss scene shows the same shift (darkest tenth 14.5 % to 0.4 %), so it belongs to the renderer and not to this world. Turning glow, fog or the tonemapper off in either renderer, or stripping the scene down to ambient light alone, did not close the gap. The cause was not found.
- `preview/stage.gd` therefore applies a correction under Compatibility only: exposure 1.6, ambient ×1.5, fog light ×1.15, glow intensity 0.55 and a small floor under the night sky. With it, the median brightness of matching final frames is 80 % of Forward+ in the village, 84 % in the orchard, 88 % in the look back and 99 % in the ending. Shadows stay deeper, colours more saturated, and the dawn sky is mauve where Forward+ is rose.
- The boss scene is untouched, so in Compatibility it keeps its darker shadows (median 78 % of Forward+, darkest tenth near black). If the browser is the target, its environment wants the same kind of lift.
- No SSAO in Compatibility. The stage turns it off there.

### Browser, local only

A disposable copy of the project outside the worktree was opened with **Godot 4.6.3**, given a Web preset (Compatibility, no threads, no extensions) with the walkthrough as its default scene, exported with the matching 4.6.3 web template and served by `python3 -m http.server` on 127.0.0.1. Tested in Google Chrome on the same Mac (it reported version 157; WebGL 2 through ANGLE on Metal). The canvas was 1920 × 1080 at device pixel ratio 1; the Chrome viewport showed the top 1920 × 854 of it.

| Measure | Result | Aim |
| --- | --- | --- |
| Transferred before play, as the browser counted it, uncompressed | 47.5 MiB (wasm 35.95, pck 10.61, js 0.30, icon 0.61) | ≤ 50 MiB |
| The same files gzipped, not served that way here | 19.8 MiB | |
| Engine ready after navigation, files local | 0.8 s to 1.6 s | |

| Median / lowest 5 % FPS | First run | Final build | Aim |
| --- | --- | --- | --- |
| First 10 s | 74 / 41 | 75 / 35 | playable |
| Exploring | 75 / 49 | 75 / 72 | ≥ 45 median |
| Boss | 75 / 38 | 75 / 70 | ≥ 45 median |
| Awakening | 75 / 70 | 75 / 71 | ≥ 45 median |

- The walkthrough opened as the default scene and was in control within the first seconds, with the hint and the cold lantern on screen.
- The frame rates come from two full journeys, each played inside the page by a scratch harness that feeds the same input events as `tests/capture.gd`. Both reached the ending card in about 96 s. The first ran the build before the Compatibility correction was settled; the second ran the final build, with Chrome's shader cache already warm from the first. The harness lived in the disposable copy only and is not in this repository.
- Real key presses sent to the page through Chrome were checked separately: W walked Red Scarf forward and F lit the Hearth. Space, Shift and R were pressed without a check of what they did. Nobody played a whole journey in the browser by hand.
- Sound in the browser was not checked.
- The low figures in the first seconds, and in the first run's fight, are most likely shader compilation; that was not confirmed.
- The picture in the browser matched native Compatibility by eye: every beat read, the round window kept its cross, and the ascent walls were close to black.
- This is a local result on one Mac. It says nothing about OpenGame, a hosted build, a download over a network, or other hardware. **Nothing here is an OpenGame validation.**

## Tests

Both are plain `SceneTree` scripts, run from the repository root after an import.

```sh
"$GODOT" --headless --path . --fixed-fps 30 --script res://isle_world/tests/world_test.gd
"$GODOT" --headless --path . --fixed-fps 30 --script res://isle_world/tests/journey_test.gd
"$GODOT" --path . --script res://isle_world/tests/capture.gd -- /folder/outside/git [1920x1080]
```

**Read the last line, not only the exit status.** Godot exits 0 when a test script fails to parse. A good run ends with `N checks passed` and exit 0; a failing check prints `FAIL …` and exits 1.

| Test | Result on the final commit | What it covers |
| --- | --- | --- |
| `world_test.gd` | 36 checks passed, exit 0 | Scene shape, exact markers, forbidden node types, layer 1, at most 4 lights, lantern shapes; 2,800 floor rays after physics start (worst error 0.0000 m); clear widths by ray; boundaries; sightlines; a character body walking four lanes up and down; all 8 masks; dawn 1 and back to 0; scrubbing both ways; downhill order; round window last; 1,200 repeated calls with steady counts; free leaves nothing behind |
| `journey_test.gd` | 61 checks passed, exit 0 | The whole route with real input: clean start in control, wing shadow, a cast into the sky, a click behind the camera, Hearth by click, shut crossing, camera side at the fork, both lantern orders (mouse, then F), bridge opening, wave jumped, pass dodged, a deliberate miss and quick return with lanterns lit, checkpoint restart, look back, single camera and environment at the handoff, boss at identity, retry caught, three marks, the bow, the reveal with its own fog and lens, lights in order, round window last, replay from the ending |
| `tools/playtest.gd` (existing) | 27 PASS lines, exit 0 | The original fight, unchanged |
| `tools/lanes.gd` (existing) | `PASS 72 lane checks`, exit 0 | The original dodge lanes, unchanged |

`journey_test.gd` ends with one engine line, `ERROR: Pages in use exist at exit in PagedAllocator`, after the pass count. It comes from quitting while sound is still playing; the original boss scene prints the same under `--quit-after`. A normal quit with Esc or the window's close button stops the voices first and exits clean.

`capture.gd` plays the same route in a window and saves 20 frames, from `01_opening_cottage` to `20_vista_dawn_1`, including the opening, orchard, bridge, ascent, boss reveal and Vista at dawn 0, 0.5 and 1, then prints the frame rate of each act. Given a size, it goes borderless at that size with only a corner of the window on screen, so a full 1920 × 1080 frame is rendered without taking the display over. It keeps its window on top, waits while the window is hidden and leaves hidden frames out of the frame rate: Godot stops drawing a window that is covered or on another Space, the saved frame is then a stale one, and the loop idles at about 145 a second, which reads like a very good frame rate. A full-screen run on its own Space did exactly that here and was thrown away. Captures and logs belong outside Git.

## Rebuilding the world

The scene and its eight GLB files are generated. Python 3 with NumPy:

```sh
python3 isle_world/tools/build_world.py
"$GODOT" --headless --path . --import
```

`fold.py` is the paper-folding mesh kit, `props.py` holds the cottages, trees, lanterns, bridge and ascent, `build_world.py` lays them out, writes the GLBs, their `.import` sidecars and `FirstFlameWorld.tscn`, and `hush.py` writes `audio/night.wav`. The build is seeded and repeatable: 135,424 triangles, 130 window panes, 39 lamps, 21 solid obstacles.

## Rights and sources

- Everything under `isle_world/` was written and generated for this project on this Mac: the scripts, shaders and materials, the eight GLB scenes in `art/` (output of `tools/build_world.py`) and `audio/night.wav` (output of `tools/hush.py`). No model, texture, sound, font or code was downloaded or copied in, and nothing was taken from Fowl Play, the August voxel prototype or any earlier game.
- The walkthrough uses these existing Ardent Isle files by reference, without copying or changing them: `res://art/hero.glb`, `res://art/cardstock.png`, `res://art/cardstock-relief.png`, `res://sparks.gd`, `res://clearing.tscn` and its scripts, and from `res://audio/`: `chord.wav`, `cry.wav`, `dawn.wav`, `downstroke.wav`, `rush.wav`, `slide.wav`, `spark.wav`, `step.wav`, `tumble.wav`, `wing.wav`.
- The world scene itself references only `isle_world/` files plus the two cardstock textures.
- Text uses the engine's built-in font.

## Known gaps

- Sound was never listened to, natively or in the browser, and no test checks it. The cues are wired in `journey.gd`; whether they play well, or at all, is unverified.
- No one has played it by hand from start to finish. Every full run was driven by scripted input events, so feel, pacing and difficulty are untested by a person.
- Frame rates are capped by a 75 Hz display, so headroom above 75 is unknown. Nothing was measured on Windows, on other Macs, or on integrated graphics.
- The browser result is local, on one machine, in one browser. Safari, Firefox, mobile browsers and threaded builds were not tried.
- In Compatibility the boss scene is darker than in Forward+, and this folder does not correct it.
- No gamepad support. The brief asked for a keyboard route, and that is what exists.
- The Pear lantern can sit close to Red Scarf's scarf on screen from some angles on the left path; the camera moves to the clearer side but does not guarantee a gap everywhere.
- There is no pause menu, no settings and no saved progress.
- The boss fight keeps its original handling, close camera and full-size hero, because its files are outside this folder. From the summit on Red Scarf looks larger and moves more slowly than on the walk up.
- The lighter handling was set from numbers and still frames. Nobody has judged it in motion, and the faster hero makes the bridge hazards arrive a little sooner.
- The export preset used for the browser test is not in this repository. `export_presets.cfg` and `project.godot` are unchanged.

## History

Five commits on top of `b372d0a`, all inside `isle_world/`, authored on the Mac with Claude Code. The transfer ZIP was packed at the fourth; the fifth is a first pass at lighter handling made afterwards.

1. Add First Flame world and a playable walkthrough
2. Give the First Flame world solid footing and an interface test
3. Polish the opening, crossing and return of First Flame
4. Finish First Flame world handoff
5. Lighten the walk up of First Flame
