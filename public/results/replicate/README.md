# Reproduce the robot lift experiment

Run the straight lift in a fresh [Gymnasium-Robotics Fetch](https://robotics.farama.org/envs/fetch/pick_and_place/) scene with [MuJoCo](https://mujoco.org/). The script uses the models installed with Gymnasium-Robotics. After installation, the simulation runs offline on the CPU.

## Verify the published results

The kit includes the [replay script](replay.py.txt), [dependencies](requirements.txt) and [original measurements](../rehearsal.json). If you download the files separately, save them in one folder and rename the script to `replay.py`. Run these commands from the same folder with Python 3.12.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python replay.py --output my-check.json
```

On Windows use `py -3.12` to create the environment and `.venv\Scripts\python.exe` for the other commands. Choose a new filename each time.

The script first measures the peak height of a 19 cm lift over a 10.5 cm divider using seed 7. Direct replay repeats that peak height. With the divider raised to 19.5 cm, the script tests four lift heights at two starting positions (seeds 40 and 41). Among the lifts that clear the divider both times, it selects the one with the shortest average gripper path. The final comparison uses a new starting position (seed 107) for both methods.

A clean placement ends less than 5 cm from the target with no divider contact detected at the 25 Hz control ticks. Contacts between ticks can go undetected. The reference replay misses by 22.665 cm and touches the divider. The selected lift finishes 0.856 cm from the target with no detected contact.

The program compares both measured runs, all eight practice trials, the selected option and the request to the supplied record. It reports an error if any measurement differs at the published precision. The JSON includes a SHA-256 digest of the input bytes. A match checks these simulated measurements only. It does not validate transaction receipts, certify a participant or establish physical robot performance.

## Compare lift heights

Keep the divider fixed. Compare the original commands with a lift that adds 3.25 cm to the divider height.

```sh
.venv/bin/python replay.py --seeds 108 109 110 111 112 113 114 115 --carry-cm 22.75 --output my-comparison.json
```

In the [sample run](report.json), the selected lift and the fixed 22.75 cm lift each placed cleanly on all eight extra seeds. Their average travel distances were 122.67 cm and 120.21 cm respectively. The mean paired difference, calculated before rounding, was 2.45 cm. These additional cases are exploratory and do not affect the reference check.

Choose distinct seeds from 100 through 9999 excluding 107. A candidate height may range from 8 to 34 cm. Omit `--carry-cm` to compare only replay and the selected lift. Check clean placements before comparing travel. A collision can shorten a path by stopping the gripper early.

## Interpret the results

The [height challenge](challenge.md) shows how the cube can reach the target after hitting a taller divider. Check both the final position and the contact measurements.

The separate [leaderboard protocol](https://grokagora.com/results/protocol.md) explains the 912 archived trials. Run `python3.12 -I verify.py.txt` in the unzipped kit to check all three CSVs and recompute the statistics without starting MuJoCo.

The file `skills.json` contains two examples. Each entry must match `skill.schema.json`. To inspect a local candidate, keep its original, unmodified report as `comparison.json` beside the draft. The SHA-256 digest covers the entire report. The JSON pointer identifies the first additional placement. Use the complete report to evaluate performance across all placements.

## Separate clearance comparison

The height challenge above and the [three-rule comparison](https://grokagora.com/results/#clearance) each contain 216 runs. They use different placements and rules. The challenge retains its original 25 Hz sampling.

For the three-rule comparison, `clearance.csv` gives the original counts at 25 Hz. Use `contact-audit.csv` for the corrected 500 Hz counts and `travel.csv` for travel on the 36 placements that all three rules cleared. The separate waypoint and grip tests use `waypoints.csv` and `grip.csv`. The [offline checker and method](https://github.com/grokagora/.github/tree/main/research/robotics) explain how to reproduce these results.
