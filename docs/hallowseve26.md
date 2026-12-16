# Santa’s Village v4

Play at `/playground/hallowseve26`. One local campaign carries the village from Halloween through Christmas Eve. Continue after victory for five-minute holidays, changing wishes, renewable resources and optional night challenges. See the [playtest journal](hallowseve26-playtests/README.md) for evidence and remaining work.

## First visit

Select guards, issue orders or use Santa’s magic in any order. The tutorial remembers completed actions, even across saves. Choose **Skip tutorial** on an opening card or in settings to turn off the remaining tips for this kingdom. The Storybook remains available.

Choose Storybook, Adventurer or Commander when starting a story. After the first defence, open Build and select Market. The first cocoa stall needs timber, planks and stone. Confirm the suggested site or tap to move it. Protect the southern road before the next attack. Tap the date for the scouting report and an early nightfall option.

The coin counter opens the visitor overview. Tap a family to follow it, or select a daytime elf and choose Follow. Visitors choose up to three destinations, queue for available spaces, generate coins and Spirit, then return to the west road or inn. Spend 10 Spirit through Santa for a 45-second daytime celebration or a 20-second protective ward at night. Use coins for new attractions, emergency supplies or guild repairs.

New stories automate staffing by default. Manual decisions override individual workplaces. Switch automatic crews off and back on in the visitor overview to reset those overrides. Automatic operators reserve raw materials when output stocks are high. Build more housing to replace capacity lost overnight.

Shift-drag to select a group, or use Army to select by role. Save three groups and choose a line or block formation. Right-drag or use two fingers to rotate. Use View to hide controls and Escape to restore them. Pause to issue orders. Speeds range from half speed to 16×. The automatic sunset transition caps the current speed at 4×. The previous guide below records the earlier mechanics for reference.

## Quick actions

Tap a guard, Santa or a daytime elf, then tap a destination. Choose an action beside the spot. The turquoise ring marks the selected character. Tap the character again to deselect.

You can also start with the destination. Tap a quarry or stone deposit and choose Mine to call a free elf. Tap clear snow and choose Santa to move him or cast Cheer or Shield when he arrives. Guard offers the nearest soldier or the whole army. Build opens a preview at the tapped site. Details opens staffing and upgrades. Escape backs out of the action menu.

At normal speed during daylight the village continues behind the Village and Visitors panels. Use the panel pause button to stop time. The panels pause automatically for the final 30 seconds before sunset, at night and at other speeds.

After a raid, the number on Village shows missing buildings. Choose one to preview a replacement at the normal cost. Roads and walls are excluded. The scout report shows the remaining raid strength. Position guards before the attack or recruit at a workshop. When beds run out, the workshop offers a cottage shortcut.

See the [release playtests](hallowseve26-playtests/santas-village/README.md) for the four latest runs.

## Christmas Kingdom

Continue after victory and choose **Magic** beside the main controls or inside Village. The game pauses while you choose a project. Complete the required building before enchanting it. A missing building has a shortcut to its construction preview.

| Wonder | Spirit | Base | Benefit |
| --- | ---: | --- | --- |
| Grand Christmas Carousel | 100 | Star carousel | Three families per ride and six bonus coins |
| Tree of a Thousand Wishes | 150 | Keep | The tree grows as wishes come true. Each match adds three Spirit |
| North Pole Express | 200 | Christmas Express | Lay a railway and choose passenger or freight service |
| Crystal Ice Palace | 300 | Frozen lake | Six skating slots and four extra Spirit per visit |
| Aurora Observatory | 350 | Lantern maze | Free Northern Lights and one extra Spirit per visit |
| Santa’s Flying Academy | 400 | Reindeer paddock | Flying service and twice as many scheduled arrivals |
| Grand Toy Factory | 500 | Toy workshop | Double output and eight bonus coins per toy sale |
| Kingdom Above the Clouds | 1,000 | Keep | A floating village above the square and double visitor Spirit |

