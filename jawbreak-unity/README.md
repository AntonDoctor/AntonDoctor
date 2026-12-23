# Jawbreak for Unity

The big wave shark surfing game as a Unity project. The wave, sharks, surfer, spray and sound are all made by code when the game starts, so there are no models, textures or audio files to import.

## Play it

1. In Unity Hub choose **Add project from disk** and pick this `jawbreak-unity` folder.
2. Open it with Unity 2022.3 LTS or Unity 6. If Hub says the exact version is missing, choose the one you have and accept the upgrade.
3. Wait for the import. The first open switches the project to linear colour and creates `Assets/Jawbreak/Jawbreak.unity`.
4. Press **Play**.

To make an app, use the **Jawbreak** menu: *Build for this computer* or *Build for the web* (needs the WebGL module).

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Climb / drop | Left / Right or A / D | Drag left or right |
| Pump | Up or W | Drag up |
| Stall into the barrel | Down or S | Drag down |
| Jump | Space | Jump button |
| Pause, mute, graphics | P, M, G | On screen in the menu |

## Where things are

| File | What it does |
| --- | --- |
| `Scripts/Sim.cs` | Rules: wave shape, surfer, sharks, scoring, difficulty. No graphics. |
| `Scripts/Game.cs` | Builds the scene, reads input, moves the camera. |
| `Scripts/Water.cs`, `Resources/Jawbreak/Water.shader` | The wave. |
| `Scripts/Models.cs`, `Geo.cs`, `Rig.cs` | Shark, surfer, board, island, gulls. |
| `Scripts/Fx.cs` | Spray, splashes, foam rings, slow motion. |
| `Scripts/Film.cs`, `Film.shader` | Glow, sun rays, lens water, speed blur. |
| `Scripts/Sound.cs`, `Hud.cs` | Sound and screen text. |

To change the difficulty, edit `Direct` and `StepShark` in `Sim.cs`.

## If something goes wrong

- **Errors about the Input class:** set *Project Settings > Player > Active Input Handling* to *Input Manager (Old)* or *Both*.
- **Everything is pink:** the project must use the Built-in Render Pipeline. Leave *Project Settings > Graphics > Render Pipeline Asset* empty.

Fonts: Knewave and Barlow Condensed, under the licences beside them.
