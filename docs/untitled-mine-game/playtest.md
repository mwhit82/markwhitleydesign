# Untitled Mine Game — family build

13 December 2026 · [Controls and replay instructions](README.md) · [Audio sample](mine-audio.wav)

## Playtest findings

I used fresh Chrome profiles, Playwright keyboard and mouse inputs and the in-game performance display. I inspected the resulting screenshots, recorded a trip through the Foundry and listened to the Web Audio mix. The routes use known coordinates. They neither teleport the player nor inject progress.

**First review — movement and recovery.** I cleared the original three mines, deliberately missed jumps and let each monster catch me. The lift hid the first ore and fast jumps could snap up from underneath a ledge. I moved the lift backdrop, raised the camera and corrected the landing checks. The revised game also carries a roll through to its landing when you let go of the controls.

**Second review — returning with treasure.** I took the three rare chambers. Beams sometimes blocked the view during the escape. I added a camera cutaway, clearer alarm turns, stronger monster warnings, ramp boosts, a rare-ore trail and a fix for returning from the Workshop after a win. The original route still took only 2:43 with map knowledge and offered few choices off the tracks.

## Exploring and digging

- In the first excavation run I dug through seven galleries, missed a jump in each mine, got caught by all three monsters, retried and banked every haul. Times were 1:01, 1:12 and 1:38 including penalties. Backtracking through every hole felt repetitive.
- I added seven bypasses, rare seams off the centre line and a survey of each dig site. The next run took four bypasses, found all three vaults and banked all nine minerals in 1:01, 1:11 and 1:39. That paid 1,983 credits. Buying three upgrades and reloading left 1,803 credits and all three best times.
- I checked the roll frame by frame in browser screenshots. Some hazard stripes stayed visible when the beam disappeared. I grouped the stripes with each beam and tucked the companion onto the backpack for the roll. I added gallery pins and saved gallery discoveries so a return trip can have a different goal.
- A full pack trades cheaper minerals for more valuable ones. In one run I left the Foundry and Railhead with copper, iron and gold, then traded the last copper for duplicate gold in the vault. The mineral book counts minerals brought back. The alternate test route now keeps the wall treasure and skips the vault.

- The final pinned route cleared all three mines in 0:56, 1:09 and 1:37. I banked 2,143 credits and all nine minerals. I verified gallery progress, unlocked levels and personal bests after reloading. Across runs I entered all twelve galleries and tried all seven bypasses.

A known route takes around four minutes. The 15–25 minute first-time goal remains unverified. No children took part in the automated playtests. The biggest question for a first-time player is whether they spot the yellow arrows and turn into a gallery before trying to run the whole shaft.

## Production measurements

The bypass and vault run used Chrome on Metal, Apple M4 Pro with 24 GB, a 1920×1080 viewport and Auto graphics. Each row shows median FPS, the largest displayed 95th percentile frame interval and peak draw calls and triangles over 60-frame sample windows. Peaks can occur in different windows. These are browser frame intervals. The benchmark preceded the final gallery pin and beam grouping changes.

| Mine | Phase | Median FPS | Highest p95 | Calls | Triangles |
| --- | --- | ---: | ---: | ---: | ---: |
| The Old Works | Explore | 60 | 18.5 ms | 182 | 276,282 |
| The Old Works | Escape | 60 | 18.2 ms | 153 | 260,978 |
| Crystal Depths | Explore | 60 | 18.5 ms | 230 | 357,862 |
| Crystal Depths | Escape | 60 | 17.1 ms | 187 | 343,876 |
| The Hollow | Explore | 60 | 18.6 ms | 185 | 409,400 |
| The Hollow | Escape | 60 | 17.3 ms | 153 | 396,680 |

The first window averaged 47 FPS. Auto reduced resolution to 1728×972 and recovered to 1080p. All measured chase windows ran at 1080p. M1 performance, physical controllers and real phones or tablets still need device testing.

The final survey replay also held a median 60 FPS in every phase. The initial window averaged 30 FPS while another test was running. Auto recovered to 1080p after five scaled windows. The final Hollow chase peaked at 18.5 ms p95, 152 calls and 384,084 triangles. Crystal Depths had the highest chase draw count at 186 calls. These runs overlap with other checks, so the figures describe this machine and workload.

## Verification

- 16 simulation and model checks passed, including collision, alternate seams, all twelve galleries, core gates, full packs, pins, banking, save validation and roll recovery.
- Chrome touch emulation covered 390×844, 844×390 and 820×1024. I used the virtual stick and Mine together to reach a core. A simulated standard gamepad covered menu navigation, mining, riding, jumping, music adjustment and disconnect pause. Keyboard navigation, reduced motion, light, dark and system themes passed at the site level. I inspected layouts at 390, 820 and 1440 pixels.
- Offline audio checks covered the three musical cues, rock breaks, jump scares, master mute and music mute. The generated 14-second sample moves from exploration into a chase.
- Production build, TypeScript, focused lint and site checks passed. Full lint reported 13 existing warnings. The combined photography, Rally, HallowsEve and The Anomalous checks passed 307 tests. The multiplayer suite passed 28 checks. Soccer98 checks passed in the initial build.
- The local preview uses an isolated project snapshot with the mine changes to keep concurrent Rally work separate. Nothing was published.

## Screenshots

[Title](title.jpg) · [Sidekick](sidekick.jpg) · [Riding](slide.jpg) · [Touch drilling](touch.jpg) · [Gallery pins](survey.jpg) · [Excavation](excavation.jpg) · [The Old Works](the-old-works.jpg) · [Crystal Depths](crystal-depths.jpg) · [The Hollow](the-hollow.jpg) · [Mineral book](minerals.jpg)
