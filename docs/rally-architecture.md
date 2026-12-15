# Pocket Rally client boundaries

| | Classic | V2 |
| --- | --- | --- |
| Page | `app/playground/rally/page.tsx` | `app/playground/rally-v2/page.tsx` |
| Client | `components/rally/` | `components/rally-v2/` |
| Runtime assets | `public/rally/` | `public/rally-v2/` |
| Server competition | `rally` | `rally2` |

Each client owns its menu, controls integration, world, renderer, model loader, audio playback and leaderboard views. Classic owns circuits, special vehicles, cockpit cameras and friend rooms. V2 owns the destination garage, sandbox, stage handling, adaptive graphics, replay director and music. A client must run with the other client's public folder unavailable.

## Shared code

Both pages ship in the same Next.js site. Keep reusable code in `components/rally-core/`. This includes stage definitions, the vehicle catalogue, checkpoint and replay rules, input and handling helpers, terrain materials, effects, base styles and UI primitives. Changes here can affect both clients. Keep cross-edition imports out of the clients and keep the core independent of both. The V2 setup module owns browser access for saved practice routes.

The site serves both clients through `/api/rally` and `lib/rally`. The player cookie is shared. V2 sends `edition: "v2"` for scored runs and uses the `rally2:` storage prefix. Omitted edition remains Classic for existing clients. Keep board keys, replay versions, checkpoint order and run validation compatible with historical data. Daily and tour rules live in `rally-core/competition.ts` so the server can use them without loading either game's renderer.

## Verification

Run `node --test scripts/test-rally-*.mjs scripts/test-clay-trial.mjs` and `npm run build`. The boundary tests follow both page imports, including dynamic imports, and check the V2 sample bank. When changing shared code, exercise both pages. Use a local test leaderboard or intercept score requests during automated driving so test runs stay off public boards.

## V2 modules

