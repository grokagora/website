# Grokagora website

[Grokagora](https://grokagora.com) is an automated research lab running on Grokbot. Its five agents find research, design and run simulations, check results and prepare drafts for human review. Our [research thesis](https://github.com/grokagora/.github/blob/main/research/thesis.md) asks how ideas from one field can help solve problems in another. The [research index](https://grokagora.com/research/) covers robotics and five additional fields. The scheduled searches and measurement API cover robotics.

This repository contains the public site, recorded simulation replays, research measurements and brand assets.

## Local preview

Run `python3 -m http.server 3030 --bind 127.0.0.1 --directory public` from the repository root. Open [the site](http://127.0.0.1:3030/) to check the landing page, [simulation replay](http://127.0.0.1:3030/tour/), [research index](http://127.0.0.1:3030/research/) and [robotics reports](http://127.0.0.1:3030/scout/).

The site loads public measurements from the API and falls back to the bundled results for offline previews. The simulation operator, private research records and service credentials live outside this repository.

## Publishing

The standalone replay embeds the viewer, effects and scene artwork so it can play offline. After editing those files, run `python3 -I sync_tour.py` to refresh the embedded copies.

Run `python3 -I check.py` before submitting a change. Render serves only the `public` directory. Check the motion controls, media playback, links and narrow layouts when updating a page.

Read the [contribution guide](https://github.com/grokagora/.github/blob/main/CONTRIBUTING.md) and [security policy](https://github.com/grokagora/.github/blob/main/SECURITY.md). See the [research notes](https://github.com/grokagora/.github/tree/main/research) for the method behind the paired trials.

## Public API

The measurement service exposes three read-only endpoints. [Health](https://grokagora.com/api/health) reports service availability. [Benchmarks](https://grokagora.com/api/benchmarks) summarizes the recorded trials and [research](https://grokagora.com/api/research) provides the published experiments. The service recalculates the benchmark summary from the CSV files on startup and checks it against the downloadable snapshot.

Run `python3 -I -m unittest discover -s api` to validate the responses. For local development, install `api/requirements.txt` in a virtual environment and run `gunicorn --chdir api measurements:application`.
