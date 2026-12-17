# Touchline

Touchline is a Next.js App Router football dashboard. It uses strict TypeScript, React, Tailwind CSS, Framer Motion, TanStack Query and Virtual, Zustand, Zod, and SVG visualizations.

## Run locally

Use Node 22.13 or later and npm. The server needs outbound HTTPS access. The app runs without a token. For additional goal sequences, put a private [Bzzoiro API token](https://sports.bzzoiro.com/docs/authentication/) in the server's `BSD_TOKEN` environment variable or in `.env.local` and restart Next.js.

```sh
npm ci
npm run dev
```

Open [the score feed](http://127.0.0.1:3000). Press Ctrl+K or Command+K to search. Arrow keys move through results, Enter opens a result and Escape dismisses search. Times use the device's time zone. Stars save selections on the current browser. The settings menu controls the time format and optional goal alerts while the app is open.

## Vietnamese match analysis and speech

The match page includes a local Vietnamese rules engine and statistical forecasts. Optional server-side `GEMINI_API_KEY` and `OPENAI_API_KEY` enable external chat providers. The confidence score describes data coverage. It has not been validated as a forecast success rate.

The commentary player prefers a Vietnamese browser voice. To enable offline synthesis on the Next.js host, install [Piper](https://github.com/OHF-Voice/piper1-gpl) and the [VAIS1000 Vietnamese voice](https://huggingface.co/rhasspy/piper-voices/blob/main/vi/vi_VN/vais1000/medium/MODEL_CARD) in the project directory. The voice uses the [VAIS 1000 corpus](https://ieee-dataport.org/documents/vais-1000-vietnamese-speech-synthesis-corpus) (CC BY 4.0).

```powershell
python -m venv .scratch/voice
.\.scratch\voice\Scripts\python.exe -m pip install piper-tts==1.9.2
.\.scratch\voice\Scripts\python.exe -m piper.download_voices --data-dir .scratch/voice vi_VN-vais1000-medium
```

On Linux use `.scratch/voice/bin/python`. The Node host must support subprocesses and have access to the environment and model files. When both voice sources are unavailable the player displays timed captions.

## Forecast evaluation

For Premier League, La Liga, Serie A, Bundesliga and Ligue 1 fixtures, the server uses completed ESPN results from the previous 730 days, strictly before the fixture's UTC date. The model needs compatible team IDs and at least 400 league results. It falls back to the original model if history is unavailable. Finished matches show a reconstructed kickoff estimate. New results update the inputs each time the history cache refreshes. The regression coefficients stay fixed.

Run `npx tsx scripts/results.ts` to cache the 2017–2026 scoreboards locally. Run `npx tsx scripts/forecast.ts` to fit the penalized Poisson regression on 2019/20–2023/24 and evaluate it on 2024/25. The model uses rolling Elo, recency-weighted goals for and against, venue, form and rest. `npx tsx scripts/forecast.ts --holdout` also evaluates the frozen configuration on 2025/26 and exports coefficients, the report and [per-game probabilities](verification/forecast-2025-26.csv). That season has now been evaluated. Reserve a later period for independent testing of future changes.

The baseline reconstructs v2 standings, five-match form and recent head-to-head results from prior league games. Both models receive the same historical results. For live replays, only goals and red cards available by halftime, minute 60 or minute 75 are included. Other live inputs such as xG and substitutions lack archived snapshots and are outside the comparison. Accuracy is the fraction of highest-probability 90-minute outcomes that occur, with ties sharing credit. Multiclass Brier sums squared errors over all three outcomes. Log loss uses natural logs. Metrics use probabilities before display rounding.

### Pre-match comparisons

Open **AI Phân tích → Trước trận** on a supported fixture. The five- and ten-match samples can cross a season boundary. The venue and season samples use the fixture season only. All samples exclude the fixture's UTC date and subsequent results. Opponent strength uses points per game in the opponent's preceding five to ten league games. Days between games and lineup changes refer only to this league. The squad panel distinguishes projected lineups, missing players and doubtful players reported by 365Scores.

ESPN supplies team statistics. PPDA divides opponent passes and crosses by defensive actions (tackles, attempted tackles, interceptions, fouls and blocked passes) in the two thirds nearest the opposition goal. It pools counts across complete logs. High recoveries come from ESPN's final-third possession wins. Trends need three observations. Missing values stay out of averages. For older matches without ESPN xG, the server matches [xGMind](https://github.com/ddzyx/xgmind-football-xg-dataset) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) by league, date, normalized teams and score, allowing 31 days for publication.

Run `npx tsx scripts/check-xg.ts` to reproduce the [historical comparison](verification/xg-comparison.csv) from 2025/26 through 14 December 2026. Each team needs five available xGMind matches among its last ten. The experimental goal rate weights the current forecast at 75%, the team's mean xG at 12.5% and its opponent's mean xGA at 12.5%. This experiment excludes the other indicators. The application retains the original forecast.

The [seven-group pre-match experiment](verification/seven.md) learns separate weights for home, draw and away outcomes. The report includes time splits, source coverage, per-game predictions and reproduction commands. The experimental weights are offline only.

## Production

Set `NEXT_PUBLIC_SITE_URL` to the public HTTPS origin before building so Open Graph image URLs resolve on the published site. Run `npm run build` followed by `npm start`. Use a Node host with support for Sharp. The production service worker provides an offline page. The match feed requires a network connection.

## Verification

```sh
npm run typecheck
npm test
npm run build
npm start
```

Run the browser checks in a second terminal while the app is running. The browser suite uses Edge by default. Set `TEST_URL` to target another local port. The Lighthouse script uses Playwright's Chromium headless shell by default. Set `BROWSER_CHANNEL` to select another installed browser channel.

```sh
npx playwright install chromium --only-shell
npm run test:browser
npm run audit:mobile
```

These tests require access to real providers. The fallback test simulates transport errors and verifies an actual ESPN response. The browser outage test blocks score requests before allowing the retry through. The live polling check should be run during live play. The completed-match regression uses [Fulham vs Brentford](http://127.0.0.1:3000/match/401879206). The tests also exercise current league schedules, so corrections, season changes, missing upstream data and access restrictions can affect a run.

See the [new provider verification](verification/alternatives/README.md) for screenshots, sample coverage, checksums and repeatable checks. Run `npx tsx test/verify-heatmaps.ts` against the running server to decode every published map in the two reference matches.

## Data and availability

- Goal replays use the ESPN possession log when available. For goals missing a sequence, the server checks [Bzzoiro incidents](https://sports.bzzoiro.com/docs/football/events/) against the teams, kickoff, scoring side, minute and score. The ordered steps share the goal minute. Playback timing is for viewing and only recorded endpoints produce arrows. Where only the final assist is available, 365Scores or Bzzoiro can identify the assister and scorer without drawing a pass. Try [Al Fayha vs Al Nassr](http://127.0.0.1:3000/match/401900852) at 66′, 45+1′ and 73′. Run `npx playwright test test/buildup.spec.ts` with the same local settings as the server.

- The browser uses same-origin handlers under `app/api`. Scoreboard requests cover the selected local day, including provider dates on either side of midnight. The server tries Sofascore, FotMob, then ESPN. Request coalescing, a size-limited process cache, shared-cache headers and cooldowns reduce provider traffic. Live board entries expire after 15 seconds and completed match summaries can remain cached for 12 hours.
- The competition directory and league marks come from ESPN. Country flags use flag-icons. The stadium illustration is decorative. Scores, tables, player records, shots and other statistics are obtained at runtime.
- Match coverage varies by competition. ESPN's detailed play log can supply individual shot xG, momentum by minute and coordinates of recorded on-ball actions. The heatmap identifies the source. When minute-by-minute momentum is unavailable, the chart shows each team's shots and corners over the preceding five minutes. It uses the more complete event feed from ESPN or 365Scores and flags differences from the match totals. Sofascore can supply touch maps, ratings, lineups, manager details and team-of-the-week data. FotMob and Understat can supplement shot data. FBref and ESPN can supply additional season statistics.
- 365Scores supplements match-day coaches, ratings, touch totals, player heatmap images and final-third wins. The server matches both teams, kickoff and completed score before joining players on each side. A player profile checks up to five recent fixtures. The provider publishes a rendered density map and a separate touch total. The app has no individual x/y record for every touch. A missing map can fall back to the labeled event locations.
- Match pressing includes ESPN final-third wins and PPDA calculated from complete, deduplicated event pages. On club and player profiles, expand **Pressing** to fetch league possession wins in three zones. Each zone reports its own coverage. Premier League **Team of the week** uses the latest checked, completed FPL Dream Team and displays fantasy points. Other leagues retain the Sofascore path where available.
- Direct pressure and counterpressure counts for selected historical tournaments use [StatsBomb Open Data](https://github.com/hudl/open-data). The local non-commercial research preview opts in with `STATSBOMB_RESEARCH=1` in the untracked `.env.local`. The adapter defaults to off. Review the [user agreement](https://github.com/hudl/open-data/blob/master/LICENSE.pdf) before using the analysis. Keep this option off for a commercial deployment without separate rights. The pressure browser test uses the same environment flag in the Playwright process.
- Where official rounds are absent, the app checks whether the schedule can be partitioned into rounds in which every team appears once. Other chronological groups are labeled separately. Form and home/away splits are calculated from results.
- These are unofficial integrations. Access blocks, changes in response format, and gaps in coverage can lead to empty states. Verify data and logo usage rights before a public release.
