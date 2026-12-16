# Pocket Rally 2 · Four Seasons
## Playtest notes and next graphics pass · 13 December 2026

**Start with one corner.** Take the Ford through the first right on Canyon Run. On entry the nose dips and the front wheels turn. The outside suspension compresses as the car takes a set. On exit the rear squats, the wheels gather speed and a copper cloud rolls out across the old line. The car is already clear of it when the split appears. That sequence is the test for the next build.

Keep the arcade handling, fixed overhead view, instant recovery, stage times and existing ghosts. Keep the pixel wordmark, warm cream type and orange start button. Scope changes to V2 and keep the original rally game intact.

### What I drove

I made short keyboard runs on the latest local build, concentrating on launches, first gates, steering, braking, leaving the road, pause and recovery. I also checked the garage and setup. These were opening sections, not full timed runs. Winter used a desktop browser resized to phone landscape. Physical phone and controller performance remain untested.

| Run | What stood out | Sample p95 frame time |
| --- | --- | ---: |
| Spring · Subaru Impreza · 1280 × 720 | The rain and worn road give the forest depth. On leaving the bend, the long, cool trail reads as a stripe even over the verge. | 17.4 ms |
| Summer · Ford Escort RS Cosworth · 1280 × 720 | The pale racing line leads the eye well. I could see the tyre tracks and flecks more easily than the dust cloud or the wheel rotation. | 17.0 ms |
| Autumn · Subaru · 1280 × 720 | Clean tarmac, leaves and warm shoulders make the road edge easy to read. The ghost competes with the car when they overlap at the first gate. | 17.9 ms |
| Winter · Subaru · 844 × 390 | At 63 km/h after recovery, the red lamps stand out but white spray blends into the road. The timer, recovery and message stack takes up nearly half the screen height on the left. | 17.2 ms |

The on-screen diagnostics showed a 16.67 ms average in these samples. The samples are brief and include different driving states. Use matched runs for performance decisions. The diagnostic strip is only present in the test view.

## 1 · Make weight and rotation visible

All eight rally cars have four wheel pivots. The current animation already advances by signed forward speed × elapsed time ÷ 0.52. At 80 km/h on the dial that works out to about 37° per frame at 60 fps. Small, evenly spaced spokes can appear almost stationary. It was difficult to distinguish rotation on both cars, even with the Subaru’s gold rims.

There is also a model-specific issue. The Subaru’s wheel parent is turned 180° around the vertical axis relative to the other seven. Applying the same local spin direction and inferring wheel side and axle from local coordinates can invert its response. The geometry exposed this risk. At racing scale I could not reliably judge individual spoke direction by eye.

1. **Calibrate the wheels.** At load time resolve each axle, wheel centre, rolling radius and spin direction in car coordinates. Separate steering from spin. Use signed distance travelled at each contact, including the difference between inside and outside wheels in a turn. Test forward, reverse, coasting and a rear handbrake lock.
2. **Give the eye a cue.** Try a slightly brighter spoke or a short sidewall marking at low speed. Blend into a soft rotating rim band as the spokes become too fast to resolve. Keep the hub crisp. Compare at the normal camera distance before adding geometry.
3. **Let the body settle.** Use damped lateral acceleration for outside compression, braking for nose dive and acceleration for rear squat. Keep the tyres on the road as the shell moves. Start with one or two pixels of visible body travel at 720p. Drive small bumps from distance and surface under each wheel so the rear axle reaches a bump after the front. Suppress chatter in reduced motion.
4. **Protect handling.** Apply movement to the visual model only. Reset the spring state on recovery, restart and car change. Freeze it on pause. Avoid adding roll on top of the current steering tilt.

**Pass when** the Ford and Subaru roll the same way, faster travel visibly changes the rims, the outside corner loads and releases once, and the car stays planted. Check all eight cars at 30, 60 and 120 fps with the same input trace. One circumference of travel should give one revolution without slip.

Implementation starting points include [vehicle animation](../components/rally/vehicle-visual.ts), [V2 presentation](../components/rally-v2/presentation.ts) and [the race update](../components/rally/world.ts).

## 2 · Give the dust a shape and a local colour

