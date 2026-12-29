"""Verify the agent interfaces against 3DL-002, 3DL-003, 3DL-004 and project fixtures."""
import argparse
import csv
import ctypes
import json
from pathlib import Path
import random
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / 'cli/target/release/lab3d'
FIXTURE = ROOT / 'site/agents/Copper-Run.json'
ORACLE = ROOT / 'docs/test-track.csv'
API = ['bun', 'tools/agent-api.js']
SDK = ['bun', 'examples/copper-run.js']
VERSION = '3dlab.agent/1'


def block_network():
    # Linux test child only. Return EPERM on socket creation and connection.
    lib = ctypes.CDLL('libseccomp.so.2')
    lib.seccomp_init.restype = ctypes.c_void_p
    ctx = ctypes.c_void_p(lib.seccomp_init(0x7fff0000))  # SCMP_ACT_ALLOW
    if not ctx:
        raise RuntimeError('seccomp_init failed')
    for name in (b'socket', b'connect'):
        syscall = lib.seccomp_syscall_resolve_name(name)
        if syscall < 0 or lib.seccomp_rule_add(ctx, 0x50001, syscall, 0):
            raise RuntimeError('seccomp_rule_add failed')
    if lib.seccomp_load(ctx):
        raise RuntimeError('seccomp_load failed')


def expected(path=ORACLE):
    with path.open() as source:
        return [dict(lateral=int(r['lateral_pct']), chassis=r['chassis'], ticks=int(r['ticks']),
                     finishSeconds=float(r['finish_s']), metres=float(r['distance_m']),
                     averageKmh=float(r['avg_kmh']), peakKmh=float(r['peak_kmh']),
                     saturatedTicks=int(r['saturated_ticks']), saturatedPct=float(r['saturated_pct']),
                     barrierTicks=int(r['barrier_ticks']), missed=int(r['misses']),
                     unreached=int(r['unreached']), missedGates=list(map(int, r['missed_gates'].split())))
                for r in csv.DictReader(source)]


def validators(enabled):
    if not enabled:
        return {}
    from jsonschema import Draft202012Validator
    schemas = {}
    for name in ('request', 'result', 'error'):
        schema = json.loads((ROOT / f'site/agents/schemas/{name}.schema.json').read_bytes())
        Draft202012Validator.check_schema(schema)
        schemas[name] = Draft202012Validator(schema)
    return schemas


