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
- `camera-rig.ts` owns chase smoothing and frames the garage, replay and finish. The replay director supplies cinematic shots. The rig and dynamics keep temporary vectors per instance.
- `stage-road.ts` builds the textured road and earth. The world registers that same geometry for height sampling and releases it with the stage.
- `stage-scenery.ts` places props, gates and flags. It returns fallback objects so the world can retire them when the detailed scenery loads.
- `stage-progress.ts` tracks accepted and missed checkpoints, sector times, reference deltas, notifications and practice reasons. Each attempt gets fresh progress and recording objects.
- `run-recording.ts` samples engine inputs and poses at separate rates. It keeps the exact finish in the validation trace and separates watchable footage from leaderboard data. The world applies the same pose logic to replays and ghosts, with terrain fallback for older recordings.
- `audio-session.ts` handles autoplay, gesture unlock, mute persistence and playback failures. `audio.ts` owns the engine mix and `sound.ts` supplies the seasonal sound bank.
- `world-loop.ts` owns animation scheduling, resize observation and keyboard, focus and visibility listeners. It passes elapsed seconds to the world at 30 Hz in the garage or pause menu and up to 60 Hz elsewhere. The world still applies the simulation time cap and replay rate.
- `render-pipeline.ts` creates the WebGL renderer, environment lighting, miniature renderer and frame metrics. The world releases stage objects before the pipeline disposes its GPU resources and removes the canvas.
- `control-sampler.ts` combines gamepad, keyboard and touch input. It tracks controller button transitions across frames. Its return object is reused, so copy values before applying replay overrides or storing inputs.
- `pause-menu.tsx` and `race-results.tsx` render the in-game dialogs. Keep focus markers on their default actions. The parent owns navigation, score requests and transitions to the next stage.
- `garage-menu.tsx` renders the car picker, driver field, setup button, destinations and start action. The parent saves the driver alias and restores focus after setup closes.
- `vehicle-builder.ts` builds the local car and transfers its lights, targets, brake glows and pose to the detailed model. The world checks the selection generation and game mode before installing the model and releasing the fallback.
- `ghost-session.ts` owns the ghost car, source preference, replay and pending request. Garage preparation waits for the selected model before loading a ghost. Starting a run cancels outstanding requests while retaining the chosen replay. Changing cars or stages releases the clone before the vehicle.
- `race-preparation.ts` shares warmup across garage previews and start requests. Cancelling invalidates pending work, including ghost loading. A late model, shader compilation or audio unlock must never launch a cancelled attempt.
- `stage-loader.ts` builds lighting, terrain, scenery and effects. The world installs the road height data before attaching the presentation so props use the new stage when they sample the ground.
- `race-simulation.ts` advances the countdown, driving physics, suspension, checkpoint recording and finish approach. Free play skips recording and gates. The world passes current attempt data on each frame and applies replay controls after the simulation step.
- `replay-playback.ts` controls replay timing, camera direction, seeking, engine telemetry and ghost poses. Explicit viewing preserves the background replay preference. Recorded poses use their saved height and rotation, with terrain sampling for older recordings.
- `stage-effects.ts` coordinates scenery, airborne state, surface effects, weather and the fallback plume for one stage. Rain and snow follow the replay clock during playback. The visual particle budget can change independently of the sound mix.
- `menu-navigation.ts` owns open panels, focus restoration and keyboard and gamepad navigation. Its stable action ref lets the running world call current menu handlers without recreating the renderer.
- `result-session.ts` owns one attempt's token, result, medal report and upload status. A retry uses the original attempt and leaves local statistics alone. An earlier response cannot overwrite the next attempt. `score.ts` owns the V2 start and leaderboard requests.
- `preferences.ts` scopes settings to V2 and handles unavailable storage. `use-preferences.ts` connects driver edits, controls and screen weather to React. Graphics, audio, ghost selection and the sandbox use the same storage helpers. Keep the existing key names and control version when moving settings.
- `personal-best.ts` reads and writes the best time and replay for a board and car. The world reuses a validated personal ghost for live deltas and checkpoint splits. Rival and leader ghosts supply their own checkpoint comparisons.

## Performance review

The frame loop uses instance-owned simulation, input and camera objects. Keep storage reads, score requests and result updates outside the per-frame work. The HUD subscribes to its own store. Preserve this boundary when changing the menu.

For the next profiling pass, measure repeated destination changes on physical iOS devices. Stage selection builds fallback scenery, then installs a detailed field once the library loads. Mobile releases the fallback objects while desktop hides them. Compare peak GPU resources and first-race frame times before changing either path. In `landscape.ts`, isolate field construction from the visibility and detail updates so each can be measured separately.
