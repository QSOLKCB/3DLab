"""Combine the six local --long exports, preserving every call count."""
import csv
import json
from pathlib import Path
import sys

root=Path(__file__).resolve().parents[1]
flights={}
for mode in ('webgl2','software'):
    for seed in (1983,42,2026):
        path=root/f'build/terrain/{mode}-{seed}-20000.json'
        doc=json.loads(path.read_bytes())
        assert doc['seed']==seed and doc['summary']['verifiedMetres']==20000
        assert len(doc['samples'])==501
        flights[f'{mode}_{seed}']=doc['samples']

shared=['station','tick','tileX','tileS','generated','retired','edges','pairs','mismatches']
writer=csv.writer(sys.stdout,lineterminator='\n')
writer.writerow(shared+[name+'_'+field for name in flights for field in ('calls','triangles')])
for frames in zip(*flights.values()):
    common=[frames[0][k] for k in shared]
    assert all([f[k] for k in shared]==common for f in frames)
    writer.writerow(common+[f[k] for f in frames for k in ('calls','triangles')])
