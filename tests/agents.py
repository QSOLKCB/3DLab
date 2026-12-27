"""Verify the actual command-line interfaces against the published Copper Run laps."""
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


def expected():
    with ORACLE.open() as source:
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
    print('Network blocked' if offline else 'Normal run', '· 9 laps matched across API, SDK and Rust',
          '· CSV identical · malformed inputs and output collisions rejected',
          '· extra traces', fuzz, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline', action='store_true', help='Repeat with sockets blocked in Linux child processes')
    parser.add_argument('--schemas', action='store_true', help='Also check the three schemas using Python jsonschema')
    parser.add_argument('--fuzz', type=int, default=0, help='Extra deterministic cross-engine traces')
    args = parser.parse_args()
    schemas = validators(args.schemas)
    checks(False, schemas, 0 if args.offline else args.fuzz)
    if args.offline:
        checks(True, schemas, args.fuzz)
