# Pocket Rally V2 performance review

Baseline `8e95d7d` on 15 December 2026. Review only. The local production build used desktop Chrome with a 402 × 874 touch viewport at device pixel ratio 3. Score requests were intercepted. This measures the mobile rendering path on desktop hardware. GPU time, iOS memory pressure and thermal throttling remain unverified.

## 1. Reduce synchronous stage creation

The largest measured block was `StageSession.mount()`. It runs from the menu callback, including stage construction and the fallback vehicle. The preparation UI can appear first, but input and progress updates still wait for that work. These are single instrumented samples in milliseconds, excluding asynchronous asset completion. Warm-up measures the separate `presentation.warmStart()` call.

| Destination | Clear | Mount | Warm-up |
| --- | ---: | ---: | ---: |
| Utah | 6 | 118 | 17 |
| Sweden | 1 | 96 | 14 |
| Scotland | 2 | 135 | 18 |
| Namibia | 2 | 107 | 18 |
| Japan | 2 | 85 | 21 |
| Corsica | 2 | 110 | 22 |
| Finland | 2 | 74 | 19 |

- First remove the redundant 256 KiB RGBA allocation and 65,536-pixel generation loop in `stage-loader.ts` for scenic stages. `terrain.ts` disposes the initial map and creates another before the first draw. Keep the original map for any non-scenic fallback.
- Measure route generation, terrain, road, props and vehicle setup separately. `stage-session.ts`, `terrain.ts`, `landscape.ts`, `landmarks.ts` and `floodlights.ts` construct route indices. Share one read-only index where the points match. Avoid feeding bulk terrain queries through the per-frame string cache.
- When an event changes the selected car, `rally-game.tsx` configures the stage with the old car before choosing the event car. Pass the final choice into stage creation once. Verify cancellation during rapid changes and stale model completion.
- If long tasks remain, move the dominant pure data computation off the main thread or yield between cancellable phases. Keep the current stage intact until its replacement is ready. Test cold starts and repeated switches separately.

## 2. Preserve vehicle detail while reducing render work

An automated Corsica run crossed all 18 checkpoints. Across 1,529 instrumented frames, browser frame intervals had a 16.7 ms 95th percentile and none exceeded 34 ms. CPU time around render submission averaged 1.63 ms, with 3.10 ms at the 95th percentile. Presentation averaged 0.20 ms and simulation 0.09 ms. Submission time excludes asynchronous GPU completion.

| Per frame | Mean | 95th percentile | Peak |
| --- | ---: | ---: | ---: |
| Draw calls | 74 | 83 | 89 |
| Triangles | 62,126 | 90,898 | 94,342 |

A separate sweep sampled 26 route positions per destination, two frames each, with the garage car. The player used 23 calls and 13,424 triangles in Corsica, Scotland and Japan. Four rolling rims and two brake halos accounted for six calls. Test batching compatible static body panels and instancing matching wheel parts. Preserve independent suspension, steering, lights, paint and replay motion. Check the other seven cars and ghosts before generalising.

Corsica sedge and bracken averaged about 20,300 triangles together, Scotland grass and flowers 19,500, and Japan grass and ferns 14,600. Each species already takes one call. Test cheaper distant tufts only if device GPU timings justify it. Keep dense vegetation at the road edge and use the existing speed thresholds to avoid flicker.

## 3. Memory and dependencies

Three cycles through all seven destinations in one tab gave 16–20 MiB of used JS heap after forced collection and 11–13 MiB of backing storage. At the Finland endpoint of each cycle the readings were 18/19/18 MiB heap, 12/12/12 MiB backing storage, 45/45/45 textures and 190/192/192 geometries. No sustained growth appeared in this sample. These counters do not capture total GPU or process memory. Repeat with vehicle swaps, active ghosts, clip export and long sessions before ruling out leaks.

