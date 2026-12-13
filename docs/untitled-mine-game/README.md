# Untitled Mine Game

A single-player browser game for a WebGL 2 browser. Open **Games → Untitled Mine Game → Play**. For a quieter first run, turn on **Gentle scares** in Settings before entering the lift.

![The gorilla miner and his companion](title.jpg)

## Your first trip

1. In **The Old Works**, hold Mine at the first copper deposit. Walk up the tracks to the **Foundry** sign. The yellow sidekick hops towards the entrance, rides on the backpack in tight spots and turns into a board for fast travel.
2. Follow the yellow arrows off the tracks. Walk into the rock while holding Mine. Each cleared section leaves a real opening. Turn inside the tunnel to cut sideways. The survey shows your position in yellow, the core as a white diamond and intact seams in their mineral colours. Dark shale breaks fastest. Gold, diamond and Voidstone hide off the centre line.
3. Walk up to the glowing core. Follow the teal arrows if a bypass opens, or retrace your tunnel. Pause and choose a gallery to pin it to the compass. Pin the same gallery again to clear it. The mineral book counts the galleries you’ve escaped with. Choose any two galleries in the first two mines and any three in The Hollow. Extra cores earn credits. A full pack still lets you dig. More valuable minerals replace cheaper ones, and surplus wall ore pays a small dust bonus.
4. Fill both counters and ring the alarm at the far end. There’s no chase until you ring it. **Keep moving forward** when the camera turns. Ride downhill, jump at the chevrons for a boost and approach low beams head-on to roll. Escape through the centre of the lift arch.
5. A capture lets you retry at the alarm with your haul intact. Each retry adds five seconds. Escape to bank your haul, add discoveries to the mineral book and spend credits in the Workshop.

| Action | Keyboard and mouse | Standard controller | Touch |
| --- | --- | --- | --- |
| Move | WASD | Left stick | Left stick |
| Look | Drag, trackpad scroll or arrows | Right stick | Swipe the cave |
| Drill or mine | Hold left click or F | Hold RT | Hold Mine |
| Jump or rebound | Space | A | Jump |
| Ride the board | Hold Shift | Hold LB or B | Tap Ride to toggle |
| Trigger alarm | E | X | Alarm replaces Mine |
| Pause | Escape | Start | Pause icon |
| Menus | Tab, Enter, Escape | D-pad, A and B | Tap |

[Listen to a 14-second sample](mine-audio.wav) of the exploration and chase music with mining and movement sounds. **Sound** has independent master and music levels. If your browser blocks gamepad audio, tap or press a key once. Reduced motion keeps the camera level and removes the forward spin under beams.

Best times, upgrades, discoveries and preferences stay in this browser at this site address. A private window or a different host or port starts a separate save. A refresh ends a trip in progress. There are no accounts. Landscape gives more room for the touch controls. VR and multiplayer are outside this build.

## Development and replay

The game route is `/playground/untitled-mine-game`. Use the project's standard development server, or run `npm run build` followed by `npm run start -- -H 127.0.0.1 -p 3047` for production profiling. The glTF file is ready to serve. To regenerate the models from the project root, run the following with Blender 5.1.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P scripts/blender-mine.py
```

Run `npm run test:mine` for simulation and asset checks. To repeat the production playtests, use installed Chrome with Playwright. The browser driver is optional and can be kept outside the project. Set `MINE_PLAYWRIGHT` to the absolute path of the Playwright package if it isn't installed locally. Set `PORT` if the preview uses a different port.

```sh
node scripts/test-mine-inputs.mjs
node scripts/test-mine-audio.mjs
node scripts/playtest-mine.mjs --recovery
node scripts/playtest-mine.mjs
node scripts/playtest-mine.mjs --survey
```

The input test uses Chrome touch emulation and a simulated standard controller. The first campaign route intentionally misses a jump and allows each monster to catch the player. The second tries the bypasses and collects the three secret minerals. The survey route pins alternate galleries, turns the camera and digs into the outer seams. All three use a fresh Chrome profile, play with keyboard and mouse inputs, spend credits and check the lift after reloading. The driver reads positions from the optional performance display. It prints the temporary folder containing screenshots and the run log. These are repeatable routes with known map coordinates, so they measure mechanics and frame pacing more reliably than first-time player difficulty.

See the [playtest notes](playtest.md) for observations and device limits.
