# Ardent Isle

A little paper chicken, a red scarf, and a phoenix big enough to blot out the sky.

![A scarfed chicken faces the phoenix on a mountain ridge at night. Gameplay captured in Ardent Isle.](public/captures/phoenix.webp)

**First Flame** is the first playable encounter in Ardent Isle. Cast folded stars to light the marks on the phoenix’s chest and wings. After each of the first two hits, jump the wave of embers and watch the bird circle the ridge. When it cries and lifts its wings, get outside the glowing lines. Getting caught knocks you back and puts out one mark.

## Play

### The Griffin’s journey

On Windows, double-click [First Flame - Journey.cmd](First%20Flame%20-%20Journey.cmd) to take the Griffin from the cottage to the storm on the ridge. To go straight to the phoenix, use [First Flame - Rain.cmd](First%20Flame%20-%20Rain.cmd). Both launchers look for the local Godot 4.5.1 build in `.qa/godot` and then for `godot.exe` on PATH.

```sh
godot res://isle_world/preview/Walkthrough.tscn -- --gi --shafts --contact --rain --griffin
```

Use the mouse to look around, **W/S** to move forward or back and **A/D** to strafe. Hold right-click to aim and press **Q** to switch shoulders. **Tab** restores the free cursor and the keyboard steering used by the chicken. In that mode **A/D** turn the view and holding **S** turns the hero around.

Light the Hearth and both fruit lanterns by clicking with the reticle over each mark or pressing **F** for assistance. The radar shows unlit lanterns and then the way onward. At the bridge the camera aligns with the lane. Keep running, use **Space** to leap the wave, then **Shift** to dodge the low pass. Stand still on the climb to look back at the village.

The walk and the fight share [Light movement](isle_world/preview/handling.gd) and the [Griffin Studio export](storm/griffin_flame.json). Forward and sideways speed are both 6.2 m/s, or 4.96 m/s when aiming. The dodge carries forward speed. Press Space during a dodge to jump as it ends. On the ridge, **M** switches between Light and Classic once you're grounded and out of a dodge.

The floating card carries Quill charges, reserve, armor and health into the summit. **X** refills, **H** hides the HUD, and **J** swaps heroes. **R** returns to the last checkpoint on the approach, starts a fresh fight at the summit, or replays the journey after the ending.

### Standalone ridge encounter

Open `project.godot` in **Godot 4.5.1** and press **F5**. The models, textures, and sounds are included. To run from a terminal with Godot on your path, use the following commands from the repository root.

```sh
godot --headless --editor --import
godot
```

| Control | Action |
| --- | --- |
| WASD or arrow keys | Move on the ridge |
| Left click | Cast a star |
| Hold right click | Zoom in and slow your steps |
| F | Cast at the active mark automatically |
| Q | Switch the Griffin's camera shoulder |
| Tab | Switch between Griffin mouse look and a free aiming cursor |
| X | Refill the Crystal Quill |
| Space | Jump the wave |
| Shift | Dodge toward the side with more room |
| A or D with Shift | Choose which way to dodge |
| G | Toggle signed distance field global illumination (SDFGI) |
| V | Toggle golden volumetric shafts independently of GI |
| C | Toggle contact shadows under the hero’s feet |
| O | Toggle screen-space ambient occlusion (SSAO) |
| B | Toggle the storm without restarting the encounter |
| J | Switch between the Griffin and the chicken in place |
| M | Switch between Light and Classic movement on the ridge |
| F2 | Suspend the encounter and enter the Movement Studio |
| H | Hide or show the interface |
| R | Restart |
| Esc | Quit |

### The Griffin in First Flame

Double-click [First Flame - Rain.cmd](First%20Flame%20-%20Rain.cmd) on Windows to play as the Griffin in the storm with GI, golden shafts, contact shadows and ambient occlusion. A normal launch still starts with the chicken at dusk. You can select the Griffin and the storm independently.

```sh
godot -- --gi --shafts --contact --rain --griffin
godot -- --griffin
```

When the phoenix hovers, use the mouse to line up the reticle with a gold mark. Hold right-click to tighten the view from 59 to 42 degrees. The camera rises to keep the wing marks in reach. Click when the sight turns teal or press **F** for an assisted cast. **Tab** switches to point-and-click aiming.