**Decorate** is free. Tap snow to place each piece, tap again with another tool to replace it, then choose Done. Paths speed up travel. Erase clears decorations before construction. A kingdom holds up to 256 pieces. Variety adds Magic, as do projects, journeys, discoveries, events, specialists and medals. Ranks at 25, 65, 120 and 200 Magic add a family slot each, up to the overall limit of 16 families.

**Railway** starts at the station. Tap a destination to route rails and bridge water automatically. Add intermediate stops for longer lines. Undo removes the last tile. Trains shuttle along a single line of 4–128 tiles. Passenger service brings arrivals, coins and Spirit. Freight delivers wood, planks and stone. Ride along follows the train. The Flying Academy unlocks faster airborne passenger service.

**Specialists** cost 60 Spirit each. Juniper helps builders, Pippin speeds up trains, Noelle rewards wishes and Cedar speeds up workshops. These elves work outside ordinary crew slots. Pick a hired specialist to find them.

**Explore** adds land for 75 Spirit per region. Complete a building within the flag circle to discover a treasure, recover 50 Spirit and receive ten units of the region’s material every 30 seconds. Sugarpine Woods provides timber, Moonlit Glade supplies stone and Sunrise Vale produces planks.

**Celebrate** hosts one 45-second event at a time. Try the Festival of Lights for construction, a toy parade for sales, Great Snowfall for skating, the Reindeer Festival for arrivals, Northern Lights for Spirit or New Year fireworks for wishes. **Memories** records firsts, visits, journeys, wins and your best Magic score.

**Midnight** offers three optional challenges. A peaceful checkpoint is saved before each. A win restores the settlement with a medal, earned Spirit and any ward cost deducted. After defeat, select Return to peaceful kingdom to resume the checkpoint.

See the [Magic playtest journal](hallowseve26-playtests/magic/README.md). Existing v4 kingdoms start with an empty project book.

## Persistence

The browser uses `hallowseve26-save-v4` and a separate `-dawn` checkpoint. A validated v3 or v2 kingdom can migrate without writing to its original key. A new story replaces the v4 save and clears that checkpoint. The optional postgame challenge stores a peaceful return point before starting.

---

## Archived v3 guide — The living Northlands

Single-player browser settlement RTS at `/playground/hallowseve26`. This release builds on the toybox UI and uses the same Three.js/React rendering stack, without new runtime dependencies.

## Campaign and learning

The twelve chapters span October 31, November 1/5/12/19/26 and December 1/6/12/18/23/24. The opening Halloween defence waits through Pip and Captain Holly's introduction. Six pumpkin scouts attack an existing Keep, watchtower and three guards. The following dawn introduces crews. Later chapters advance on defeating the night's raiders; skipped calendar dates provide no free income. Victory requires the final siege and all three camps liberated, with daytime exploration available after the siege.

Preparation lasts 240 simulation seconds in chapters 2–4, 300 in 5–8, and 360 in 9–12. Sunset automatically triggers a wave and restores 1× speed. Pause, 0.5×, 1×, 2× and 4× are accessible in the HUD. Menus, ability previews, hidden tabs and portrait orientation pause simulation. Orders can be issued during manual preparation pause. Fixed 20 Hz simulation retains accumulated time with bounded per-frame work. The intended 60–90-minute campaign remains a design target, not a measured first-player completion time.

Pip explains deliveries, construction, roads and supply bottlenecks. Captain Holly explains combat, wounds, flying witches and liberation. Ordinary lessons are dismissible, throttled and stored in the save, with replay available in the field guide. The opening tutorial alone waits for acknowledgements. Scouts show recommended healthy force compositions and specific gaps; the readiness label is not a win probability.

## Crews and supply chain

There is no automatic job assignment in a new campaign. Assign 1–3 elves to a lumber camp/forest pair or quarry/stone pair, one operator to each sawmill/workshop, and up to three builders to a construction or repair site. Camp-to-deposit range is 13 tiles. Crew slots use actual idle elves; workers cannot be double-booked. Recalled carriers deliver before becoming available. Workers release exhausted/destroyed assignments, shelter at night and resume valid jobs at dawn. Blocked routes are reported rather than crediting imaginary deliveries.

