# Slime build playtest · 13 December 2026

## Five mines and walking Wardens

I started with an empty profile in Chrome, sold ore, reached levels 2 and 4, visited both new mines, equipped three skins and bought an upgrade. The level, equipped colour and purchase survived a reload. The exchange now has a continuous brick back wall and a closed surround at the entrance.

On the first run, a Warden tagged me before I could get to the nearby refuge. I added a short warning, changed the compass to point to safety and played the same route again. The Warden kept chasing through an echo cast, stopped at the mint circle and walked away. On another run, breaking sight behind a boulder ended the chase. The Warden spotted me again when I stepped out. Simulation tests cover gliding out of range, patrol movement, immunity, retaining ore when caught, earlier saves and all 21 gallery entrances.

The full survey run cleared the five rushes and collected all 15 minerals. All five best times were visible after reloading. That run began before the final warning and compass changes. I separately repeated the Warden escape and the XP, skin and workshop checks on the release build.

The production build and TypeScript checks passed. Lint reported 13 unrelated warnings. I checked keyboard navigation, emulated standard gamepad and touch inputs, reduced motion, sound, site themes and widths of 390, 820 and 1440 pixels. Physical devices remain unverified. Run the new checks with a production preview on port 3047 and Playwright available.

```sh
npm run test:mine
SITE_URL=http://127.0.0.1:3047 node scripts/playtest-mine-wardens.mjs
```

## Earlier three-mine build

### Pass 1 · Can I see what I’m mining?

I played the three caves in Chrome through Playwright, using movement keys, mouse look, tool keys and the shop controls. I followed the waterfall, mined copper and iron, froze and banished the Knocker, drilled through the Foundry and sold the haul for 147 credits. The first deposit grew back as iron. I sold again, sampled Crystal Depths and The Hollow, and checked the mineral book after reloading.

The lamp bleached the pickaxe on a narrow screen. A monster could spawn behind an intact seam. I excluded the headlamp from tool lighting, adjusted the portrait grip, highlighted nearby crystals and separated the performance readout from the tool belt. Monster placement now checks for a clear path in front of the player. The replay showed the Knocker in the opening and its icy reaction after a cast.

[First-person view](the-old-works.jpg) · [Waterfall](waterfall.jpg) · [Frozen Knocker](frost.jpg) · [Digging a gallery](excavation.jpg)

### Pass 2 · Why go back?

I repeated the mine, fight, drill, sell and reload loop across all three caves. A quick sale was convenient, but fetching the nearest deposit again felt too similar. I added rotating shop orders with a one-time premium per haul, an itemised counter, a dealer reaction and workshop access at the empty counter. The new exchange paid 177 credits for the same haul, including a 30-credit iron bonus. I bought Swift swing and mined the new seam.

The optional rush route also exposed a snag on the outer edge of the Fault gallery. A straight drilling approach now glides past the timber support. A regression test exercises both outer lanes in every gallery. The lamp now sits farther back to soften glare up close.

[Counter](exchange.jpg) · [Sale](sale.jpg) · [Crystal Depths](crystal-depths.jpg) · [The Hollow](the-hollow.jpg)

### Verification

- Chrome production previews on Apple M4 Pro. The drivers send browser inputs and use the game's optional readout to navigate. They do not inject inventory or unlocks. Touch and standard gamepads were emulated. Physical phones, physical gamepads and M1 performance remain unverified.
- Tested multi-touch movement, swipe, glide, jump, drilling, a core, switching tools, selling and workshop access. Tested standard gamepad controls, sales, settings and disconnect pausing. Keyboard checks included focus, pause, reduced motion and walking back to the shop.
- Reviewed the Games page and game at widths of 390, 820 and 1440 pixels, and touch in landscape. Verified light, dark and system themes.
- Rendered the original jazz and sound cues in a browser, listened to the mixed sample and checked silence, music mute and gentle mode. [Audio excerpt](mine-audio.wav)
- Production build and TypeScript passed. Lint had 13 warnings in existing unrelated files and no errors. The release suite passed 361 tests including 21 mine checks, plus 28 multiplayer checks for the existing game.

### Final replay and performance

The final survey run cleared all three rushes, including the Fault bypass. The book showed all nine minerals after the run. After a reload the gallery count and all three personal bests were still present. A separate free-play replay completed four sales across three mines and bought an upgrade. I also walked back to the counter without using recall and checked that releasing mouse lock paused the game.

Chrome used Auto quality at a 1920 × 1080 target. The frame display reports batches of 60 frames. The table gives the median FPS across logged batches, the highest batch p95 frame time and independent peak draw counts. Two of the 197 logged batches ran below full resolution during The Old Works. These are browser measurements on one machine.

| Area | Activity | Median FPS | Highest p95 | Peak calls | Peak triangles |
| --- | --- | ---: | ---: | ---: | ---: |
| The Old Works | Explore | 60 | 18.5 ms | 148 | 230,278 |
| The Old Works | Rush | 60 | 18.5 ms | 153 | 206,966 |
| Crystal Depths | Explore | 60 | 18.3 ms | 182 | 299,022 |
| Crystal Depths | Rush | 60 | 17.1 ms | 165 | 284,958 |
| The Hollow | Explore | 60 | 18.5 ms | 156 | 349,502 |
| The Hollow | Rush | 60 | 18.5 ms | 140 | 306,948 |

## Repeating the checks

Start a production preview on port 3047. With Playwright and Chrome installed, run the following from the repository root. Set MINE_PLAYWRIGHT to the module path when Playwright lives outside this checkout.

```sh
npm run test:mine
node scripts/test-mine-audio.mjs
node scripts/test-mine-inputs.mjs
node scripts/playtest-mine-free.mjs
node scripts/playtest-mine.mjs --survey
```
