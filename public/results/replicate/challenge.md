# How divider height affects collision risk

The fixed 22.75 cm lift cleared a 19.5 cm divider from all 12 starting positions. Raising the divider to 20.5 cm led to contact on every trial, even though the cube still reached the target each time. This is why we measure both contact and placement error.

## Run the challenge

Use the [replay kit environment](README.md) with Python 3.12 and the same [dependencies](requirements.txt). The kit contains [the challenge](challenge.py.txt) and [the runner](replay.py.txt). For individual downloads, name them `challenge.py` and `replay.py` and keep them together. Run the following in that folder with the environment active.

```sh
python challenge.py --output my-challenge.json
```

The script runs 216 new MuJoCo simulations locally. Choose a new output filename to preserve earlier runs, then compare your results with the [published trial record](challenge.json).

## Design

We tested each strategy on the same 12 starting positions and targets (seeds 8601–8612) at six divider heights, for 72 trials per strategy. We reserved these seeds for evaluation and excluded them from model fitting and strategy selection.

- **Frozen** reuses the 22.75 cm lift from the [single-height comparison](report.json).
- **Adaptive** adds 3.25 cm to the known divider height. At 19.5 cm this gives the same command as the frozen lift.
- **Control** always lifts to 27 cm, above the tallest divider in the test.

The gripper follows the same scripted trajectory controller in every run. The adaptive rule assumes an exact height measurement. This challenge does not test perception or a physical robot.

## Outcomes

We record a miss when the cube finishes at least 5 cm from the center of the target. The simulator checks for divider contact 25 times per second and can miss brief collisions between samples. A trial can include both a miss and a collision. A clean placement requires reaching the target without recorded contact.

| Policy | Clean | Misses | Runs with contact |
| --- | ---: | ---: | ---: |
| Frozen | 36/72 | 24 (33.3%) | 36 (50%) |
| Adaptive | 72/72 | 0 | 0 |
| Control | 72/72 | 0 | 0 |

The frozen lift completed every placement cleanly at 16.5, 18.5 and 19.5 cm. At 20.5 cm, every trial involved contact. At 22.5 and 23.5 cm, the cube hit the divider and missed the target every time.

Compare gripper travel only where both policies placed cleanly. The adaptive rule averaged 118.87 cm against the control’s 126.03 cm over all 72 pairs, saving 7.16 cm per placement. On the 36 cases all three cleared, the means were 117.54 cm for frozen, 114.88 cm for adaptive and 126.03 cm for control. These distances use the replay kit’s per-run measurements rounded to 0.01 cm.

The JSON groups outcomes under `totals` and `by_height` (millimeters). `paired_paths` gives each comparison and its shared denominator. `trials` contains every command, measured peak, travel distance, contact indicator, final error and target outcome.
