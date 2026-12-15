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
