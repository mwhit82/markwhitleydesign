# Santa’s Village interface review

14 December 2026 · Local production build

[Title](sv-title.jpg) · [Opening night](sv-night.jpg) · [Dawn](sv-day.jpg) · [Landscape catalogue](sv-phone-build.jpg)

Entered from the Games card, completed the first night, placed the cocoa stall and opened settings, visitors and the hidden-controls view. Fixed pale text on selected catalogue items and replaced the duplicate Defence shield on the Market tab. Verified the revised selection in landscape. The first keyboard pass lost focus when leaving the guide. The repeat passed with focus restored to Settings after two Escape presses. Checked light, dark and system themes.

Chrome touch emulation at 844 × 390 with reduced motion included portrait rotation and a save reload. The in-game sample showed 54 fps with reduced effects. This is a single desktop browser observation. Physical phone performance remains unmeasured.

The browser controls adapt [CommonUI](https://dev.epicgames.com/documentation/unreal-engine/overview-of-advanced-multiplatform-user-interfaces-with-common-ui-for-unreal-engine) menu layering and [Apple game controls](https://developer.apple.com/design/human-interface-guidelines/game-controls) guidance on clarity and reach. The existing game URL and save keys remain unchanged.

[Portrait storybook](sv-portraitbook.jpg) · [Landscape storybook](sv-smallbook.jpg) · [After rotation](sv-first.jpg)

Replaced the long guide with four illustrated pages. Tested guard selection, magic, locating the sawmill and opening the market at dawn. Corrected camera framing after rotation. Checked the inset dropdown at 1280, 844 and 568 pixels.

## Selection, motion and score

[Difficulty list](difficulty.jpg) · [Orders](orders.jpg) · [Crews](crews.jpg) · [Visitors](visitors.jpg) · [Build here](quick-build.jpg) · [Characters at dawn](sv-dawnzoom.jpg)

Run `node scripts/playtest-hallowseve.mjs controls` and repeat with `touch`. Set SITE_URL to the local preview and HALLOWS_PLAYWRIGHT to the installed Playwright path if needed.

The first run sent guards to a patch of snow and tried to build on the same spot the next morning. The game correctly selected the guard now standing there. The repeat chose a clear patch and verified placement preview, cancellation, the ordinary build path, first sale and both score previews. The desktop sample was 52 fps at 1280 × 800. The reduced-motion touch emulation sample was 60 fps at 844 × 390. These were momentary readings in Chrome. No physical device test was performed.

## Four release playtests · 14 December 2026

All runs used fresh local Chrome sessions with public controls and accelerated game speed. No resources or game state were injected. The first run used the prior production preview. The next three ran on the local development server as changes landed, with a separate production build for regression checks.

1. **Opening** reached November 12 after cocoa, watchtowers, a workshop and a bakery. Earnings got lost in fast-forward. The first happy visit each day now names the family and displays the actual coins and Spirit awarded. The [tourism replay](first-visit.jpg) showed Bramble family, three coins and two Spirit.
2. **Tourism** reached chapter six with 212 coins and 210 Spirit after the festival, but capacity fell from 18 to 12. Scouting now reads the same force the simulation will dispatch, includes camp and difficulty adjustments and offers guard positioning or recruitment.
3. **Recovery** let the kingdom fall on November 19. Retrying restored the dawn checkpoint. A kingdom with zero troops and only one tower had received an optimistic rating. Corrected it and added the [rebuild list](rebuild.jpg). A production replay replaced the stall using normal resources and moved it [back into construction](restored.jpg).
4. **Campaign** used a mixed economy and active expeditions. Christmas morning arrived after 12 nights and 160 raiders defeated. Added a snowman garden, then [reloaded Holiday 1](holiday.jpg) with 723 coins and 492 Spirit. By December 18, population was 22 with 12 beds. Disabled recruitment needed a direct explanation and a path back to building cottages. The results screen now includes happy families and visits.

The strongest moments were a first sale and choosing how to recover after a raid. Late in the campaign, coins and Spirit accumulated faster than this strategy spent them. More optional festive projects would give prosperous villages additional goals. Observations are from scripted gameplay, with human family playtesting and physical phone performance still outstanding.

The housing replay filled [all 18 beds](no-beds.jpg), placed a cottage from the workshop and [resumed recruitment](housed.jpg) with capacity for 24. The shortcut stays visible while scrolling. A separate reduced-effects touch replay rotated the viewport and resumed from saved progress.
