# Christmas Kingdom • Magic playtests

14 December 2026 • Local production builds in headless Chrome

## 1 • Decorating and saving

[Magic drawer](book.jpg) · [Two lanterns](lanterns.jpg)

Opened Magic by keyboard and placed two lanterns. The initial run tapped occupied tiles while a campaign tip obscured the error. Moved placement guidance into the active tool, suppressed campaign prompts in the postgame and replayed on clear snow. Both pieces survived reload. The two lanterns scored six Magic including the first style bonus.

## 2 • Wonders and celebrations

[Fireworks](fireworks.jpg) · [Northern Lights](aurora.jpg)

Bought all eight projects through their cards. Duplicate effect IDs appeared when project actions used a shallow UI snapshot. Routed the actions through the authoritative simulation and repeated the purchases. Hosted fireworks, allowed the event to expire, then switched to the Observatory’s free Northern Lights.

## 3 • The North Pole Express

[Ride along](train.jpg)

The first track attempt left the train at the platform. Replaced manual starting-tile selection with routing from a station to a tapped destination. Hired Pippin, laid 15 tiles with two taps and followed the freight train through a complete return journey. The simulation tests also cover river crossing, saving mid-route and switching services.

## 4 • Expansion and Midnight challenges

[Sugarpine Woods](land.jpg) · [Challenge picker](trial.jpg) · [Victory](return.jpg) · [Retry](retry.jpg)

Used 844 × 390 touch emulation with reduced motion. Cleared trees near the new settlement flag and returned the camera to the Keep at nightfall. The first victory left multiple buildings destroyed despite awarding 60 Spirit. The revised challenge restored every pre-battle building and kept the medal. Replayed with a vulnerable Keep, no troops and Santa recovering to exercise defeat. Returning restored the original buildings and the land purchase without awarding a medal.

## Reproduction

Run the site locally. Set SITE_URL to the preview origin and HALLOWS_PLAYWRIGHT to a Playwright installation with Chrome available. Run `node scripts/playtest-magic.mjs N` with N from 1 through 4. Repeat loop 4 with TEST_DEFEAT=1. Each run uses a fresh browser context and a prepared postgame save with ample resources to reach the features directly. Screenshots go to /tmp/magic-N. The tests check browser errors and saved outcomes.

The separate `node scripts/playtest-hallowseve.mjs final` run starts a fresh Adventurer story, uses normal controls and the game’s speed selector, then continues after victory. These timed checks cannot establish player enjoyment or physical mobile performance.

## Earned Spirit check

[Tree of a Thousand Wishes](wish-tree.jpg) · [Northern Lights over the surviving settlement](northern-lights.jpg)

The fresh Adventurer run finished all twelve nights with 488 Spirit, 113 happy families and 251 visits. Built a snowman garden and reloaded with 492 Spirit. Bought the tree for 150 and hosted the Northern Lights for 35, leaving 307. No browser errors were recorded. Seven buildings still needed replacement after the campaign. The protection added for optional challenges applies only after Christmas.

Chrome reported 30 fps with full effects at the sampled points. This falls short of the 60 fps desktop goal. The local production and isolated TypeScript checks passed. Lint reported three unrelated warnings. The full working tree also contained separate Rally TypeScript errors during the run. Light, dark and system checks passed at widths 1440, 820 and 390 respectively.
