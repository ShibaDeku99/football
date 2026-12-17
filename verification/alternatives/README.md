# Verification of free football feeds

Verified on 16 December 2026 in Ho Chi Minh City against the [local production server](http://127.0.0.1:3000). These are observations from published feeds. The reference fixtures are regression checks only. The app fetches its data at runtime.

| Feature | Result | Evidence |
| --- | --- | --- |
| Player ratings | PASS | [Manchester City–Bradford City](http://127.0.0.1:3000/match/401932185) displayed 27 ratings and [Fulham–Brentford](http://127.0.0.1:3000/match/401879206) displayed 31. Sorting by rating placed Rayan Cherki first at 10.0. His [profile](http://127.0.0.1:3000/player/298008) showed five ratings, 7.6, 6.5, 6.5, 6.7 and 10.0 in chronological order. See the [profile screenshot](player.png). |
| Coaches | PASS | The [lineups](lineups.png) showed Enzo Maresca and Michael Duff. The second fixture returned Alvaro Arbeloa and Keith Andrews. These entries came from the match’s coach records in [365Scores game 4886862](https://webws.365scores.com/web/game/?appTypeId=5&langId=1&timezoneName=UTC&gameId=4886862) and [game 4741957](https://webws.365scores.com/web/game/?appTypeId=5&langId=1&timezoneName=UTC&gameId=4741957). |
| Full match heatmaps | PASS for the published maps | All 31 [City–Bradford images](401932185.tsv) and 32 [Fulham–Brentford images](401879206.tsv) decoded through the same-origin proxy. Each inventory lists the player ID, published rating if available, touch count, HTTP response, dimensions and SHA-256. Edge switched from [Cherki, 125 touches](cherki-map.png), to Jon McCracken, 35 touches, then showed an empty state for unused substitute Marc Guéhi. The profile selector switched matches. |
| Pressing | PASS within coverage | [Fulham–Brentford](pressing.png) returned PPDA of 13.56 and 9.34, plus 4 and 9 final-third possession wins. [Manchester City’s league season](team.png) had 52 final-third wins over 15 matches. Cherki had six in the 11 of 12 appearances with that statistic. The [2022 World Cup final](http://127.0.0.1:3000/match/633850) had [167 and 194 pressure events](pressures.png) for Argentina and France, including 46 and 35 counterpressures. Sorting the player table put Enzo Fernández first with 30 pressures including nine counterpressures. |
| Team of the week | PASS for the Premier League | The [mobile weekly XI](week.png) rendered the [FPL Gameweek 15 Dream Team](https://fantasy.premierleague.com/api/dream-team/15/) in a 3-4-3. All 11 point totals matched the published selection, led by Nicolas Jackson with 20. The [Premier League page](http://127.0.0.1:3000/league/eng.1) selects the latest finished and checked gameweek using [FPL’s player and gameweek feed](https://fantasy.premierleague.com/api/bootstrap-static/). |

## Reading the data

365Scores publishes a full match density image and a separate touch total per player. The feed does not expose a raw coordinate for each touch, so the count of individual touches represented in the image cannot be independently audited. If the image cannot be obtained, the app can still show a clearly labeled chart of ESPN event locations. Unpublished ratings stay blank, including the provider’s negative sentinel for Floyd Samba.

The PPDA calculation uses the zone and actions described in [Opta’s definitions](https://theanalyst.com/articles/opta-football-stats-definitions). The app counts opposition pass and cross events starting within the opponent’s first two thirds. It divides by the defending team’s tackles, attempted tackles, interceptions, fouls and blocked passes in the same area. The coordinate axis is relative to the acting team. The app checks event counts, duplicate IDs and required coordinates before calculating ratios. The [first page](https://sports.core.api.espn.com/v2/sports/soccer/leagues/eng.1/events/401879206/competitions/401879206/plays?limit=1000) and [second page](https://sports.core.api.espn.com/v2/sports/soccer/leagues/eng.1/events/401879206/competitions/401879206/plays?limit=1000&page=2) contained 1,492 events. Fulham allowed 339 passes across 25 actions and Brentford allowed 355 across 38. PPDA estimates pressing intensity. Possession wins measure recoveries.

Direct pressure totals come from counting recorded Pressure events in [StatsBomb Open Data](https://github.com/hudl/open-data), with the counterpress flag counted as a subset. Availability is limited to selected historical tournaments. The [StatsBomb agreement](https://github.com/hudl/open-data/blob/master/LICENSE.pdf) restricts commercial use. The integration is opt-in and enabled locally for non-commercial research. No raw StatsBomb event files ship with the app.

Team of the week uses FPL points for the Premier League. Other leagues still depend on the original provider. An unavailable selection stays hidden. Free access can change and does not establish redistribution rights.

## Reproduce

The [build output](build.txt), [data test log](data.txt) and [Edge test log](browser.txt) document the build and checks. The integration suite forces primary-source failures while keeping the fallback traffic real. It separately verifies that a missing 365Scores feed leaves only labeled ESPN locations and no invented ratings.

With the server running on port 3000, run these commands in PowerShell. Enable the research flag in both the server and test processes only when using the historical coverage under the open-data terms.

```powershell
npm run typecheck
npm test
$env:STATSBOMB_RESEARCH='1'
npx playwright test --reporter=list
npx tsx test/verify-heatmaps.ts
```

The browser tests write fresh screenshots to `test-results`. The image audit rewrites the two inventories in this folder. Live scores, recent player games, completed gameweeks and season totals can change.