A traversal of transpiled runtime imports from `rally-game.tsx` reached 102 V2 and 27 shared TypeScript modules. No runtime cycle or direct Classic dependency appeared. External imports were React, Next Image and Three.js including its examples. The production route reported 434 kB first-load JS, including 108 kB attributed to the route. This excludes later dynamic downloads and media.

- `rally-game.tsx` loads the world dynamically but imports presentation eagerly, bringing in scenery and the GLTF loader. Measure deferring optional standings, events and replay tools before moving core rendering behind another network request.
- Import ramp and pose helpers directly from `rally-core/jumps` in recovery, playback and stage sessions. The current path through `scenery.ts` obscures ownership. This is a maintenance improvement with no demonstrated frame-time benefit.
- Keep bounded vehicle source caching and per-stage cleanup. Avoid pooling mutable Three.js scenes until the load-time savings and ownership costs can be measured.

## Validation for the next change

Compare the same routes, car, weather, camera and quality tier before and after each change. On iPhone 16 Pro and iPad Pro M4, record cold launch, repeated stage switches, first five seconds of driving, night rain, replay and a second race with a ghost. Separate frame intervals, CPU work and GPU timing where available. Check that touch input remains responsive, scenery stays grounded and memory returns to a stable range.

## Implementation and follow-up measurements

The following work applies to V2. The Classic game and shared core are unchanged. The browser checks used a local production build and intercepted score requests, with the same desktop Chrome touch profile as the baseline.

### 1. Route and terrain generation

Stage construction now shares one spatial index for each immutable set of route points. The weak keys let discarded stages and sandbox routes be collected. Bulk terrain work bypasses the per-frame query cache. Scenic stages skip the temporary ground texture and reuse 256 KiB of deterministic grain pixels. Each stage still owns and disposes its GPU texture.

A comparison against the previous terrain generator with the same synthetic road heights and site inputs produced byte-identical positions, normals, colours and texture pixels for all seven destination presets. A separate comparison with the pre-extraction simulation at `723d65f` matched 33,600 physics and follow-camera samples across seven destinations and eight cars.

### 2. Stage construction

The loader yields between phases once a task has used 8 ms. This is a scheduling target. A single phase can exceed it. Terrain generation yields every 24 grid rows. The last rendered frame remains on screen while the replacement is under construction. A newer selection cancels the previous build and disposes its partial scene. The race waits for the current build and vehicle. Event launches pass the intended car into the loader directly.

One sample per destination, in milliseconds. The longest slice sums active generator work between yields to the browser. Elapsed time includes those waits. Neither measurement includes teardown, model downloads or subsequent warm-up.

| Destination | Previous synchronous mount | Updated active work | Longest slice | Elapsed |
| --- | ---: | ---: | ---: | ---: |
| Utah | 118 | 107 | 20.8 | 131 |
| Sweden | 96 | 91 | 15.7 | 106 |
| Scotland | 135 | 123 | 33.1 | 144 |
| Namibia | 107 | 90 | 18.4 | 110 |
| Japan | 85 | 79 | 17.0 | 89 |
| Corsica | 110 | 109 | 29.7 | 124 |
| Finland | 74 | 71 | 14.2 | 81 |

The browser has more opportunities to handle input and paint progress, at a cost of 3–14 ms more elapsed time in these samples. The final phase beginning with lighting still took 25.5 ms on Scotland and 24.9 ms on Corsica. Profile lighting, water, field construction and vehicle setup individually before splitting that phase again.

### 3. Vehicle rendering

Compatible opaque panels share a mesh. The four spinning rim faces share one instanced draw with independent transforms and blur. Glass, lights, steering and suspension remain independent. A route sweep in Corsica, Scotland and Japan measured 17 player draws compared with 23, retaining 13,424 triangles. Tests cover the wheel matrices and blur on all eight cars at 30, 60 and 120 Hz.

### 4. Mobile vegetation

Stable per-instance thresholds reduce the density of small ground cover towards the outside of the mobile view. The central driving area retains its original density. The table shows approximate mean triangles for the sampled species, separate from total scene triangles.