Gathering adds to carried cargo, not shared stock. Deliveries to the Keep or reachable storehouses add spendable supplies. Operators physically collect ingredients and deliver output. A sawmill converts 4 logs into 3 planks; a workshop converts 3 planks and 1 stone into 4 toys, each taking 5 seconds of active work at level one. Recruitment costs, capacity reservation and queues remain deterministic. Cottages provide six spaces and welcome two elves.

Roads are optional and speed friendly path-following workers/troops by 50%. They are not a power or connection network. Gates allow friendly passage and block ground attackers. Witches use direct flying navigation over water and buildings; rangers and watchtowers provide anti-air, while infantry, frost beacons and mortars target ground enemies. Santa's magic can also affect witches.

Building purpose and work times live in `campaign.ts`. Base times with one builder: wall 10s; gate 15s; home/lumber/quarry 45s; store/sawmill 60s; workshop 75s; watchtower/frost beacon 40s; mortar 50s. Roads are instant. Builder contributions are 1.0/0.6/0.4. Estimates report active work separately from travel, waiting or shelter. Construction has foundation/frame/walls/roof/finishing stages, scaffolds, supplies and completion particles.

## Controls and presentation

The HUD keeps resources, population/idle workers, date, sunset, Keep health and speed. Map and large objectives are collapsed. Build, Kingdom, Army and Santa open contextual controls. Select resources to dispatch workers; select a workplace for purpose, recipes, crew status, cargo and actions. A blank ground tap first clears selection; troop movement requires its explicit command. Cast preview shows an ability's effect/range/cooldown; only the separate Cast action uses it. Escape closes the current surface, then cancels actions; Space toggles preparation pause; R rotates placement. All modal headers have fixed close buttons.

Characters use shared articulated toy definitions with render-frame instanced transforms: headings, walking, work tools, carrying, attacking/casting, hit flashes and brief defeat falls. Zombies extend their arms; witches hover/bank on broomsticks; cannons recoil. Menu portraits are regenerated from those definitions. Visible damaged troops have health bars. Reduced effects omit incidental particles and reduce motion/shadow cost. No skeletal model downloads or external asset executables are used.

Music, effects and world ambience have separate saved levels. River noise follows the nearest river section relative to camera focus and zoom; positional work/combat cues pan across the screen and fade to silence at range. World cues are activity-driven, throttled and limited to six voices, reserving two additional slots for combat/UI. Menus mute ambience and duck music. Hidden tabs suspend the context. Assets are local, gesture-gated and optional if loading fails.

## Saves and verification

New saves use `hallowseve26-save-v3`. The loader can migrate validated v2 payloads, preserving the old localStorage entry, resources, buildings, troops and progress. Existing workplace jobs become assignments; migration begins paused, with a fresh preparation timer where applicable. The title offers continuing that kingdom or starting the Halloween story. Invalid saves do not overwrite their source. Preferences retain the existing sound keys. Transient audio and animation state are never serialized.

`npm run test:hallowseve26` covers core campaign/navigation/combat regressions, explicit crew lifecycle and conservation, construction rates, timer progression, tutorial persistence, migration, flying/anti-air, audio lifecycle and deterministic step grouping. Readiness calibration runs twelve wave mixes with three seeds each and the recommended positioned force, without Santa intervention or liberated camps. Those fixtures provision forces directly: they do not certify organic economy difficulty or first-player completion time. A resource-limited automated strategy survived seven chapters but lost in chapter eight after exhausting its original forest and failing to expand plank production. This is useful bottleneck coverage, not proof of a balanced full campaign. Browser interaction checks supplement these fixtures.

Run `npx tsc --noEmit --incremental false` and a production build. Desktop viewport checks are not physical iOS/Android tests. Release-quality mobile performance (30 fps target) and the 60–90-minute first campaign require real-device and external playtesting; do not describe this iteration as a certified AAA release.
