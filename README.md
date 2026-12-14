# Ardent Isle

A little paper chicken, a red scarf, and a phoenix big enough to blot out the sky.

![A scarfed chicken faces the phoenix on a mountain ridge at night. Gameplay captured in Ardent Isle.](public/captures/phoenix.webp)

**First Flame** is the first playable encounter in Ardent Isle. Cast folded stars to light the marks on the phoenix’s chest and wings. After each of the first two hits, jump the wave of embers and watch the bird circle the ridge. When it cries and lifts its wings, get outside the glowing lines. Getting caught knocks you back and puts out one mark.

## Play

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
| Space | Jump the wave |
| Shift | Dodge toward the side with more room |
| A or D with Shift | Choose which way to dodge |
| H | Hide or show the interface |
| R | Restart |
| Esc | Quit |

## How the encounter works

- **Wingbeats.** In [plumage.gd](plumage.gd), the shoulder drives the outer wing, followed by 16 individually pivoted feathers on each side. About a quarter of a second after the first rustle, a low thump lands, the camera dips, the scarf lifts, and [paper scraps scatter](downdraft.gd).
- **Aiming.** Each mark rides a point on the chest or a wing joint. [The game](clearing.gd) projects it onto the screen when you click. A star cast within 64 logical pixels follows that point through the flap.
- **The dive.** At the warning, [flight.gd](flight.gd) records the chicken’s position. The path stays fixed. When the talons reach the chicken’s depth, the game checks the sideways distance once. A full sidestep moves 2.85 units in 0.36 seconds, enough to clear the 1.95 units from the center to the edge of the lane.

## Test and build

After importing the project, run the gameplay and dodge tests from the repository root.

```sh
godot --headless --fixed-fps 30 --quit-after 3000 --script tools/playtest.gd
godot --headless --fixed-fps 30 --quit-after 7500 --script tools/lanes.gd
```

The first script checks 27 gameplay outcomes, including a missed cast, a full orbit, losing a mark, victory, and replay. The second checks 72 combinations of starting position, flight direction, and player response. To repeat it at 24 or 60 fps, change `--fixed-fps` and set `--quit-after 17000`.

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
