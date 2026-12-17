# Touchline verification

The [follow-up verification](alternatives/README.md) covers the additional sources, including ratings, coaches, provider heatmaps, pressing statistics and the weekly XI. The results below document the original run.

Run on 16 December 2026 in the Asia/Ho_Chi_Minh time zone against the local production build. The strict TypeScript check and production build succeeded. All six [integration tests](final-data.txt) and seven [browser tests](final-browser.txt) passed.

| Check | Result | Observed evidence |
| --- | --- | --- |
| 1. Live scores | PASS | [Dashboard](home.png) displayed six live matches. Two responses 20.56 seconds apart showed Vianense–Mafra moving from 109′ to 110′ and two fixtures advancing from 21′ to 22′. A separate [goal flash check](goal.png) replayed an earlier actual ESPN scoreboard followed by a fresh response. Three changed scores triggered the animation. |
| 2. Match tabs | PASS | [Fulham–Brentford](http://127.0.0.1:3000/match/401879206) loaded eight tabs. The [timeline and momentum](match.png) had 16 incidents and 99 readings. [Lineups](pitch.png) showed 22 starters. The player table sorted by goals. The [shot map](shots.png) had 36 shots with xG, 23 home and 13 away. The xG sums rounded to 2.16 and 1.85. The [heatmap](heatmap.png) used recorded on-ball actions. H2H displayed five meetings and both clubs were highlighted in the standings. |
| 3. League data | PASS | [Premier League](http://127.0.0.1:3000/league/eng.1), [La Liga](http://127.0.0.1:3000/league/esp.1) and [Bundesliga](http://127.0.0.1:3000/league/ger.1) returned 380, 380 and 306 fixtures. All 58 clubs’ matches played, wins, draws, losses and goals for and against reconciled to the published standings. Both leaderboards loaded in each league. The leading scorers at verification were Haaland, Raphinha and Schick. |
| 4. Profiles and search | PASS | [Arsenal](http://127.0.0.1:3000/team/359) had 33 squad entries, 28 results, 26 future games and a stadium. [Bukayo Saka](http://127.0.0.1:3000/player/280555) had season statistics and recent games. Team, player and league searches resolved to the expected IDs. |
| 5. Favorites and keyboard | PASS | Ctrl+K, typing, down, up and Enter opened Saka’s profile. A star survived reload and appeared on Favorites. |
| 6. Provider fallback | PASS | The [integration test](../test/data.test.ts) forced a Sofascore request error and a FotMob 429. The server returned a real ESPN scoreboard including match 401879206. The browser ran against ESPN after the real upstream restrictions. |
| 7. Responsive UI and motion | PASS | [390 px](width-390.png) and [768 px](width-768.png) layouts had no document overflow. The suite used date, league and match controls, checked reduced motion and recorded 144 animation-frame callbacks per second during a comparison-bar transition in headless Edge. This sample reflects the local browser and hardware. |
| 8. Missing data | PASS | With all browser requests for scores blocked, the page displayed a coverage error and no fixture rows. Re-enabling requests and choosing Try again restored real matches. No fabricated match, shot or player records ship with the app. |

## Coverage limits

Sofascore, FotMob and FBref returned access denials. Understat returned a maintenance page. ESPN covered all the fixture and profile examples above. This run could not confirm the blocked providers’ success paths, published ratings, match coaches, complete touch tracking, pressing figures or team-of-the-week data. On-ball event maps identify the type of recorded locations. Browser notification delivery was not tested with OS permission enabled.

## Lighthouse

The [Chromium mobile audit](lighthouse.json) on the production home page measured performance 98, accessibility 100 and SEO 100. Largest contentful paint was 0.8 seconds, total blocking time was 140 ms and cumulative layout shift was 0.074. The earlier [Edge audit](edge-lighthouse.json) measured performance 78, accessibility 100 and SEO 100. The 90+ target was met in Chromium and missed in Edge.