- `rally-game.tsx` coordinates React state, focus, menu transitions and the world lifecycle. `race-setup.tsx` renders the setup tiles. `setup-options.tsx` builds choices only while a picker is open and uses the same selection logic for previews and changes.
- `world.ts` coordinates each frame. `vehicle-dynamics.ts` integrates steering, tyre grip, acceleration and collisions before the crest solver applies vertical pose. Reset the dynamics and camera when moving the car back to a checkpoint.
- `camera-viewport.ts` sizes the renderer and updates orthographic projection after the rig sets zoom. Keep the last usable size when the host collapses and skip projection work when aspect, span and zoom are unchanged.
- `camera-rig.ts` owns chase smoothing and frames the garage, replay and finish. The replay director supplies cinematic shots. The rig and dynamics keep temporary vectors per instance.
- `stage-road.ts` builds the textured road and earth. The world registers that same geometry for height sampling and releases it with the stage.
- `stage-scenery.ts` places props, gates and flags. It returns fallback objects so the world can retire them when the detailed scenery loads.
- `stage-progress.ts` tracks accepted and missed checkpoints, sector times, reference deltas, notifications and practice reasons. The stage and world share one progress object. Reset it in place between attempts.
- `race-flow.ts` owns countdown, launch, pause, retry, finish and garage transitions. It starts a fresh recording per attempt and preserves held inputs across launch.
- `checkpoint-recovery.ts` restores the car at the previous checkpoint and applies the practice penalty during timed races. `codriver-session.ts` manages turn calls, subtitles and rejoin guidance, rewinding calls after recovery.
- `run-recording.ts` samples engine inputs and poses at separate rates. It keeps the exact finish in the validation trace and separates watchable footage from leaderboard data. The world applies the same pose logic to replays and ghosts, with terrain fallback for older recordings.
- `audio-session.ts` handles autoplay, gesture unlock, mute persistence and playback failures. `audio.ts` owns the engine mix and `sound.ts` supplies the seasonal sound bank.
- `world-loop.ts` owns animation scheduling, resize observation and keyboard, focus and visibility listeners. It passes elapsed seconds to the world at 30 Hz in the garage or pause menu and up to 60 Hz elsewhere. The world still applies the simulation time cap and replay rate.
- `render-pipeline.ts` creates the WebGL renderer, environment lighting, miniature renderer and frame metrics. The world releases stage objects before the pipeline disposes its GPU resources and removes the canvas.
- `input-session.ts` handles keyboard, blur and visibility events, polls the first connected gamepad and sends haptics and engine data before replay overrides the sample.
- `frame-stats.ts` publishes HUD snapshots after simulation and playback at roughly 14 Hz. Replay entry and seeks invalidate the throttle so the next frame shows the recorded speed and playhead even when paused.
- `control-sampler.ts` combines gamepad, keyboard and touch input. It tracks controller button transitions across frames. Its return object is reused, so copy values before applying replay overrides or storing inputs.
- `pause-menu.tsx` and `race-results.tsx` render the in-game dialogs. Keep focus markers on their default actions. The parent owns navigation, score requests and transitions to the next stage.
- `garage-menu.tsx` renders the car picker, driver field, setup button, destinations and start action. The parent saves the driver alias and restores focus after setup closes.
- `mesh-builder.ts` creates simple mobile boxes and rounded desktop geometry for the stage and fallback cars. Materials are independent so each owner can dispose its meshes safely.
- `vehicle-builder.ts` builds the local car and transfers its lights, targets, brake glows and pose to the detailed model. `vehicle-session.ts` checks the current selection before decoding and again before installation. Keep the fallback until the wheel rig succeeds, restore its lights on failure and dismiss loading after the first visible frame.
- `ghost-session.ts` owns the ghost car, source preference, replay and pending request. Garage preparation waits for the selected model before loading a ghost. Starting a run cancels outstanding requests while retaining the chosen replay. Changing cars or stages releases the clone before the vehicle.
- `race-preparation.ts` shares warmup across garage previews and start requests. Cancelling invalidates pending work, including ghost loading. A late model, shader compilation or audio unlock must never launch a cancelled attempt.
- `stage-loader.ts` builds lighting, terrain, scenery and effects. `stage-session.ts` installs the route index and road heights before attaching the presentation. Both stage changes and shutdown invalidate pending work, clear ghosts and presentation resources, then release the stage root. The render pipeline survives destination changes and releases the sun shadow map on shutdown.
- `presentation.ts` coordinates the frame and shares the race or replay clock across modules. `stage-lighting.ts` manages the sun, sky, mountain backdrop, fog, floodlights and reflective signs.
- `vehicle-presentation.ts` prepares car materials, binds the wheel assemblies, projects the tyre shadow and fades nearby ghosts. Its wheel dimensions also determine where tracks and verge sounds originate.
- `spatial-audio.ts` calculates replay Doppler, wheel contact and camera-relative crowd, water and roadside sound. Reuse its road distance for the wheel wake so the renderer and mixer sample the same surface.
- `stage-environment.ts` owns windborne debris, tyre tracks, wheel spray and water reflections. `road-materials.ts` binds the weather and wear uniforms to the road and prepares the finish lane and crest shading.
- `render-lifecycle.ts` guards asynchronous field installation, bounds the wait for foliage and restores render state after preflight. Clear it before releasing the scene root so late loads cannot replace a newer stage. The world still releases the scene graph after the presentation clears its offscreen resources.
- `race-simulation.ts` advances the countdown, driving physics, suspension, checkpoint recording and finish approach. Free play skips recording and gates. The world passes current attempt data on each frame and applies replay controls after the simulation step.
- `replay-playback.ts` controls replay timing, camera direction, seeking, engine telemetry and ghost poses. Explicit viewing preserves the background replay preference. Recorded poses use their saved height and rotation, with terrain sampling for older recordings.
- `stage-effects.ts` coordinates scenery, airborne state, surface effects, weather and the fallback plume for one stage. Rain and snow follow the replay clock during playback. The visual particle budget can change independently of the sound mix.
- `menu-navigation.ts` owns open panels, focus restoration and keyboard and gamepad navigation. Its stable action ref lets the running world call current menu handlers without recreating the renderer.
- `result-session.ts` owns one attempt's token, result, medal report and upload status. A retry uses the original attempt and leaves local statistics alone. An earlier response cannot overwrite the next attempt. `score.ts` owns the V2 start and leaderboard requests.
- `preferences.ts` scopes settings to V2 and handles unavailable storage. `use-preferences.ts` connects driver edits, controls and screen weather to React. Graphics, audio, ghost selection and the sandbox use the same storage helpers. Keep the existing key names and control version when moving settings.
- `personal-best.ts` reads and writes the best time and replay for a board and car. The world reuses a validated personal ghost for live deltas and checkpoint splits. Rival and leader ghosts supply their own checkpoint comparisons.

## Performance review

The frame loop uses instance-owned simulation, input and camera objects. Keep storage reads, score requests and result updates outside the per-frame work. The HUD subscribes to its own store. Preserve this boundary when changing the menu.

Stage selection builds a temporary group of props in `stage-scenery.ts`. Keep its materials independent of shared stage textures so the entire group can be released after detailed scenery loads on either device class. A failed load leaves the group in place. The field library shares the download across selections and checks that the stage is still current before and after parsing.

`terrain.ts` generates the ground mesh, road paint and contact shading. Its height sampler and jump colours interpolate the same triangles, including the stretched outer terrain. `field-materials.ts` builds the weather, foliage, building and canopy shaders. Keep uniform objects shared with the field so changes to wind, snow, cloud drift and tyre trails reach existing materials.

`scenery-placement.ts` emits seeded props in course order, independently of device quality. It shares the route index with `stream-layout.ts` so banks and bridges reserve space before planting. Keep random draws in the same order when changing placement rules. `field-batches.ts` groups the emitted props for desktop or mobile, builds instance buffers and pairs tree atlases with their depth materials. `verges.ts` renders the planned streams and service road.

`landscape.ts` assembles the field and advances wind, traffic and tyre trails. `field-visibility.ts` handles the terrain window, camera margins, speed-dependent density and partial instance uploads. Call `invalidate()` when a canopy atlas becomes available, even if the camera is stationary.

When profiling destination changes, compare the same stage after a full rotation through all seven locations. Check scene object counts, geometry and texture counts, and first-race frame times separately. Desktop browser touch emulation does not measure physical iOS GPU performance.
