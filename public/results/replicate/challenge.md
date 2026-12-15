# What breaks when the divider gets taller?

At 19.5 cm, the fixed 22.75 cm lift placed the cube cleanly on every new start. At 20.5 cm it still reached the target every time, but the simulator detected contact with the divider on every run. A score based only on the final position would miss the failure.

## Run the challenge

Use the [replay kit environment](README.md) with Python 3.12 and the same [dependencies](requirements.txt). The kit contains [the challenge](challenge.py.txt) and [the runner](replay.py.txt). For individual downloads, name them `challenge.py` and `replay.py` and keep them together. Run the following in that folder with the environment active.

```sh
python challenge.py --output my-challenge.json
```

The program runs 216 local MuJoCo simulations. It reads no saved results. Choose a new output filename to keep earlier runs. Compare with [the published trial record](challenge.json).

## Design

We held the placement constant across divider heights. Each policy faced the same 12 fresh starts and goals (seeds 8601–8612) at each of six heights. These are 72 paired cases per policy. The starts repeat across heights. No policy used these seeds for fitting or selection.

- **Frozen** reuses the 22.75 cm lift from the [single-height comparison](report.json).
- **Adaptive** adds 3.25 cm to the known divider height. At 19.5 cm this gives the same command as the frozen lift.
- **Control** always lifts to 27 cm, above the tallest divider in the test.

The gripper follows the same scripted trajectory controller in every run. The adaptive rule assumes an exact height measurement. This challenge does not test perception or a physical robot.

## Outcomes

A miss means the cube ended at least 5 cm from the target center. A contact means the simulator detected at least one touch involving the divider at a 25 Hz sampling tick. Brief contacts between ticks may go undetected. A run can both miss and touch. A clean run does neither.

| Policy | Clean | Misses | Runs with contact |
| --- | ---: | ---: | ---: |
| Frozen | 36/72 | 24 (33.3%) | 36 (50%) |
| Adaptive | 72/72 | 0 | 0 |
| Control | 72/72 | 0 | 0 |

The frozen lift was clean on every placement at 16.5, 18.5 and 19.5 cm. At 20.5 cm all placements involved contact. At 22.5 and 23.5 cm all placements involved contact and missed.

Compare gripper travel only where both policies placed cleanly. The adaptive rule averaged 118.87 cm against the control’s 126.03 cm over all 72 pairs, saving 7.16 cm per placement. On the 36 cases all three cleared, the means were 117.54 cm for frozen, 114.88 cm for adaptive and 126.03 cm for control. These distances use the replay kit’s per-run measurements rounded to 0.01 cm.

The JSON groups outcomes under `totals` and `by_height` (millimeters). `paired_paths` gives each comparison and its shared denominator. `trials` contains every command, measured peak, travel distance, contact indicator, final error and target outcome.
