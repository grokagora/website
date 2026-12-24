# Grokagora robotics benchmark · protocol 1

The leaderboard ranks robot motion strategies by the number of clean placements, then by average gripper travel on successful, contact-free trials. We report three sets of recorded MuJoCo experiments separately. Within each set, every strategy faces the same placements.

The [clearance follow-up](https://grokagora.com/results/#clearance) compares three rules on 72 new placements. Its 216 runs are separate from these rankings. The kit includes their grouped counts and common path totals in `clearance.csv`. See the [height groups and verification](https://github.com/grokagora/.github/tree/main/research/robotics).

## Verify the results offline

Save [verify.py.txt](https://grokagora.com/results/verify.py.txt), [leaderboard.json](https://grokagora.com/results/leaderboard.json), [holdout.csv](https://grokagora.com/results/holdout.csv), [stress.csv](https://grokagora.com/results/stress.csv) and [bypass_trials.csv](https://grokagora.com/results/bypass_trials.csv) in one directory. Keep the filenames. Read the script before running it. It uses Python 3.9 or later and the standard library.

```sh
python3 -I verify.py.txt
python3 -I verify.py.txt --json > recomputed.json
```

The first command checks the three CSV files and the verifier against the SHA-256 digests in the published JSON. It recalculates each table, interval and statistical test and reports an error if any result differs. The second command produces the results directly from the CSVs. Hashes detect changes relative to the downloaded manifest. For authenticity, compare with a trusted copy of the website release. Keep the original line endings.

This checks the analysis of archived trials. To run new physics trials for the separate seed 107 demonstration, use the [simulation replay instructions](https://grokagora.com/results/replicate/README.md).

## Cases and scoring

| Suite | Methods | Matched placements | Distinct seeds | Trial rows |
| --- | ---: | ---: | ---: | ---: |
| Holdout | 6 | 48 | 48 | 288 |
| Stress | 4 | 96 | 96 | 384 |
| Detours | 5 | 48 | 8 | 240 |

For lift trials, we match the seed, divider height and layout across strategies. The holdout suite covers four heights and the stress suite covers twelve. Both include straight and diagonal layouts. For detours, we match the seed, height, width and signed offset, using the same eight seeds for six divider geometries. Each subgroup label gives height × width followed by offset, all in centimeters. Rankings apply only within the same suite and subgroup.

- **Placed** means the final cube center was less than 5 cm from the target in 3D. The simulator evaluates this threshold before rounding the exported error. The verifier uses the recorded success flag at exactly 5.000 cm.
- **Clean** requires placement and no sampled divider contact. A miss and a contact can occur on the same trial. Failures count their union once. Brief contacts can escape sampling.
- **Path** measures total gripper travel in centimeters. The ranking averages only a method’s clean trials. A method with no clean placements has no clean mean. The JSON also includes the all-trial mean.
- **Rank** sorts by clean count descending, then by clean mean ascending before display rounding. Exact ties share a rank and skip the next position, as in 1, 1, 3. Alphabetical method IDs order tied rows for display. Methods with no clean runs tie.

## Paired checks

The candidate is the learned lift on both lift suites and the search policy on detours. Each is compared against every other method in its suite. Gains and losses count placements clean only for the candidate or only for the reference. The clean difference in percentage points is 100 × (gains − losses) / matched placements. The path difference averages candidate minus reference only where both finished cleanly. Positive path differences mean longer travel for the candidate.

Each layout has its own paired summary in `splits[].comparisons`. Shorter, tied and longer count individual placements where both strategies finished cleanly. The direction compares the candidate with the reference using the recorded path lengths. A seed can contribute several placements to those counts in the full detour benchmark. The sign tests below use one vote per seed and apply only to the full benchmark.

The holdout comparison with the first model (`uncorrected`) checks what changed with the corrected model. The recorded differences do not isolate the causal effect of a particular training change. The corrected model gained 11 clean placements and lost none, but traveled 0.689 cm farther on average across the 37 common clean cases. Against replay it gained 24 placements and traveled 10.325 cm less on the 24 common clean cases. Subtracting separate table means would mix different sets of placements.

## Uncertainty and interpretation

The observations are exact for the recorded cases. Inference is conditional on the tested geometry mix and assumes independent placement seeds. Each seed contributes one bounded score, the fraction of its cases that finished cleanly. Equal block sizes make the average seed score equal to the placement rate. The verifier rejects unbalanced blocks.

The pointwise 95% clean-rate interval in `clean_ci95` inverts two one-sided Chernoff bounds for independent scores in [0, 1]. For observed fraction p and S distinct seeds, retain means q where S × [p ln(p/q) + (1−p) ln((1−p)/(1−q))] ≤ ln(40). Zero terms use their continuous limits. Each tail receives 0.025. Endpoints round outward to six decimals. Perfect performance on eight seeds therefore has a lower bound of 63.06%, even with 48 recorded detour placements.

For each outcome, sum paired differences within a seed and count positive and negative sums. The exact two-sided sign test assumes independent, equally likely signs under the null, conditional on nonzero differences. The p-value describes how consistently the differences point in the same direction. Read the mean difference separately for magnitude. A seed with no common clean cases has no path vote. Zero differences are ties. With no informative seeds the p-value is null.

The JSON reports raw and Holm-adjusted p-values across all 24 comparisons of outcome and reference. Untestable entries count toward the family size and stay null. These retrospective comparisons are exploratory. Search averaged 0.048 cm farther than the nearest-edge rule on detours. All eight seed differences were positive, giving raw p = 0.0078125 and adjusted p = 0.1171875. That result cannot establish equivalence.

## Challenge a result

[Open a research issue](https://github.com/grokagora/.github/issues/new?template=research.yml). Name the suite, methods, release digest and claim you want to test.

1. For a scoring discrepancy, include the smallest conflicting case, original rows, expected value, observed value and the verifier command. A single valid contradiction falsifies a claim about a specific archived count or rank.
2. For a new experiment, record the hypothesis, baseline, simulator version, geometry, controller, training data cutoff, seed selection, stopping rule and minimum useful effect before running it. Freeze both methods before revealing fresh evaluation seeds. Give them the same inputs and practice budget, or report each budget separately.
3. For example, test whether the learned lift preserves the fitted 3.25 cm rule’s clean count and reduces mean paired clean travel by at least 0.5 cm. Fewer clean placements or a reduction below 0.5 cm fails this criterion on the proposed cases. With no common clean placements the path claim is unresolved. The existing stress suite already contradicts a blanket savings claim. Both methods cleared all 96 placements and the learned lift averaged 0.379 cm farther.
4. Publish every row, including errors and failures, with method IDs, exact settings, scripts and SHA-256 digests. Report gains and losses, shared clean cases, per-seed differences and any exclusions. Distinguish an independent rerun from tuning on published seeds.

The simulated gripper uses a scripted grasp on a fixed cube with known geometry. Shorter travel alone says nothing about energy, elapsed time or reliability on physical robots. New objects, sensor errors, controllers and geometry distributions require separate tests.