The floating card shows Quill charges, reserve, five armor segments, health, leap readiness and dodge recovery. **X** refills early. An empty Quill refills automatically in 1.2 seconds. The radar follows the phoenix and the three gold segments above it show the marks you have lit. The timing ring prompts you to leap the ember wave and sidestep the dive. The camera widens to show the lane, then returns to your shoulder on the opposite side of the ridge.

The Griffin accelerates at 40 m/s² and brakes at 52 m/s². A jump starts at 9.6 m/s. A dodge travels 3.3 m in 0.30 seconds with 0.20 seconds of recovery. Getting hit drains 35 points from armor first, then health. If health reaches zero, both refill at the next hover. The original encounter rule still applies. A dive can extinguish a mark and lighting all three wins.

**J** changes heroes without losing progress. **R** keeps the selected hero and weather. **F2** suspends the fight and **F1** returns from the Studio. The encounter uses the [Studio rig](studio/griffin.gd) with [animations and lights for the ridge](ridge_griffin.gd). Hero selection in First Flame never edits a Studio profile.

### Rain on the ridge

Press **B** during the fight to compare the weather from the same position. **R** keeps the chosen weather for that replay. **G**, **V**, **C** and **O** remain independent. **H** hides the interface for a clean view. The lanterns sit outside the playable area. The phoenix's downstroke sends a ripple through the puddles and pushes the rain aside. During a dive the glare fades along the marked path. Screen-space reflections can fade near the edge of the camera view.