| Destination and species | Baseline | Updated |
| --- | ---: | ---: |
| Corsica sedge and bracken | 20,300 | 16,486 |
| Scotland grass and flowers | 19,500 | 15,272 |
| Japan grass and ferns | 14,600 | 11,102 |

A fresh Corsica profile covered 1,531 frames and all 18 checkpoints. Mean calls dropped from 74 to 68, with a 95th percentile of 77 and a peak of 83. Mean triangles fell from 62,126 to 59,789. Frame intervals stayed at 16.7 ms at the 95th percentile and none exceeded 34 ms. Mean CPU submission increased from 1.63 to 1.74 ms, with the same 3.10 ms 95th percentile. The reduced draw count has yet to show a measurable frame-rate gain on this hardware.

### 5. Module loading

World and presentation now load together at startup. Events, standings, leaderboards, results and replay tools are separate imports. Countdown starts fetching results ahead of the finish. The production build reported 23.8 kB for the page and 245 kB for first-load JS, previously 108 kB and 434 kB. The first-load figure excludes the dynamically requested engine, other chunks and assets. It cannot establish total bytes to the first playable frame or a cold-start speedup.

### 6. Session and input checks

A 278-second session cycled all eight cars, then finished Corsica twice, Japan twice, Scotland and Corsica again. All six runs crossed 18 checkpoints. Three runs displayed a personal ghost. Keyboard pause and resume, replay seeking and an MP4 export succeeded. The 95th percentile frame interval was 16.7–16.8 ms per run. No sampled driving interval exceeded 34 ms.

After forced collection, garage JS heap readings were 20, 21, 21, 21, 22 and 22 MiB. Backing storage held at 13–14 MiB. The first and final Corsica garage samples both reported 226 geometries and 46 textures. The 2 MiB heap increase merits a longer soak. These counters exclude total process and GPU memory. macOS reported nominal thermal state at every 15-second sample. Physical iOS heat, memory pressure and sustained GPU performance remain open checks.

In a separate three-cycle sweep of all seven destinations, the Finland endpoints measured 18/19/18 MiB of JS heap, 12 MiB of backing storage, 45 textures and 186/185/186 geometries. Sampling followed forced collection.

Chrome touch emulation registered all 48 steering changes while holding Go, split between portrait and landscape. At widths of 390, 820 and 1,440 CSS pixels, Events and Leaderboards received keyboard focus and closed with Escape. Two overlapping stage requests followed by a car change mounted only the newest selection, and Sandbox started successfully. The tablet check used light mode and reduced motion. The other two used dark mode.

The isolated production build, TypeScript, scoped lint and 267 automated tests passed. The next validation priority is a sustained run on iPhone 16 Pro and iPad Pro M4, particularly after ghost races and video export.

## Diagnostics and follow-up playtest, 15 December 2026