In [Toyota’s Portugal photograph](https://toyotagazooracing.com/-/media/TMC/tgr/global/contents/wrc/images/release/2022/rd04-day2/01.jpg), separate gold billows have pale, curling tops and dark debris underneath. In [Ogier’s Sardinia photo in L’Équipe](https://www.lequipe.fr/Rallye/Actualites/Malgre-une-ultime-frayeur-sebastien-ogier-s-impose-au-rallye-de-sardaigne/1568628), a dense brown base opens into a broad amber cloud behind the car. The lower and upper parts of the plume tell different stories about speed and light.

The [current wake](../components/rally-v2/wake.ts) already has stage colours, wind, turbulence, grit and lamp scattering. Rain selects the same cool spray for both wheels, including on muddy shoulders. Dry dust loses three quarters of its starting opacity by half its lifetime, just as it gains width.

- **Source colour at each rear tyre.** Share the [road palette](../components/rally-v2/road.ts) and surface rules. Blend road, shoulder, wetness and puddle coverage independently for each contact. Let existing particles retain their birth colour. Avoid reading pixels back from the GPU.
- **Separate the timescales.** Throw dark grit low and fast. Form a dense rolling cloud behind the axle. Let a smaller share of fine particles spread, catch the light and drift after the car has turned. Vary burst spacing, height and density with slip, load and wind. Keep the red glow close to the lamps and stronger under braking.
- **Test a bolder silhouette.** Compare current, 1.5× and 2× visible width two car lengths behind a fast gravel slide. Measure screen coverage, since larger transparent particles can cost more even at the same draw count. Keep the existing batch and particle limits for the first trial.

| Surface | Target from the race camera |
| --- | --- |
| Wet forest | Brown fans at the tread, pale mist above soaked ground, a brief one-sided splash at a puddle edge. |
| Dry canyon | Rust at the verge, ochre on the line, pale honey in the sunlit crown. Give this stage the widest lingering cloud. |
| Autumn asphalt | Leave clean rolling tyres quiet. Use a hint of smoke on heavy slip and warm grit or leaves when a wheel clips the shoulder. |
| Alpine snow | Low blue-grey shadow under bright broken powder. A bank strike should throw a taller, one-sided burst. |

**Pass when** a player can tell which tyre clipped the verge, the old cloud stays over the bend, and the car, next gate and road ahead remain readable. Check dusk braking, wind, low quality and a second pass through the same corner for repeating patterns.

## 3 · Lighten the race HUD and reserve refraction for still moments

The strongest cue in [this Horizon 6 race screen](https://www.4gamer.net/games/948/G094864/20260513032/SS/025.jpg) is the way large numbers sit directly over the scene with thin rules and small backing strips. Pocket Rally already has a good starting point in the translucent pause panel and bold italic heading. Use those to make a distinct family of instruments.

| Location | Proposed treatment |
| --- | --- |
| Upper left | A narrow smoked-glass timing strip with fixed-width digits and stage progress. Temporarily replace the best-time line with the signed split. Keep the stack height fixed. |
| Recovery | A persistent compact action with the +1.5 s cost visible and a 44 px touch target. Expand the label when stuck or focused. Keep the practice-run warning after use. |
| Upper right | Group utility icons on a single translucent rail. Keep pause immediately accessible. |
| Lower right | Large cream speed digits and a thin amber rev arc. Keep clear of Go on touch screens. |
| Lower centre | Stable co-driver strip with a strong direction cue and legible words. Fade the ghost locally when it overlaps the player. |
| Garage and pause | Give the car and seasonal artwork more room. Keep a single orange primary action. Use a smoked green tint, a fine light-catching top edge and a subtle displaced rim on the paused background. |

Prototype the timing strip on bright snow and dark forest first. During play use a tinted gradient and edge highlight. Trial real edge refraction on a frozen pause frame on higher settings, with undistorted text above it. Skip live scene copies and full-screen blur during racing. Offer a solid high-contrast fallback, visible keyboard focus and reduced motion. [Forza’s accessibility settings](https://support.forza.net/hc/en-us/articles/56909987078675-Forza-Horizon-6-Accessibility-Support) are a useful reference for adjustable contrast.

**Pass when** the split and recovery message share the same space, digits stay still as time changes, and the left stack fits within about one third of a 390 px landscape screen. Check keyboard, touch, controller, light and dark themes, portrait, landscape, tablet and desktop. Preserve the existing controls and recovery penalty.

## Review loop and release criteria

1. Record a repeatable Canyon Run launch, right turn and braking sequence. Keep the seed, camera, car, input timing and quality fixed. Record a second sequence with one wheel on the shoulder.
2. Compare the existing build with motion alone, then motion plus dust, then the lighter HUD. Review at normal speed first. Use slow motion to diagnose wheel direction, contact and cloud breakup.
3. Repeat on wet forest, autumn asphalt and snow. Time three warmed 60-second runs per setting on desktop and a physical phone. Track p95 and p99 frame time, stalls, GPU time and quality drops. At 60 Hz aim for p95 under 19 ms with at most 1 ms regression against the matched baseline. If the phone starts slower, protect its baseline.
4. If the budget slips, remove refraction first and reduce overlapping fine mist next. Preserve wheel response, timing legibility and the near-tyre burst. Run the rally tests, verify ghosts and recovery, and compare the original game before publishing.

**Recommended first review build** — the same Canyon Run corner in the Subaru and Ford, with corrected spin, weight transfer and wider, soil-coloured dust. Pair it with a winter HUD comparison at 844 × 390. Those two scenes will expose the most important trade-offs quickly.

## Implementation and retest · 13 December 2026

The local V2 build now includes wheel-specific rotation and blur, damped body movement, independent rear contact sampling, layered spray, a compact timer and rev gauge, and a translucent garage. High quality adds a refracting pause backdrop on supported larger displays. Auto and Low use tinted panels. The racing HUD uses no backdrop filters. The shared game only hands wheel control to V2 when the seasonal rig binds successfully.

### Driving checks

Compared the same opening keyboard sequence in the production preview before and after the graphics changes. The values below are short samples from the in-game diagnostics. Variations in input timing, scenery and browser scheduling limit the precision of comparisons.

| Test | Earlier p95 | Revised p95 | Revised average |
| --- | ---: | ---: | ---: |
| Summer · Ford · 1280 × 720 · Auto | 17.2 ms | 18.1 ms | 16.67 ms |
| Spring · Subaru · 1280 × 720 · Auto | 17.1 ms | 17.8 ms | 16.67 ms |
| Autumn · Subaru · 1280 × 720 · Auto | — | 17.3 ms | 16.66 ms |
| Winter · Subaru · 844 × 390 · Auto | — | 18.3 ms | 16.67 ms |

Additional checks included High in the rain, Low in snow, keyboard pause and resume controls, recovery penalties, ghost overlap, the 390 × 844 garage and landscape touch control placement. Graphics was restored to Auto. Phone dimensions used a desktop browser.

### Repeated wet stage

After the initial right turn, recover and accelerate for 925 ms. Steer for 370 ms, accelerate for 1,160 ms, countersteer for 425 ms, then accelerate for 1,120 ms. Apply the handbrake for 148 ms and brake for 280 ms. Alternate the first steering direction across 12 loops.

The first series logged two frames longer than 33.4 ms. The final series, after preloading the checkpoint maps and widening the pre-race reflection camera, logged one in the first loop and none in loops 2–12. Its final rolling sample measured 16.67 ms average, 17.7 ms p95 and 18.0 ms p99. The diagnostics retain the last 600 frame intervals and count long frames cumulatively. Two series alone cannot establish the cause of the occasional long frame.

### Regression checks

- All 130 rally and clay-trial tests passed. The production build and targeted lint completed successfully.
- Wheel direction and distance checked on eight imported models at 30, 60 and 120 simulation steps per second. These are simulation tests, not hardware frame rates.
- Flat-road height results agreed with the full mesh query at 5,208 sample locations across four seasons and both directions. 4,952 of those samples skipped the mesh raycast.
- Still to verify on hardware are sustained mobile performance, real touch and controller feel, and first-use frame spikes on a cold GPU. The live site has not been updated in this pass.