The rain uses [Lantern Hollow's particle shader](storm/rain.gdshader) and a [ridge material](storm/wet_ridge.gdshader) that preserves the original paper textures. The included stereo rain loop can be regenerated with `python tools/rain_sound.py` and NumPy.

To test the switch and time the same camera path four times per setting, run the following commands. The timing CSV goes in `.qa/rain/`. Add `--capture-off` or `--capture-on` after `--compare-rain` to save matched stills instead.

```sh
godot --headless --fixed-fps 30 --script isle_world/tests/journey_test.gd -- --gi --shafts --contact --rain --griffin
godot --headless --fixed-fps 75 --script isle_world/tests/handling_test.gd -- --griffin
godot --headless --fixed-fps 60 --script tools/griffin_encounter_test.gd -- --gi --shafts --contact --rain --griffin
godot --headless --fixed-fps 60 --script tools/phoenix_rain_test.gd -- --gi --shafts --contact --rain
godot --headless --fixed-fps 30 --script tools/playtest.gd -- --gi --shafts --contact --rain
godot --fullscreen --rendering-driver vulkan --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --compare-rain
```

## Lantern Hollow

[Lantern Hollow.cmd](Lantern%20Hollow.cmd) opens the separate night rain study in Godot 4.5.1. It uses the same Windows executable lookup as the studio. The scene has no dependency on the reference video. It does not read or write studio profiles.

```sh
godot res://storm/storm.tscn
godot res://storm/storm.tscn -- --tour
```

| Control | Action |
| --- | --- |
| T | Play the 41.2-second camera route, or interrupt it and take over in free flight |
| WASD, Shift, mouse | Move, sprint and look around |
| Space, Ctrl | Jump and dodge, or fly up and down in free flight |
| V, F | Switch between walking and the griffin, or toggle free flight |
| L or left click | Carry or put away the lantern during free exploration |
| Hold right click | Zoom in first person or free flight |
| B | Compare the storm and dry ground from the same spot |
| R, H, F3 | Return to the trailhead, show controls, toggle frame rate |
| Esc | Release the pointer, then press again to quit. Click to recapture. |

The dry comparison disables rain and spray, animated wet surfaces, screen-space reflections and volumetric fog. Both views use the same terrain, lamps, ambient occlusion and moonlight. Rain streaks use world-space velocities and local light falloff. Splashes and surface waves are sampled separately. Reflections depend on information visible to the camera. The ground and lamp posts have collision. Foliage is decorative.

```sh
godot --headless --fixed-fps 60 --script tools/storm_check.gd
godot --resolution 1920x1080 --disable-vsync --fixed-fps 60 --script tools/storm_check.gd -- --measure
```

The second command times the rendered trailhead after warmup, twice per setting in reverse order. The simulation advances in fixed steps while FPS is measured in wall-clock time.

## Movement Studio

Press **F2** in First Flame to enter the High Court. **F1** returns to the same encounter, including the original hero, marks, lighting and flight phase. The new movement and camera settings stay in the studio.

On Windows, double-click [Movement Studio.cmd](Movement%20Studio.cmd) to start in the studio. The launcher looks for Godot in `.qa/godot` and then on the PATH. It enables GI, shafts and contact shadows for First Flame. From a terminal, use `godot -- --studio` or append those lighting options yourself.

### Tune the Griffin

**Flame** opens on the Motion panel the first time you use this version. Hold W while you drag Forward speed or Acceleration. Watch the speedometer in the court and the predicted time to full speed and to stop. The default run reaches 7.8 m/s in 0.20 seconds.

- **Jump** controls takeoff speed, rise and fall gravity, air steering, ledge grace and the input buffer. The panel estimates maximum height and time in the air on level ground.
- **Dodge** controls distance, duration, recovery, momentum and the input buffer. The default sidestep moves 3.3 m in 0.30 seconds with 0.20 seconds of recovery. Hold W, tap Shift and press Space during the sidestep to jump on exit. Changes to a sidestep apply to the next one.
- **HUD** controls the floating card’s scale, side and vertical offsets, smoothing, glass opacity, idle fade and armor segmentation. Target plates and the Play radar have separate switches. Press **I** for the live guide.

The Studio uses [First Flame handling](isle_world/preview/handling.gd) with camera-relative steering, the court’s collisions and a separate set of tuning values. The full journey and the standalone fight share a fixed [profile snapshot](storm/griffin_flame.json). Editing the Studio profile leaves the active fight and the approach unchanged.

### Try a setup

1. With the panel open, **drag the scene** to frame the hero, **right-drag** to orbit, and scroll to change camera distance. Move with **WASD** or the arrow keys while tuning. Click a number to enter an exact value. Starting pitch applies immediately and on respawn.
2. Select **Explore** to look around freely and turn toward movement. Select **Combat** for camera-relative strafing or **Aim** to preview the close shoulder view. Each view has its own framing. For a front view, select Explore and orbit around the hero.
3. Choose **Griffin**, **Falcon-Man**, or **Chicken** in the Hero row. All three share one movement capsule. Try the ramp straight ahead, stairs beside it, stepping stones to the left, and narrow passage to the right. The stairs have a continuous collision slope to keep movement smooth.
4. Press **F2** to play with the mouse captured. Hold the right mouse button to aim. Click to cast a folded star at one of the seven practice targets. The reticle turns teal when you have a clear hit. Press **F2** or **Esc** to release the mouse.

**Griffin and the Crystal Quill.** Run `godot -- --studio --griffin` for a one-time start in Play with your current camera. Opening this preview leaves saved setups intact. Edits still autosave as usual. New setups default to Griffin. Older setups retain their original hero. For a full view, try Explore at 4.5 m distance, 1.45 m pivot height, zero offset and 52° FOV. Jump to open the wings, then aim to tuck them. The Quill moves with the casting hand and lights up on a practice cast. The star leaves the tip of the Quill. Both characters and targets use the same collision rules across camera modes.

| Studio control | Action |
| --- | --- |
| WASD or arrows | Move. Flame runs forward at full speed. Classic uses Shift to sprint. |
| Space | Jump |
| Shift or Ctrl in Flame, Ctrl in Classic | Dodge. Add A or D to choose a side in Flame. |
| F or left click in Play | Cast at the reticle. F also works while tuning. |
| X | Refill Quill charges from reserve |
| T | Start or stop the timing drill |
| H, I | Hide or show the overlay, open the HUD guide |
| Q, E | Swap the current shoulder, switch Explore and Combat |
| R | Return to the start and reset the drill, armor, health, charges, targets and hits |
| 1, 2, 3 | Switch to A, B or Flame |
| F2 or Tab | Toggle the panel and mouse capture |
| F1 or Esc with the panel open | Return to First Flame |

### Reading the court

The floating card follows the open side of the reticle. The top number shows available casts and the lower number shows the reserve. The amber arc tracks remaining charges and turns white while refilling. The court supplies a fresh reserve when the last set runs out. White segments show armor above a teal health strip. Top-right numbers give exact values. The jump and dodge icons brighten when ready.

Target plates follow the discs. White pips break before health. A hit removes one 20-point pip, then exposed targets take 25 damage or 50 at the center. Targets regenerate after a break. The radar shows bearing relative to the camera and estimated range. A red arc marks an incoming attack.

Press **T** to practice. The warning ring alternates between a wave and a lane attack. Be at least 0.32 m in the air when the wave lands or 1.95 m to either side of the starting line when the lane attack lands. Breaking the attacking target interrupts the warning. A miss costs 35 points, taken from armor first. These are Studio drills only.

### Compare and save

A, B and Flame save automatically. Older A and B setups keep their original values and controls. To compare two versions of Flame, save the current setup as a preset, then use **→ B** and confirm to overwrite B. Switch with **3** and **2** on the same stretch of the course. **Defaults** restores the active slot to its initial configuration. **Presets** and **+** let you save named copies, load them into any setup, update or delete them. Updates and deletions require a second click.

**Copy JSON** puts the active settings on the clipboard for a prompt. **Export file** creates a new JSON file in `user://movement_exports/` and opens its folder. The live setups and named presets live in `user://movement_studio.json` (on Windows, under `%APPDATA%\Godot\app_userdata\Ardent Isle`). The studio saves tuning values and hero choice. Temporary aim preview, position and mouse look reset between sessions.

The [studio scene](studio/studio.tscn) uses a separate viewport and physics world. The [movement controller](studio/motor.gd) and [orbit camera](studio/orbit_camera.gd) are independent of the [avatar](studio/avatar.gd). Both generated models are included. To rebuild with Python and NumPy, run `python studio/griffin_model.py` or `python studio/falcon_model.py` and reimport the project.

## How the encounter works

- **Wingbeats.** In [plumage.gd](plumage.gd), the shoulder drives the outer wing, followed by 16 individually pivoted feathers on each side. About a quarter of a second after the first rustle, a low thump lands, the camera dips, the scarf lifts, and [paper scraps scatter](downdraft.gd).
- **Aiming.** Each mark rides a point on the chest or a wing joint. [The game](clearing.gd) projects it onto the screen when you click. A star cast within 64 logical pixels follows that point through the flap.
- **The dive.** At the warning, [flight.gd](flight.gd) records the hero’s position. The path stays fixed. When the talons reach the hero’s depth, the game checks the sideways distance once. A full sidestep moves 3.3 units in 0.30 seconds with Light movement or 2.85 units in 0.36 seconds with Classic. Both clear the 1.95 units from the center to the edge of the lane.

## Test and build

After importing the project, run the gameplay and dodge tests from the repository root.

```sh
godot --headless --fixed-fps 30 --quit-after 3000 --script tools/playtest.gd
godot --headless --fixed-fps 30 --quit-after 7500 --script tools/lanes.gd
```

The first script checks 43 outcomes, including lighting changes, a missed cast, a full orbit, losing a mark, victory, and replay. The second checks 72 combinations of starting position, flight direction, and player response. To repeat it at 24 or 60 fps, change `--fixed-fps` and set `--quit-after 17000`.

These studio tests use isolated settings files. The last script also runs in a rendered window if you omit `--headless`.

```sh
godot --headless --script tools/studio_profiles_test.gd
godot --headless --fixed-fps 60 --script tools/studio_motion_test.gd
godot --headless --fixed-fps 60 --script tools/studio_flame_test.gd
godot --headless --fixed-fps 60 --script tools/studio_test.gd -- --gi --shafts --contact
```

### Compare global illumination

Lighting starts in the original mode. Press **G** to switch, or launch with `godot -- --gi` to start with SDFGI. Allow a moment for the indirect lighting to settle. The ridge and valley contribute bounce light. The moving birds and paper scraps receive it without being baked into the scenery.

After importing, run these separately in Godot 4.5.1. Leave movement and zoom controls untouched. Omit `--fullscreen` to test the default 1280 × 720 window.

```sh
# Capture matched pairs with the HUD hidden.
godot --fullscreen --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --capture
# Time the full encounter with the HUD visible.
godot --fullscreen --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd
# On Vulkan, skip presentation to measure throughput independently of display refresh.
godot --fullscreen --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --offscreen
```

The benchmark warms up both settings, then times four runs per setting in alternating pairs. Each run skips 30 frames for the lighting to settle and measures 960 frames through the first dive and recovery. The 60 Hz step fixes the simulation. FPS uses elapsed wall time between draws. Each run must complete one pass at the same simulation time. The offscreen test needs the renderer to keep processing GPU resources every step. If it skips frames, use the displayed run instead.

Captures and per-frame CSVs go to `.qa/gi/` and are replaced on repeat runs. The offscreen capture option keeps the HUD visible to check the exact benchmark workload.

### Compare volumetric lighting with GI on

Start the game with `godot -- --gi --shafts` and use **V** to compare. The [mist shader](wing_mist.gdshader) shapes bands of denser mist near the phoenix. A [shadow-casting light](shafts.gd) shines through the moving wings and fades during the close pass to keep the dodge lane clear. Both effects are optional and start off unless requested.

These replays lock SDFGI on and change only the volumetric effect. The output goes to `.qa/shafts/`. Remove `--offscreen` from the second command to measure fullscreen presentation.

```sh
godot --fullscreen --rendering-driver vulkan --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --compare-shafts --capture
godot --fullscreen --rendering-driver vulkan --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --compare-shafts --offscreen
```

### Compare contact shadows with GI and volumetric lighting on

Start with `godot -- --gi --shafts --contact`. Press **C** to compare the chicken’s feet against the stone, then jump with **Space**. Contact shadows are off by default. [The controller](contact_shadows.gd) tracks the animated toes and heels. [The shader](contact_shadow.gdshader) approximates their short-range shadows on the ridge, fading the effect as each foot lifts. This local effect leaves the existing directional shadows and ambient occlusion in place.

The following commands keep both SDFGI and the shafts enabled. The matched stills include a jump. Timed runs use the same passive replay as the other lighting comparisons. Results go to `.qa/contact/`. Omit `--offscreen` to time fullscreen presentation.

```sh
godot --fullscreen --rendering-driver vulkan --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --compare-contact --capture
godot --fullscreen --rendering-driver vulkan --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --compare-contact --offscreen
```

### Compare ambient occlusion with GI, shafts and contact shadows on

The original encounter already used screen-space ambient occlusion (SSAO), and it remains on by default. Start with `godot -- --gi --shafts --contact` and press **O** to compare the shading between overlapping feathers and under the scarf. Add `--no-ao` to start with SSAO off.

These commands keep SDFGI, volumetric lighting and contact shadows enabled. Capture the two sets of stills in separate launches so the volumetric fog starts on the same frame. The last command times four runs per setting using the same replay. Results go to `.qa/ao/`. Omit `--offscreen` to measure fullscreen presentation.

```sh
godot --fullscreen --rendering-driver vulkan --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --compare-ao --capture-off
godot --fullscreen --rendering-driver vulkan --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --compare-ao --capture-on
# Save Godot's grayscale SSAO mask for the same frames.
godot --fullscreen --rendering-driver vulkan --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --compare-ao --capture-ao-buffer
godot --fullscreen --rendering-driver vulkan --disable-vsync --audio-driver Dummy --fixed-fps 60 --script tools/compare_gi.gd -- --compare-ao --offscreen
```

### Export for macOS

For a local macOS build, install the Godot 4.5.1 export templates and run the following commands.

```sh
mkdir -p build
godot --headless --export-release macOS "build/Ardent Isle.app"
```

## Rebuild the art and sound

The optional [generators](tools) use Python 3 and NumPy. The two birds share a cardstock texture and a relief map. The app icon is a render of the phoenix’s head.

```sh
python3 tools/birds.py
python3 tools/ridge.py
python3 tools/sound.py
godot --headless --editor --import
godot --script tools/icon.gd
godot --headless --editor --import
```

## Project history

The earlier Three.js voxel game is preserved on [codex/history-voxel](https://github.com/b33fydan/ardent-isle/tree/codex/history-voxel).
