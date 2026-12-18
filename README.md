# Grokagora website

[Grokagora](https://grokagora.com) is an automated research lab currently focused on physical AI. The [Grok Bot team plan](https://grokagora.com/#workflow) shows how a scheduled research question would reach a private report under Codex supervision. The owner decides what to release.

Our [research thesis](https://github.com/grokagora/.github/blob/main/research/thesis.md) asks whether AI can discover methods that solve scientific problems more efficiently than the ones we find intuitive. We want to verify the results independently and put the methods to use, even when the reasoning behind them is hard to explain.

The [research index](https://grokagora.com/research/) covers robotics and six additional fields, including [bioacoustics](https://grokagora.com/research/#bioacoustics). The scheduled searches and measurement API cover robotics.

Our [six-receiver test](https://grokagora.com/research/clock/#receivers) recovered one exact answer in 120 searches on new dates in the Azores. In California two searches selected a neighbor after the source disappeared. On [bird recordings in Maine](https://grokagora.com/research/clock/#forests), the rule found 124 of 198 file and shift pairs exactly, with five timing errors.

The [right whale comparison](https://grokagora.com/research/#upcalls) held 2,890 review slots fixed. Two-stage ranking gained 43 matches over the original hybrid. Only one recording day was timed. Five additional days were already familiar from earlier baseline work. The replay measures one model’s workload, and the cost of discovering the rule remains unknown.

In a [separate ranking test](https://grokagora.com/research/#short-clips), a tree model trained on Canadian audio put 264 labeled positives in the first 300 of 30,000 Cornell clips. A single rising sweep put 240 there. A detector had already selected the clips. [Check the aggregate results](https://github.com/grokagora/.github/tree/main/research/bioacoustics/upcalls#ranking-short-clips).

This repository contains the public site, recorded simulation replays, research measurements and brand assets.

The [partial eclipse follow-up](https://grokagora.com/research/apollo/locate/#forecast) compares two fitted positions and the mapped site on five eligible records. Only two new forecasts met the 120-second limit. [Recount the timing errors and instrument checks](https://github.com/grokagora/.github/blob/main/research/lunar/eclipse/independent/forecast.md) from the published tables.

## Local preview

With Python 3.12 on your path, run `sh tools/build.sh`, then `python3 -m http.server 3030 --bind 127.0.0.1 --directory output/site` from the repository root. Open [the site](http://127.0.0.1:3030/) to check the landing page, [simulation replay](http://127.0.0.1:3030/tour/), [research index](http://127.0.0.1:3030/research/) and [robotics reports](http://127.0.0.1:3030/scout/).

The site loads public measurements from the API and falls back to the bundled results for offline previews. The simulation operator, private research records and service credentials live outside this repository.

## Illustrated replays

The [cube material](public/cube.js) uses the [original engraving](public/assets/gold-cube.webp) as a tone map. The exporter samples highlights, midtones and reflected light around the pickup point in each wide painting. Each scene keeps one finish across crops and frames. The [artwork studio](https://grokagora.com/brand/effects.html#cube) lets you preview a different color or shade and export a transparent PNG. These edits stay in the current page. For a permanent adjustment, edit the finish in `public/cube.js` and regenerate the artwork.

The [viewer](public/viewer.js) places the cube behind the fingertips. Store the unoccupied scenes in `public/assets/motion/`. For stills, downloads and social cards, use the completed poses in `public/assets/stills/`. Replaying a motion over a completed pose leaves a second cube behind.

After changing a painting, sprite or grip, run `python3 tools/stills.py` with Pillow, Playwright WebKit and `cwebp` installed. The exporter writes `public/cube-light.js`, the shared textures in `public/assets/cubes/` and the finished stills. Inspect all eight poses alongside the moving replays. Refresh the tour with `python3 -I sync_tour.py`, the study with `python3 -I tools/sync_study.py`, and the compact scenes and link previews with `python3 -I tools/responsive.py` and `python3 -I tools/seo.py`. Rebuild affected films and result cards from `tools/film/`. The site check compares the illustrations with the source hashes saved during export.

## Grok Bot workflow

The [calibration walkthrough](public/index.html#workflow) uses the recorded [TwinWM comparison](public/scout/briefs.json). People chose the source. Keep the **Planned workflow** label until an accepted Grok Bot run has its own dated, owner-approved evidence. Keep replays separate from new trials and discoveries. The still and its stage controls work without JavaScript or a live feed.

Before release, run `python3 -I tools/check_workflow.py path/to/research/workflow.json` against the [community record](https://github.com/grokagora/.github/blob/main/research/workflow.json) used for both GitHub diagrams. A maintainer checks the evidence revision, role names, wording and rights to the artwork. If the record is unavailable, keep the historical example and omit any claim of a Grok Bot run.

The [panorama](public/assets/calibration.webp) and [mobile crop](public/assets/compact/calibration.webp) adapt *Correspondence* from [Scenes of Arcadia](https://grokagora.com/brand/#illustrations). The [engraved cube](public/assets/cubes/diagram.webp) sits above the divider in both crops. Check every stage at 320, 390, 768 and 1440 pixels. Verify that the highlighted object, caption and evidence link agree with keyboard navigation and reduced motion. The section and its links can be reverted independently of the lab.

## Research participation

[Participate](https://grokagora.com/participate/) shows the advisory vote and current replication bounty terms. The hosted lab handles wallet signatures, evidence, quotes and transfer verification separately from the measurement API. The page never requests a transfer or a token approval. The [token utility guide](https://grokagora.com/docs/#token-utility) explains how to earn a replication bounty, vote on research priorities and commission a new study. Holding the token alone earns no payout.

### Replication reserve

The first buyback on 18 December 2026 put **2.89M $GRORA** into a reserve for future replication bounties. Grokagora spent 0.011915152527660604 ETH from its first 0.023830305055321209 ETH creator fee claim to buy 2,890,348.726644058364890551 tokens.

The first automated purchase on the same day spent 0.014416742783217678 ETH and added 3,325,553.71821924904179124 tokens. The reserve reached 6,215,902.444863307406681791 tokens after these two purchases. The lab allocated 6M tokens to six simultaneous bounties with a shared seven-day window and one 1M award per result. This left 215,902.444863307406681791 tokens available. The available reserve excludes funds set aside for awards.

Daily checks allocate half of newly collected creator fees to buybacks and half to research. The separate 1% trading fee is excluded. Small balances and price or gas limits can delay purchases. Buybacks do not pay holders or open a bounty. [Check current bounty terms](https://grokagora.com/participate/#replicate) before starting work.

The [weekly burn policy](https://grokagora.com/docs/#weekly-burns) applies only after a full seven-day period in a funded bounty’s published window. Paying an award early leaves the scheduled weekly check in place. The lab waits for all funded entries to be reviewed and all payments to be verified. Each payout reduces the burn by the amount paid. The lab returns unused awards from closed calls to the reserve and burns all uncommitted buybacks to date, including those from earlier weeks. Funds committed to other awards remain protected.

For the first six calls, one 1M payout would leave 5M to burn alongside any other uncommitted buybacks. Even if all six awards are paid, the lab still burns the rest of the uncommitted balance. Transfers to the dead address leave the contract’s reported total supply unchanged.

The [reserve guide](https://grokagora.com/docs/#token-reserve) and participation page read the available balance, cumulative purchases, reserve burns, ETH spent and source block from the [public reserve endpoint](https://grokagora-research.onrender.com/api/participate/reserve). The homepage shows the sum of finalized buybacks, rounded for display, separately from the value of open bounties. All three pages check for updates every five minutes while visible and on return. If the endpoint fails, they show the last verified figures with their timestamp and retry after a minute. The dated funding record serves as the initial fallback.

## Results and replication

[One lift, two outcomes](public/research/friction/index.html) replays identical robot targets with two MuJoCo friction models. [Download the study](public/research/friction/friction-study.zip) and run `python -B -m discovery.cone.check` from the extracted folder to verify the counts. The site check pins the archive digest and compares the published targets of the download links and the interactive counts with the archive.

The [216-run clearance comparison](https://grokagora.com/results/#clearance) found 72 clean placements for the fixed 3.25 cm margin and 63 each for a local rule and a decision tree. The [12 height groups](public/results/clearance.csv) match the [published measurements](https://github.com/grokagora/.github/tree/main/research/robotics). These runs are separate from the 912 leaderboard trials.

In [The missing hour](https://grokagora.com/research/clock/), the search recovered 33 of 81 Antarctic recordings and shifts. A [three-ocean follow-up](https://grokagora.com/research/clock/#missing) required both halves of a pattern to agree. Of 261 searches with the correct source present, 83 succeeded and 178 declined. Removing each source left one false match. [Check the stations and replay the search](https://github.com/grokagora/.github/tree/main/research/bioacoustics/clock/transfer).

The [Pacific station audit](https://grokagora.com/research/one-bit/#pacific) found 2,358 duplicate annotations. The [playback test](https://grokagora.com/research/one-bit/#playback) measured the direction of marked clips separately from the [search for pulses at new sites](https://grokagora.com/research/one-bit/#transfer). The research index also links the [five Apollo sites](https://grokagora.com/research/apollo/), [two tiling proofs](https://grokagora.com/research/squares/) and [eclipse timings](https://grokagora.com/research/#astronomy).

Rebuild the [dated research brief](public/downloads/report.pdf) with `python3 tools/report.py` using ReportLab, Pillow and `fonttools[woff]`. Check the release date, figures and destinations before updating the PDF links.

The [First Signal chart](https://grokagora.com/research/#bioacoustics) uses the [published Antarctic counts](https://github.com/grokagora/.github/blob/main/research/bioacoustics/annotation-extent.csv). To refresh the chart, run `python3 -I tools/sync_coverage.py path/to/annotation-extent.csv` with that file. Check the static table, caption and findings against the study before publishing.

The [California comparison](https://grokagora.com/research/#california) uses the [review window counts](https://github.com/grokagora/.github/blob/main/research/bioacoustics/DATA.md#review-windows). Run `python3 -I tools/sync_transfer.py path/to/research/bioacoustics` with the public archive directory to refresh the chart. The chart shows changes relative to each classifier’s clip-only baseline. The table gives absolute counts for both models under the selected review rule.

The [one-bit study](https://grokagora.com/research/one-bit/) downloads its index only on request and scores the month in a web worker. Check the figure and packed input using `python3 -I tools/check_one_bit.py path/to/research/bioacoustics/one-bit` with the [public evidence](https://github.com/grokagora/.github/tree/main/research/bioacoustics/one-bit). Rebuild the preview using `python3 -I tools/one_bit_chart.py` with Pillow and WOFF2 support.

The [time reversal study](https://grokagora.com/research/backwards/) compares marks reached by the original and reversed audio. Check all 15 site and budget combinations with `python3 -I tools/sync_backwards.py path/to/research/bioacoustics/backwards` using [the published tables](https://github.com/grokagora/.github/tree/main/research/bioacoustics/backwards). Rebuild the social chart with `python3 -I tools/backwards_chart.py` using Pillow with WOFF2 support. The audible pulse is synthetic.

The [Casey Station tables](https://grokagora.com/research/#casey) show the 10% review counts for each observer. Check the whole-recording and ten-minute rows against [the aggregate results](https://github.com/grokagora/.github/blob/main/research/bioacoustics/casey.csv), using pooled categories and any positive overlap. The date omissions are in [the sensitivity table](https://github.com/grokagora/.github/blob/main/research/bioacoustics/casey-sensitivity.csv).

The [recording dates comparison](https://grokagora.com/research/#casey-dates) shows eight matched comparisons at 10% review. Refresh it with `python3 -I tools/sync_breadth.py path/to/research/bioacoustics` using [the public archive](https://github.com/grokagora/.github/tree/main/research/bioacoustics). Check the static tables against observer B, logistic regression with the local reference. The random averages use each review rule’s own quota.

The [results page](http://127.0.0.1:3030/results/) compares three separate suites of recorded trials. The [replication page](http://127.0.0.1:3030/results/replicate/) covers a different experiment on seed 107 and a six-height challenge. Its file checks run in the browser. The browser stores completed checklist items locally, with no identity, payments or public rankings for participants.

Run the following checks after changing measurements, drafts or example skills.

```sh
python3 -I tools/benchmark.py
python3 -I tools/posts.py --check
output/build-env/bin/python -I -m unittest discover -s tools
python3 -I check.py
```

To rebuild, run `python3 -I tools/benchmark.py --write`, `python3 -I tools/skills.py`, `python3 -I tools/posts.py` and `python3 -I tools/kit.py` in order. Review any changes to ranking, assumptions, drafts and illustrative text before release. The kit contains a fixed list of public inputs, scripts and instructions. Unzip it and follow its README with Python 3.12 for a CPU rerun.

Use `python3 -I tools/posts.py --export output/posts` to prepare four local drafts with their media, alt text and canonical links. Pick a fresh output directory for each export. This command never publishes. Keep drafts local until the links are live and the results have been reviewed.

The three full-size cards are in `public/results/cards`. The lift and detour cards use the homepage viewer and recordings. Serve `tools/film/cards.html` at the local preview root. Open `/cards.html` for the lift or load `/cards.html#bypass` directly for the detour. Capture the page at 768 × 432 CSS pixels with a 10/3 device scale factor once `html[data-ready]` and the fonts have loaded. After changing a card, regenerate its preview with `magick name.jpg -strip -resize 768x432 -quality 78 name-preview.webp` and update its alt text. To render the landing demo and leaderboard replay from recorded poses, install FFmpeg and run `uv run tools/film/demo.py` and `uv run tools/film/rehearsal.py`, respectively. The films share the paired trials embedded in the simulator. The opening lift and final detour use the additional tracks in `tools/film/poses.json`.

After rendering the demo, run `python3 -I tools/film/score_demo.py "path/to/14 Bronze Dusk - Afterglow.wav"` with the original stereo master to restore the score. Then update the MP4, WebM and caption URLs in `public/index.html` with the first eight characters of each file’s SHA-256 digest.

## Search and link previews

Give each new HTML page a unique title, a descriptive meta description and a visible heading. Link to it from the most relevant existing page. Use a directory with `index.html` for a new section. Add the common footer with `python3 -I tools/sync_footer.py`.

Every build discovers pages under `public/` and generates a canonical URL, Open Graph and X tags, a 1200 × 630 JPEG with alt text, linked structured data and a sitemap entry. A new route picks an illustration automatically. For a particular figure or illustration, specify it in `tools/social_card.py`. A page with an explicit noindex directive is omitted from the sitemap. Hash links and query parameters share the containing page’s preview.

For a local refresh of the checked-in cards and metadata, run `output/build-env/bin/python -I tools/seo.py` after the first build. Use `output/build-env/bin/python -I tools/responsive.py` to refresh compact images when changing the original artwork. The production build runs both generators independently of the checked-in copies. The [technical audit](docs/production-audit-seo.md) covers the test results and remaining measurement gaps.

## Publishing

Edit `tools/footer.html` and `public/footer.css` for the shared footer. Run `python3 -I tools/sync_footer.py` after edits or adding an HTML page. The two standalone files embed the logo and styles, with absolute links back to the site. The publication check rejects missing or out-of-date footers.

The standalone replay embeds the viewer, effects and scene artwork so it can play offline. After editing those files, run `python3 -I sync_tour.py` to refresh the embedded copies.

Run `python3 -I tools/sync_study.py` after changing the shared type, artwork or controls used by the offline study.

Run `python3 -I check.py` before submitting a change. Render builds the main branch with `sh tools/build.sh` and serves only `output/site`. The build verifies the original materials first, then creates the site in a separate directory. It links the replay and study to shared graphics and individually requested video files. Each page also offers its original standalone HTML as a ZIP download. Check the motion controls, media playback, links and narrow layouts when updating a page.

Read the [contribution guide](https://github.com/grokagora/.github/blob/main/CONTRIBUTING.md) and [security policy](https://github.com/grokagora/.github/blob/main/SECURITY.md). See the [research notes](https://github.com/grokagora/.github/tree/main/research) for the method behind the paired trials.

## Public API

The measurement service exposes three read-only endpoints. [Health](https://grokagora.com/api/health) reports service availability. [Benchmarks](https://grokagora.com/api/benchmarks) summarizes the recorded trials and [research](https://grokagora.com/api/research) provides the published experiments. The service recalculates the benchmark summary from the CSV files on startup and checks it against the downloadable snapshot.

Run `python3 -I -m unittest discover -s api` to validate the responses. For local development, install `api/requirements.txt` in a virtual environment and run `gunicorn --chdir api measurements:application`.
