"""Generate Grokagora's X drafts and optionally export the matching media for local review."""

import argparse
import json
from pathlib import Path
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[1] / 'public' / 'results'
PAGE = 'https://grokagora.com/results/'
MANIFEST = ROOT / 'posts.json'


def draft(title, body, alt, url, media, preview):
    # These templates use only single-weight ASCII and one trailing, shortened URL.
    if not body.isascii() or '://' in body:
        raise ValueError('Drafts require ASCII copy with a separate link.')
    length = len(body) + 2 + 23
    if length > 280 or not 0 < len(alt) <= 1000:
        raise ValueError(f'Check the post or alt text length for {title}.')
    for asset in (media, preview):
        if not (ROOT / asset).stat().st_size:
            raise ValueError(f'Empty media file {asset}.')
    return {
        'title': title,
        'text': body + '\n\n' + url,
        'alt': alt,
        'url': url,
        'weighted_length': length,
        'media': '/results/' + media,
        'preview': '/results/' + preview,
    }


def card(name, title, heading, finding, alt):
    url = f'{PAGE}?suite={name}#leaderboard'
    post = draft(
        title,
        finding,
        f'Grokagora. {alt} Teal strips of code overlay the scene. grokagora.com',
        url,
        f'cards/{name}.jpg',
        f'cards/{name}-preview.webp',
    )
    return dict(**post, heading=heading, finding=finding)


def holdout(suite):
    n = suite['count']
    methods = {m['id']: m for m in suite['methods']}
    learned = methods['learned']
    replay = methods['replay']['clean']
    fixed = [
        m
        for m in methods.values()
        if m['id'] in ('geometry', 'fixed_high', 'tight_geometry') and m['clean'] == n
    ]
    if (
        learned['clean'] != n
        or 2 * replay != n
        or len(fixed) != 2
        or any(m['avg_clean_path_cm'] <= learned['avg_clean_path_cm'] for m in fixed)
    ):
        raise ValueError('Revisit the lift transfer comparison before sharing.')
    return card(
        'holdout',
        'Lift transfer',
        'The learned lift doubled the number of clean placements.',
        f'In simulation, replaying the original lift placed the cube cleanly {replay} times in {n} attempts. '
        f'The learned lift succeeded in all {n}. Two fixed rules matched that result '
        'but took longer paths on average.',
        '“When replay falls short.” A marble figure with mechanical joints lifts a gold cube engraved with a leaf over a target ring on a harbor wall.',
    )


def stress(suite):
    n = suite['count']
    methods = suite['methods']
    margin = next(m['label'] for m in methods if m['id'] == 'empirical').removeprefix('Fitted ')
    delta = next(
        c['path_delta_cm']
        for c in suite['comparisons']
        if c['candidate'] == 'learned' and c['reference'] == 'empirical'
    )
    if len(methods) != 4 or any(m['clean'] != n for m in methods) or delta is None or delta < 0.005:
        raise ValueError('Revisit the new heights comparison before sharing.')
    return card(
        'stress',
        'New heights',
        'A fitted clearance margin shortened the gripper’s path.',
        f'All four lift methods completed {n} of {n} placements cleanly in simulation. '
        f'A fitted {margin} margin saved {delta:.2f} cm of gripper travel per placement '
        'on average compared with the learned lift.',
        '“Can a simple rule beat a model?” A marble figure pulls a rope through a mooring ring '
        'as a sailboat passes in the distance.',
    )


def bypass(suite):
    n = suite['count']
    methods = {m['id']: m for m in suite['methods']}
    edge, search = methods['near_end'], methods['search']
    if edge['clean'] != n or search['clean'] != n:
        raise ValueError('Revisit the detour comparison before sharing.')
    return card(
        'bypass',
        'Detours',
        'Taking the nearest edge matched the success rate of route search.',
        f'In simulation, both methods placed the cube cleanly in all {n} '
        f'trials. The gripper traveled an average of {edge["avg_clean_path_cm"]:.2f} cm around '
        f'the nearest edge and {search["avg_clean_path_cm"]:.2f} cm when the agent searched for a route.',
        '“The shorter way around.” A marble figure with mechanical joints reaches around a barrier for a gold cube engraved with a leaf '
        'beside a lily pond.',
    )


def replay(record):
    result = record['result']
    before, after = result['baseline'], result['adapted']
    seed = record['request']['seed']
    height = record['request']['wallMm'] / 10
    lift = after['carry_cm'] - before['carry_cm']
    if (
        not before['contact_sample']
        or before['success']
        or after['contact_sample']
        or not after['success']
        or before['seed'] != seed
        or after['seed'] != seed
        or lift <= 0
        or any(t['seed'] == seed for t in result['trials'])
    ):
        raise ValueError('Revisit the rehearsal comparison before sharing.')
    errors = f'from {before["final_error_cm"]:.3f} cm to {after["final_error_cm"]:.3f} cm'
    return draft(
        'Rehearsal',
        f'The original lift hit a {height:g} cm divider in simulation. After {len(result["trials"])} '
        f'practice trials, the robot lifted the cube {lift:g} cm higher.\n\nFrom a new starting position, '
        f'placement error fell {errors}.\n\nCompare the two lifts and repeat the experiment.',
        f'Grokagora. “What does {lift:g} cm change?” On a terrace overlooking an ancient harbor, a marble '
        f'figure replays the recorded MuJoCo lifts for seed {seed}. On the left, the original lift '
        f'hits the divider. On the right, the '
        f'higher lift clears it and places the gold cube on the target. Final distance drops {errors}.',
        PAGE,
        'rehearsal.mp4',
        'rehearsal-poster.webp',
    )


def build():
    suites = json.loads((ROOT / 'leaderboard.json').read_bytes())['suites']
    studies = {
        'holdout': holdout(suites['holdout']),
        'stress': stress(suites['stress']),
        'bypass': bypass(suites['bypass']),
    }
    return {
        'version': 1,
        'studies': studies,
        'replay': replay(json.loads((ROOT / 'rehearsal.json').read_bytes())),
    }


def export(posts, directory):
    entries = dict(**posts['studies'], replay=posts['replay'])
    if any((directory / name).exists() for name in entries):
        raise FileExistsError('A draft folder already exists. Choose a new export directory.')
    directory.mkdir(parents=True, exist_ok=True)
    for name, post in entries.items():
        folder = directory / name
        folder.mkdir()
        (folder / 'post.txt').write_text(post['text'] + '\n', encoding='utf-8')
        (folder / 'alt.txt').write_text(post['alt'] + '\n', encoding='utf-8')
        media = ROOT.parent / post['media'].lstrip('/')
        copyfile(media, folder / media.name)
        if name == 'replay':
            copyfile(ROOT / 'rehearsal.vtt', folder / 'rehearsal.vtt')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='check the published drafts without writing')
    mode.add_argument(
        '--export', type=Path, metavar='DIR', help='save post, alt text and media in one folder per draft'
    )
    args = parser.parse_args()
    try:
        posts = build()
        content = (json.dumps(posts, indent=2, ensure_ascii=False) + '\n').encode()
        if args.check:
            if MANIFEST.read_bytes() != content:
                raise ValueError('Stale posts.json. Run python3 tools/posts.py to regenerate.')
            print('The study and replay drafts match the published data.')
        elif args.export:
            export(posts, args.export)
            print('Exported three card drafts and one video draft.')
        else:
            MANIFEST.write_bytes(content)
            print('Wrote posts.json.')
    except (OSError, KeyError, ValueError, StopIteration) as error:
        parser.exit(1, f'Could not build drafts. {error or "Missing comparison."}\n')


if __name__ == '__main__':
    main()