Open [/playground/rally-v2?diagnostics=1](https://www.markwhitley.design/playground/rally-v2?diagnostics=1) to record silently for this visit. The ordinary game link leaves diagnostics off by default. A driver can still enable the visible frame counter in Control.

1. Leave graphics on Auto. Start from a fresh page and drive the default course. Try a second run against the personal ghost, then a wet night stage and a mountain climb.
2. Open the steering wheel button labelled Control and expand Race performance. Choose Copy report before leaving the page or stopping diagnostics. If clipboard access fails, select the text in the report.
3. When comparing devices, note the device, browser, orientation, power-saving mode and where a hitch was noticeable. These details are not collected automatically.

The report keeps twelve runs in memory, newest first. It contains no driver names, inputs or raw replay data. No diagnostic report is submitted with a score. Each row includes destination, route, conditions, graphics setting, latest buffer size, average and peak main-view draw counts and triangles, peak geometry and texture counts, peak sampled GPU time where supported, lean-frame share and up to eight quality change timestamps. The first interval after a pause is ignored. P95 is rounded to milliseconds and capped at 500+. A stall is an interval over 50 ms. The first five seconds and whole run have separate peaks.

Stage build time spans the most recent stage generator, including browser yields. The longest task excludes waits. The same build measurement applies to retries of that stage. It excludes downloads, subsequent async scenery work, shader warm-up and countdown. Enabling the counter after loading a stage leaves the build figure unavailable until the next build. GPU samples can lag and are unavailable in some browsers. Geometry and texture counts are resource counts, not bytes.

### Changes since 6f42c05

- Skyline painting yields within each ridge layer. The search for a clear finish area stops when the remaining candidates cannot improve on the best cost. A direct comparison with the previous search matched centre and rotation on all 42 routes and directions.
- Cached car and scenery files feed separate GLTF parsers directly. The installed loader already copies the binary chunk, so the extra full input copy was unnecessary. Tests mutate and dispose one parse while checking that the other remains independent.
- Under transient pressure, mobile Auto thins edge vegetation progressively before dropping resolution. Stable per-instance thresholds preserve the central corridor. Sustained overload and repeated stalls still trigger the existing tier reductions.
- Ridge mist takes its colour from the local horizon. Rain deepens shaded hollows and overcast conditions soften tyre contact shadows. Rock outcrops reuse the terrain grain with their own texture coordinates.
- Garage dialogs ease into view unless reduced motion is enabled. Aerial replay shots ease the orbit and camera height. Music dips gently during fast slides and water crossings while pace notes retain priority.

### Playtest results

A local production session in desktop Chrome with a 402 × 874 touch viewport and DPR 3 ran for 861 seconds. The test intercepted leaderboard requests. All 21 runs finished with 18 checkpoints, covering three cycles of the seven default destinations. The test selected all eight vehicles, varied cars during the middle cycle, paused and resumed with the keyboard, opened and sought each replay and exported an MP4. Six runs displayed a personal ghost.

The per-run 95th percentile driving interval was 16.7–16.8 ms. There were two 83 ms intervals, one in Utah and one in Corsica with ghosts. The timings alone cannot establish a cause. Garage heap after forced collection stayed between 20 and 23 MiB, and backing storage between 11 and 14 MiB. The three Sweden endpoints each showed 21 MiB heap, 12 MiB backing, 207 geometries and 45 textures. The Mac reported nominal thermal state in all 57 periodic samples. This does not measure iOS performance, total GPU storage or whole-process memory.

After that initial build, the first offscreen warm-up view now draws the ghost when available and restores its visibility and transform even if the draw fails. Repeat runs in Utah and Corsica with and without the ghost had no sampled interval above 34 ms. A further change enabled single-pass rendering only on cloned ghost materials. In a matched Utah scene the ghost alone dropped from 59 calls and 27,344 submitted triangles to 30 calls and 13,852 triangles. The final two Utah drives also had no interval above 34 ms. The second verified both offscreen and live ghost draws. These short retests do not guarantee a stall-free device session.

Final generator timings in milliseconds from one sweep. Hardware load and browser scheduling vary. The earlier longest slice column uses the measurements from 6f42c05.

| Destination | Earlier longest slice | New longest slice | Active work | Elapsed |
| --- | ---: | ---: | ---: | ---: |
| Utah | 20.8 | 17.7 | 90 | 113 |
| Sweden | 15.7 | 15.7 | 80 | 96 |
| Scotland | 33.1 | 18.6 | 115 | 148 |
| Namibia | 18.4 | 15.4 | 78 | 93 |
| Japan | 17.0 | 13.6 | 67 | 77 |
| Corsica | 29.7 | 15.0 | 90 | 114 |
| Finland | 14.2 | 15.4 | 66 | 76 |

The longest individual phase in Scotland was now road painting at 13.6 ms. Check the phone and tablet reports before further changes to the resolution budget. The production build, TypeScript, scoped lint and 272 automated tests passed. Browser testing used a clipboard stub for the copy action to preserve the system clipboard.
