# Pocket Rally 2 · Four Seasons

Open `/playground/rally-v2` for the unlisted, isometric-only preview. The original game at `/playground/rally` keeps the driver camera and online features. V2 shares route geometry, vehicle controls and timing with the original. It keeps its preferences, best times and personal ghosts under the `rally2:` storage prefix.

## Course artwork

The scenes and renders listed below are local files excluded from Git. Their links work in a local checkout after rebuilding or restoring the artwork.

| 3840 × 2160 PNG | Editable scene | Preset |
| --- | --- | --- |
| [Spring](spring.png) | [Blender](spring.blend) | Forest Run in sunrise rain |
| [Summer](summer.png) | [Blender](summer.blend) | Canyon Run at midday |
| [Autumn](autumn.png) | [Blender](autumn.blend) | Mountain Pass at sunset |
| [Winter](winter.png) | [Blender](winter.blend) | Alpine Sprint in falling snow |

[Compare all four](comparison.jpg). These are offline art renders. Blender Cycles renders geometry, materials, light and shadows from sections of the actual game routes. Unity applies a full-screen shader for colour, depth-of-field effects, bloom, airborne particles and tyre trails. The Unity source here is an Editor render pass.

## Rebuild

Run from the repository root with the site dependencies installed. The scripts target macOS, Blender 5.x at `/Applications/Blender.app` and a licensed Unity 6000.6.7f1 Editor installed through Unity Hub. Adjust the executable paths if needed. Back up hand edits to the four scenes before regenerating.

```sh
bash art/rally-v2/render.sh
bash art/rally-v2/finish.sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python art/rally-v2/canopy.py
node art/rally-v2/canopy.mjs
```

The first command samples the game routes, exports the shared props, saves the scenes and writes the four intermediate PNGs to `/private/tmp`. The second creates or reuses a scratch Unity project at `/private/tmp/PocketRally2Render`, runs the graphics pass and generates the contact sheet and WebP thumbnails. The last two commands bake 16 variants per tree species from `spring.blend` and pack the canopy textures. To rebuild only the thumbnails and sheet from finished PNGs, run `node art/rally-v2/preview.mjs`.

To update just the 37 in-game models, including the props from `roadside.py`, run the following command. It leaves the four source scenes and finished stills intact.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python art/rally-v2/seasons.py -- 0 3840 --props-only
```

## In the browser

The Three.js game uses the small GLB and WebP files in `public/rally-v2`. None of the full-resolution art or source scenes load during a race. Forest, desert, mountain and alpine stages use seasonal scenery across all three layouts each. The six specialist layouts retain their own scenery. Nearby objects are drawn in batches, with lower detail on the low graphics setting. The isometric camera uses baked canopies with geometry as a fallback. The Web Audio mix combines existing samples with synthesised vehicle and surface layers.

The seasonal stages use the terrain mesh to place the car, ghost, replay and tyre tracks. Tracks are visual only. The road surface and grip rules stay the same. The renderer batches small props inside the camera view and only draws the mirror when puddles are visible after warm-up. Auto lowers detail after two slow two-second intervals and restores it after six healthy intervals. High and Low stay fixed.

## Verification

Run `node --test scripts/test-rally-*.mjs` for game regression checks and `node --test art/rally-v2/test-renders.mjs` for the offline stills. Use `/playground/rally-v2?visualQA` for frame timing, draw calls and geometry counts during a race. Compare the same section, viewport and quality setting after loading completes.

The scenery test estimates main-view prop triangles at 26 camera positions per preset, using a 1440 × 900 aspect ratio. It excludes the track, terrain, cars, shadows and reflection passes. These figures measure submitted geometry. Use browser frame times to judge driving performance.

| Preset | Earlier V2 | Current |
| --- | ---: | ---: |
| Forest Run | 204,012 | 96,620 |
| Canyon Run | 330,070 | 157,275 |
| Mountain Pass | 218,131 | 100,164 |
| Alpine Sprint | 280,491 | 46,489 |
