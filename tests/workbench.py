"""Cross-check the SDK, stdin API, native CLI and optional offline browser."""
import argparse
from copy import deepcopy
import json
import random
import subprocess

from agents import API, CLI, ROOT, VERSION, block_network, validators

SDK = ['bun', '-e', """
import {inspect,batch} from './site/agents/sdk.js';
const {command,input}=await Bun.stdin.json();
const report=await (command==='inspect'?inspect(input):batch(input));
console.log(JSON.stringify(report));
if(!report.ok)process.exitCode=2;
"""]


def fixture(name):
    return json.loads((ROOT / 'site/agents' / (name+'.json')).read_bytes())


def batch(jobs):
    return dict(format='3dlab.batch/1',jobs=jobs)


def browser_check(plan,expected):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        page=browser.new_page()
        page.context.set_offline(True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)[:160]))
        page.on('request',lambda r:errors.append(r.url[:100]) if r.url.startswith(('http:','https:')) else None)
        page.goto((ROOT/'build/3DLab.html').as_uri())
        page.locator('#screen[data-scene=road]').wait_for()
        for _ in range(2):
            assert page.evaluate("async p=>(await import('lab/agents/sdk.js')).batch(p)",plan)==expected
        assert not errors,errors
        print('Offline Chromium',browser.version,'matched twice')
        browser.close()


def checks(args):
    schemas=validators(args.schemas)

    def compare(command,source,error=None,repeat=False):
        msg=dict(format=VERSION,command=command,input=source)
        if schemas and not error:
            schemas['request'].validate(msg)
        replies=[]
        for cmd in [API,SDK,[CLI,command,'-']]:
            raw=json.dumps(source if cmd[0]==CLI else msg).encode()
            outputs=[]
            for _ in range(2 if repeat else 1):
                r=subprocess.run(cmd,cwd=ROOT,input=raw,capture_output=True,timeout=90,
                                 preexec_fn=block_network if args.offline else None)
                diagnostic=cmd[0]==CLI and error
                assert r.returncode==(2 if error else 0),(cmd,r.stderr[:240],r.stdout[:200])
                assert not (r.stdout if diagnostic else r.stderr)
                outputs.append(r.stderr if diagnostic else r.stdout)
            assert outputs[0]==outputs[-1]
            reply=json.loads(outputs[0])
            assert reply['ok'] is (error is None)
            if error:
                assert reply['error']['code']==error and 'result' not in reply
            if schemas:
                schemas['error' if error else 'result'].validate(reply)
            replies.append(reply)
        assert replies[0]==replies[1]==replies[2],(command,str(source)[:100])
        return replies[0]

    project=fixture('Project')
    assert compare('inspect',project)['result']['map']['steps']==34
    compare('inspect',{},'PROJECT')
    plan=fixture('Workbench')
    expected=json.loads((ROOT/'docs/workbench-report.json').read_bytes())
    assert compare('batch',plan)==expected
    lap=plan['jobs'][0]
    scene=deepcopy(project)
    scene['scene']='sky'
    scene['config']['sky'].update(seed=4294967295,detail='high',terrain=True)
    scene['map']=dict(format='plan/1',name='Locked',size=[9,7],rooms=[[1,1,3,5],[5,1,3,5]],
                      links=[[3,3,5,3]],marks=[[1,3,'S'],[3,1,'a'],[4,3,'A'],[7,3,'E']])
    scene['world']=[[2,1,'moss'],[4,1,'pine']]
    plan['jobs'].extend([
        dict(id='inspect',command='inspect',input=scene),
        dict(id='bad',command='validate',input=dict(project,world=[[0,0,'crate']])),
        dict(id='replay',command='replay',input=lap['input'],ticks=60,lateral=40),
        dict(lap,id='empty',lateral=[]),dict(lap,id='zero',ticks=0),
        dict(id='valid',command='validate',input=project)])
    report=compare('batch',plan,repeat=True)
    rows=report['result']['jobs']
    assert [r['id'] for r in rows]==[j['id'] for j in plan['jobs']]
    assert [r['code'] for r in rows if not r['ok']]==['PROJECT','LATERAL','TICKS']
    assert report['result']['passed']==6 and report['result']['failed']==3
    assert rows[3]['result']['placements']==dict(moss=1,pine=1)
    assert rows[1]['result']['summary']['pairs']==4000
    for jobs in [[],[lap,lap],[dict(lap,command='batch')],[dict(lap,path='file')],
                 [dict(lap,id=str(i)) for i in range(9)],
                 [dict(id=str(i),command='terrain',input=dict(fixture('Terrain'),metres=100000)) for i in range(2)]]:
        compare('batch',batch(jobs),'REQUEST')
    print('Matched standalone inspection, mixed reports, repeated bytes and rejected plans')
    if args.browser:
        browser_check(plan,report)

    rng=random.Random(11)
    passed=0
    for start in range(0,args.fuzz,32):
        jobs=[]
        for i in range(start,min(start+32,args.fuzz)):
            doc=deepcopy(project)
            doc['scene']=rng.choice(list(doc['config']))
            doc['config']['sky'].pop('seed')
            doc['config']['sky'].pop('terrain')
            doc['map']['rows']=[''.join(rng.choice('#~.') if c=='.' and rng.random()<.18 else c
                                        for c in row) for row in doc['map']['rows']]
            jobs.append(dict(id=str(i),command='inspect',input=doc))
        result=compare('batch',batch(jobs))['result']
        assert result['failed']+result['passed']==len(jobs)
        passed+=result['passed']
    if args.fuzz:
        assert 0<passed<args.fuzz or args.fuzz<100
        print('Seed 11 inspections',passed,'accepted',args.fuzz-passed,'rejected')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for option in ('offline','schemas','browser'):
        parser.add_argument('--'+option,action='store_true')
    parser.add_argument('--fuzz',type=int,default=0)
    checks(parser.parse_args())