def checks(offline, schemas, fuzz):
    def run(command, data=b'', status=0, diagnostic=False):
        p = subprocess.run(command, cwd=ROOT, input=data, capture_output=True, timeout=60,
                           preexec_fn=block_network if offline else None)
        assert p.returncode == status, (command, p.returncode, p.stdout[:200], p.stderr[:300])
        if diagnostic:
            assert not p.stdout
            return p.stderr
        assert not p.stderr, p.stderr[:200]
        return p.stdout

    if offline:
        run([sys.executable, '-c', '''import socket
try:
    socket.socket()
except PermissionError:
    pass
else:
    raise SystemExit("socket creation succeeded")
'''])

    def reply(command, data=b'', status=0, code=None):
        result = json.loads(run(command, data, status, command[0] == CLI and status != 0))
        assert result['format'] == VERSION and result['ok'] is (code is None)
        if code:
            assert result['error']['code'] == code and 'result' not in result
        if schemas:
            schemas['error' if code else 'result'].validate(result)
        return result

    def request(command, **kwargs):
        msg = dict(format=VERSION, command=command, **kwargs)
        if schemas:
            schemas['request'].validate(msg)
        return reply(API, json.dumps(msg).encode())

    raw = FIXTURE.read_bytes()
    track = json.loads(raw)
    with tempfile.TemporaryDirectory() as folder:
        work = Path(folder)
        source = work / 'Copper Run.json'
        source.write_bytes(raw)
        dest = work / 'comparison.csv'
        assert request('list') == reply([CLI, 'list'])
        assert request('validate', input=track) == reply([CLI, 'validate', '-'], raw)
        result = request('sweep', input=track)
        assert len(result['result']['runs']) == 9 and result['result']['runs'] == expected()
        assert result == reply(SDK+[source]) == reply([CLI, 'sweep', source, '--csv', dest])
        assert result == reply([CLI, 'sweep', '--lateral', '60,100,140', '-'], raw)
        assert dest.read_bytes() == ORACLE.read_bytes()
        changes = json.loads(run(SDK+[source, '--compare']))
        assert changes[2]['addedMisses'] == [3] and changes[2]['finishTickDelta'] == -11

        # Independently replay both frozen R003 traces with the Rust engine.
        with (ROOT/'docs/physics.csv').open() as stream:
            table = list(csv.DictReader(stream))
        for name in ('Mako', 'Rampart'):
            fixture = ROOT/f'site/agents/{name}.json'
            native = work/f'{name}.csv'
            trial = request('sweep', input=json.loads(fixture.read_bytes()))
            assert trial == reply(SDK+[fixture]) == reply([CLI, 'sweep', fixture, '--csv', native])
            assert trial['result']['runs'] == expected(native)
            with native.open() as stream:
                assert [dict(trace=name, **r) for r in csv.DictReader(stream)] == [
                    r for r in table if r['trace'] == name]
            native.unlink()

        # No trusted answers. Replay must recompute from controls.
        forged = dict(track, runs=[{'ticks': 1}], stock=None)
        assert request('sweep', input=forged) == result
        assert reply([CLI, 'sweep'], json.dumps(forged).encode()) == result
        for cap in (1, 1323, 2800, 7200):
            a = request('replay', input=track, ticks=cap, lateral=100)
            b = reply([CLI, 'replay', '--ticks', str(cap), '--lateral', '100'], raw)
            assert a == b
            assert all(row['ticks'] <= cap for row in a['result']['runs'])
        invalid = work / 'invalid.json'
        for end in ([0, 1, 0, False], [1, 1.1, 0, False], [1, 0, 0, 1], [10800, 0, 0, True], None):
            bad = dict(track, trace=[[1, 1, 0, False], end])
            payload = json.dumps(bad).encode()
            invalid.write_bytes(payload)
            out = work / 'invalid.csv'
            msg = dict(format=VERSION, command='sweep', input=bad, ticks=1)
            reply(API, json.dumps(msg).encode(), 2, 'TRACE')
            reply(SDK+[invalid], status=2, code='TRACE')
            reply([CLI, 'sweep', invalid, '--ticks', '1', '--csv', out], status=2, code='TRACE')
            assert not out.exists() and invalid.read_bytes() == payload
        for payload, code in [(b'{', 'JSON'), (b'\xff', 'JSON'), (b' '*1053000, 'SIZE')]:
            reply([CLI, 'replay'], payload, 2, code)
            reply(API, payload, 2, code)
        reply([CLI, 'replay', '--ticks', '0'], raw, 2, 'TICKS')
        reply([CLI, 'sweep', '--lateral', '60,60'], raw, 2, 'LATERAL')
        reply([CLI, 'sweep', '--unknown'], raw, 2, 'USAGE')
        reply([CLI, 'sweep', work/'missing.json'], status=3, code='IO')
        for existing in (source, dest):
            reply([CLI, 'sweep', source, '--csv', existing], status=3, code='IO')
        assert source.read_bytes() == raw and dest.read_bytes() == ORACLE.read_bytes()
        assert set(work.iterdir()) == {source, dest, invalid}

    # The live browser exports include saved scores. Passing corrupted scores
    # tests that each implementation derives results from the controls alone.
    def scene(command, data, dest):
        raw = json.dumps(data).encode()
        assert request('validate', input=data) == reply([CLI, 'validate'], raw)
        api = request(command, input=data)
        script = f"""import {{{command}}} from './site/agents/sdk.js';
        console.log(JSON.stringify(await {command}(await Bun.stdin.json())));"""
        sdk = reply(['bun', '-e', script], raw)
        native = reply([CLI, command, '-', '--csv', dest], raw)
        assert api == sdk == native, (command, data.get('seed'), data.get('view'))
        rows = api['result']['samples' if command == 'terrain' else 'measurements']
        with dest.open() as source:
            table = list(csv.DictReader(source))
        assert len(table) == len(rows)
        for row, expected_row in zip(table, rows):
            assert {k: float(v) for k, v in row.items()} == expected_row
        return api['result']

    def invalid(command, data, code):
        payload = json.dumps(dict(format=VERSION, command=command, input=data)).encode()
        reply(API, payload, 2, code)
        reply([CLI, command], json.dumps(data).encode(), 2, code)

    fixtures = ROOT/'site/agents'
    terrain = json.loads((fixtures/'Terrain.json').read_bytes())
    with (ROOT/'docs/terrain.csv').open() as f:
        oracle = list(csv.DictReader(f))
    views = json.loads((ROOT/'docs/lighting.json').read_bytes())
    with tempfile.TemporaryDirectory() as folder:
        work = Path(folder)
        for seed in (1983, 42, 2026):
            result = scene('terrain', dict(terrain, seed=seed, samples=[], summary={'edges': -1}), work/f'{seed}.csv')
            assert result['model'] == '3DL-003/764x451'
            assert result['summary'] == dict(generated=933, retired=884, edges=1722, pairs=43050, mismatches=0,
                firstFault=None, maxNormal=0, maxColor=0, maxGap=0, verifiedMetres=20000, ticks=89308)
            assert len(result['samples']) == len(oracle) == 501
            for row, sample in zip(oracle, result['samples']):
                for k in ('station', 'tick', 'tileX', 'tileS', 'generated', 'retired', 'edges', 'pairs', 'mismatches'):
                    assert sample[k] == int(row[k]), (seed, k, row)
                for mode in ('software', 'webgl2'):
                    for key in ('calls', 'triangles'):
                        assert sample[mode+key.title()] == int(row[f'{mode}_{seed}_{key}']), (seed, mode, key, row)
        long_run = scene("terrain", dict(terrain, metres=100000), work/"100km.csv")
        assert len(long_run["samples"]) == 2501
        assert long_run["summary"]["verifiedMetres"] == 100000
        for seed, metres in [(0, 1000), (4294967295, 5000)]:
            short = scene('terrain', dict(terrain, seed=seed, metres=metres), work/f'{seed}.csv')
            assert short['summary']['verifiedMetres'] == metres
        for view in views:
            data = dict(view, measurements=[], isolated={}, contactSamples=0, camera=None)
            assert scene('lighting', data, work/(view['view']+'.csv')) == view
        for i, (bake, contact, key) in enumerate([(False, False, 'unshadowed'), (True, False, 'baked'),
                                                   (False, True, 'contacts')]):
            data = dict(views[0], baked=bake, contacts=contact, selectedSize=128)
            result = scene('lighting', data, work/f'switch-{i}.csv')
            assert result['measurements'][-1] == views[0]['isolated'][key]
            if i == 0:
                assert result['measurements'][3] == result['isolated']['cascades']
        for command in ('terrain', 'lighting'):
            reply([CLI, command, '--ticks', '2'], status=2, code='USAGE')
            reply([CLI, command, '--lateral', '40'], status=2, code='USAGE')
            fixture = fixtures/(command.title()+'.json')
            reply([CLI, command, fixture, '--csv', work/'42.csv'], status=3, code='IO')
        for edit in [dict(seed=-1), dict(seed=True), dict(seed=2**32), dict(seed=1.5), dict(metres=1001),
                     dict(interval=1), dict(simulationHz=60)]:
            invalid('terrain', dict(terrain, **edit), 'TERRAIN')
        for edit in [dict(view='../chase'), dict(baked=0), dict(selectedSize=64), dict(tick=481),
                     dict(hz=1), dict(width=1920), dict(contacts=None)]:
            invalid('lighting', dict(views[0], **edit), 'LIGHTING')
    print('3DL-003 · 1,503 reference stations and both seed bounds · 3DL-004 · 3 views and 3 switch cases', flush=True)

    project = json.loads((fixtures/'Project.json').read_bytes())
    def project_check(doc, valid):
        if valid:
            result = request('validate', input=doc)
            assert result == reply([CLI, 'validate'], json.dumps(doc).encode())
            assert result['result'] == dict(format=doc['format'], scene=doc['scene'])
        else:
            invalid('validate', doc, 'PROJECT')

    for name in project['config']:
        project_check(dict(project, scene=name), True)
    plan = dict(format='plan/1', name='Relay', size=[9, 7], rooms=[[1, 1, 3, 5, 'West'], [5, 1, 3, 5, 'East']],
                links=[[3, 3, 5, 3]], marks=[[1, 3, 'S'], [3, 1, 'a'], [4, 3, 'A'], [7, 3, 'E']])
    project_check(dict(project, map=plan, world=[[1,1,'moss'],[4,1,'pine']]), True)
    for world in [None, [[1,1,'pine']], [[4,1,'slate']], [[1,1,'moss'],[1,1,'slate']],
                  [[0,1,'pine']], [[1.5,1,'moss']], [[1,1,'unknown']], [[1,1,'moss',1]]]:
        project_check(dict(project, map=plan, world=world), False)
    rules = dict(minSteps=10, checkpoints=[[4, 3]], optionalRooms=[[5, 1, 2, 1]])
    project_check(dict(project, map=dict(plan, survey=rules)), True)
    # The gate mark itself opens a cell in the wall even without a carved link.
    project_check(dict(project, map=dict(plan, links=[])), True)
    for change in [dict(links=[], marks=plan['marks'][:2]+plan['marks'][3:]),
                   dict(links=[[3, 3, 5, 4]]), dict(size=[49, 7]),
                   dict(marks=plan['marks']+[[1, 3, '.']]), dict(marks=[[1, 3, 'S'], [4, 3, 'A'], [7, 3, 'E']]),
                   dict(rooms=[plan['rooms'][0], [5, 1, 3, 5, 'WEST']]), dict(rooms=[[]]),
                   dict(survey=dict(minSteps=11)), dict(survey=dict(checkpoints=[[2, 3]])),
                   dict(survey=dict(optionalRooms=[[4, 3, 1, 1]])), dict(survey=dict(optionalRooms=[[4, 1, 1, 1]])),
                   dict(survey=dict(checkpoints=[[4, 3], [4, 3]])), dict(survey=None), dict(unknown=True)]:
        project_check(dict(project, map=dict(plan, **change)), False)
    for middle, valid in [('#SaAE#', True), ('#SAaE#', False), ('#S~.E#', False), ('#S..E.', False),
                          ('#SbbE#', False), ('#S.BE#', False), ('#S.E#', False)]:
        project_check(dict(project, map=dict(format='le/1', name='Line', rows=['######', middle, '######'])), valid)
    legacy = json.loads(json.dumps(project))
    for k in ('seed', 'terrain'):
        del legacy['config']['sky'][k]
    project_check(legacy, True)
    legacy['config']['sky']['detail'] = 'medium'
    project_check(legacy, True)
    legacy['config']['sky']['detail'] = 'unlimited'
    project_check(legacy, False)
    for group, name, prop, value in [
        ('config', 'road', 'grip', 161), ('config', 'sky', 'terrain', 1), ('config', 'sky', 'seed', 2**32),
        ('config', 'flag', 'jump', 49.9), ('config', 'editor', 'wire', None), ('config', 'studio', 'asset', 'Imported GLB'),
        ('config', 'range', 'gun', 'unknown'), ('sounds', 'shot', 'duration', 19), ('sounds', 'drive', 'duration', 249),
        ('sounds', 'air', 'seed', 0), ('sounds', 'bump', 'tone', 1), ('sounds', 'ping', 'hz', 3201),
        ('sounds', 'rack', 'patch', 'unknown')
    ]:
        changed = json.loads(json.dumps(project))
        changed[group][name][prop] = value
        project_check(changed, False)
    print('Native project validation · scenes, sound recipes, maps, plans, gates and survey rules matched', flush=True)

    if fuzz:
        rng = random.Random(3006)
        cases = []
        for _ in range(fuzz):
            setup = dict(power=rng.randint(55, 165), mass=rng.randint(60, 180), grip=rng.randint(40, 160))
            trace = [[rng.randint(1, 600), rng.choice([1, rng.uniform(-1, 1)]), rng.uniform(-1, 1),
                      rng.random() < .12] for _ in range(rng.randint(1, 16))]
            cases.append(dict(format='3dlab.track/1', hz=120, lateral=rng.randint(40, 160), setup=setup, trace=trace))
        script = """import {replay} from './site/agents/sdk.js';
        const cases=await Bun.stdin.json();
        console.log(JSON.stringify(cases.map(input=>replay(input))));"""
        reports = json.loads(run(['bun', '-e', script], json.dumps(cases).encode()))
        assert len(reports) == len(cases)
        for i, (case, report) in enumerate(zip(cases, reports)):
            native = json.loads(run([CLI, 'replay'], json.dumps(case).encode()))
            assert report['ok'] and native == report, (i, case, native, report)
        # Exercise both valid and blocked levels with the same browser validator
        # and native binary. Keep this generator independent of the lap traces.
        rng = random.Random(3007)
        projects = []
        for _ in range(fuzz):
            width, height = rng.randint(5, 16), rng.randint(4, 10)
            grid = [['#']*width for _ in range(height)]
            inside = [(x, y) for x in range(1, width-1) for y in range(1, height-1)]
            for x, y in inside:
                grid[y][x] = rng.choice('.......#~')
            rng.shuffle(inside)
            for (x, y), tile in zip(inside, rng.choice(('SE', 'SEa', 'SEaA', 'SEbB', 'SEaAbB', 'SEA'))):
                grid[y][x] = tile
            level = dict(format='le/1', name='Trial', rows=[''.join(row) for row in grid])
            if rng.random() < .35:
                level['survey'] = dict(minSteps=rng.randint(0, 10), checkpoints=[inside[0]])
            projects.append(dict(project, map=level))
        script = """import {validate} from './site/agents/sdk.js';
        console.log(JSON.stringify((await Bun.stdin.json()).map(input=>validate(input))));"""
        reports = json.loads(run(['bun', '-e', script], json.dumps(projects).encode()))
        accepted = sum(r['ok'] for r in reports)
        if fuzz >= 100:
            assert 0 < accepted < fuzz
        for doc, report in zip(projects, reports, strict=True):
            native = reply([CLI, 'validate'], json.dumps(doc).encode(), 0 if report['ok'] else 2,
                           None if report['ok'] else 'PROJECT')
            assert native == report, doc['map']
        print('Project parity', accepted, 'accepted and', fuzz-accepted, 'rejected', flush=True)
    print('Network blocked' if offline else 'Normal run', '· 27 laps matched across API, SDK and Rust',
          '· CSV identical · malformed inputs and output collisions rejected',
          '· extra traces', fuzz, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline', action='store_true', help='Repeat with sockets blocked in Linux child processes')
    parser.add_argument('--schemas', action='store_true', help='Also check the three schemas using Python jsonschema')
    parser.add_argument('--fuzz', type=int, default=0, help='Extra deterministic traces and project maps per engine')
    args = parser.parse_args()
    schemas = validators(args.schemas)
    checks(False, schemas, 0 if args.offline else args.fuzz)
    if args.offline:
        checks(True, schemas, args.fuzz)
