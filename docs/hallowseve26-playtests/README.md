# Hallows Eve · The Christmas Kingdom

Local browser playtest journal · 14 December 2026

The biggest change in the opening is that building one small stall brings visible customers, earnings and magic before the first full preparation period ends. The most useful surprise in the late game was how much of the market could be lost while the Keep was still at full health.

## 1. Opening

After the three introductions the original unattended kingdom reached day four across five seeds. In the new Chrome opening, I selected the free-of-coins cocoa stall, built on the suggested plot and saw two happy families with four Spirit by 43 seconds of daylight. That included construction, travel and service. The first run kept showing a request for the stall after the first sale. I made the lesson retire on placement, added lamp strings and tested through night three. The replay reached November 12 with 13 happy families.

![Dawn after night three](01-opening.jpg)

## 2. Three village layouts

These observations came from separate browser runs. Each began with the same resources and one extra watchtower. The runs used different amounts of daylight, so these totals measure the outcomes of the individual runs, not the relative profitability of each attraction.

| Chapter six run | Happy families | Coins | Spirit | Population / capacity |
| --- | ---: | ---: | ---: | ---: |
| Tourism, post office, inn and skating | 34 | 146 | 158 | 8 / 12 |
| Production, recruitment and a second sawmill | 40 | 217 | 132 | 24 / 24 |
| Mixed village, rink and station | 36 | 175 | 128 | 24 / 24 |

The tourism run lost housing and attractions. The small Keep meter concealed the losses. I added a dawn report naming lost buildings, more frequent arrivals for inns and emergency supplies for coins. In a separate simulation the workshop ran through the supply of planks and left over 1,300 toys. Automatic operators now maintain building reserves. Manually staffed workplaces can override this behaviour.

![Railway after a tourism-first opening](02-tourism.jpg)

## 3. Campaign and strategy

A fresh Adventurer run using the browser controls cleared the three camps, won Christmas Eve, continued building a snowman garden and reloaded the kingdom with 113 happy families. The dawn report caught two lost cottages. I added help for overcrowding, guild repairs, new duties for available elves and a more demanding Commander wave mix.

![The market and the dawn report](03-dawn.jpg)

The repeatable simulation comparison uses ordinary resource costs, recruitment and construction. For seeds 261225, 17 and 83 the unattended Adventurer villages fell on night five. Building and recruiting without commanding the army lost one village on night twelve and left two with camps outstanding. Commanding the army cleared all camps and won all three games. On the default seed that strategy won Storybook and lost Commander on night eleven. Early inaction is still quite forgiving.

## 4. Production replay

I used a fresh local Chrome profile, saved a squad with Shift-drag, played all twelve chapters, continued after victory and built another attraction. The kingdom had 110 happy families at victory and 112 on reloading. The HUD sampled 59, 60, 60 and 60 fps in this desktop run. These are short samples, not minimum frame rates. The browser script uses the player-facing speed menu up to 16× and early nightfall, so the approximately three-minute wall time cannot predict normal campaign length. Neither campaign injected resources or edited game state.

![A shift-drag selection](04-squad.jpg)

![Winter market and Christmas Express](04-market.jpg)

![The first holiday after Christmas](04-holiday.jpg)

I corrected the stale remaining-camps prompt on the victory screen, gave each holiday a fresh wish and added a return point before optional challenges. A separate Commander browser run deliberately lost and retried November 5. It restored the dawn timer at 4:00 with the Keep at 76% and the previous night's lost stall still gone.

![Dawn retry](04-retry.jpg)

The 844 × 390 touch emulation used Storybook and reduced effects. I checked rotation at 390 × 844 and restored the game after a reload. The site checks covered Light at 1440, Dark at 820 and System at 390, including keyboard dialog entry, Tab, Escape and focus restoration in landscape.

## Assessment

My provisional design scores are based on the recorded play, not ratings from players.

| Area | Estimate / target | Remaining issue |
| --- | ---: | --- |
| Christmas atmosphere | 8 / 9 | The central square is festive. The outer terrain still feels sparse. |
| Visual quality | 7 / 9 | Detailed buildings mix with simpler scenery and characters. |
| Village building | 7 / 9 | Several attractions use the same service interaction. |
| Strategy | 7 / 8 | Sending the whole army together is often enough. |
| Battles | 7 / 8 | The safe early nights need more reasons to intervene. |
| Learning | 7 / 8 | More help with losing housing and rebuilding would help. |
| Another day | 7 / 9 | Holiday wishes rotate, but late-game rewards need more variety. |

The next useful test is a family playing unprompted at normal speed. Watch whether they notice the first wish, understand why their market closed and choose to rebuild after a loss. No external family study or physical phone testing has taken place.

## Reproduction

Run the local site and set SITE_URL to its origin. The browser runner needs Playwright and Chrome. HALLOWS_PLAYWRIGHT can point at an existing Playwright installation. Use a separate test browser profile, as the runner does automatically.

- Run `node scripts/playtest-hallowseve.mjs opening` for the first three nights.
- Use `tourism`, `industry` and `balanced` for chapter six, or `campaign` and `final` for the full story.
- Use `DIFFICULTY=Storybook node scripts/playtest-hallowseve.mjs touch` or `DIFFICULTY=Commander node scripts/playtest-hallowseve.mjs retry`.
- Screenshots and the JSON run log go under `/tmp/hallows-<mode>`. Browser timings can vary with load.
- Run `npm run test:hallowseve26` for the regression tests and `node scripts/balance-hallowseve.mjs` for the fixed-step strategy comparison.

![Reduced effects after a touch reload](04-touch.jpg)
