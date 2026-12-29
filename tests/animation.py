"""R005. Compare Blender and Meshopt at identical times and restore the blend offline."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from threading import Thread
from playwright.sync_api import sync_playwright

from portable import ROOT, MEDIA, SOFTWARE, session, ready, slider, export, download, package, unpack
from binary import cli_and_agents, block_network, archive, change

OUT=ROOT/'build/animation'/('software' if SOFTWARE else 'webgl')
OUT.mkdir(parents=True,exist_ok=True)


def check_file(path,data):
    path.write_bytes(data)
    result=cli_and_agents(path,block_network)
    assert result['ok'],result
    return result['result']


def sample(page):
    return json.loads(download(page,'saveSample'))


def close(a,b,eps=2e-6):
    assert all(abs(x-y)<eps for x,y in zip(a,b,strict=True)),(a,b)


def same(a,b):
    close(a['weights'],b['weights'])
    for x,y in zip(a['joints'],b['joints'],strict=True):
        assert x['name']==y['name']
        close(x['matrix'],y['matrix'])
    for key in ('min','max'):
        close(a['bounds'][key],b['bounds'][key])


def sweep(page,key):
    el=page.locator
    el('#example').select_option(key)
    ready(page,'Lift · '+('Meshopt' if key=='lift-packed' else 'Rig + morph'))
    el('#camera').click()
    assert el('#blendClip option').count()==2
    assert export(page,'glb')==(MEDIA/(key+'.glb')).read_bytes()
    assert el('#shape option').count()==1
    slider(page,'#weight',35)
    close(sample(page)['weights'],[.35]*4)
    el('#nextTick').click()
    assert sample(page)['time']==1/120
    el('#prevTick').click()
    el('#blendClip').select_option('1')
    el('#rate').select_option('0.5')
    el('#trim summary').click()
    slider(page,'#timeline',250)
    el('#clipIn').click()
    el('#clipOut').click()
    assert el('#saveClip').is_disabled()
    slider(page,'#timeline',750)
    el('#clipOut').click()
    out=[]
    for tick,mix in [(250,50),(500,0),(500,100),(500,50),(750,50)]:
        slider(page,'#timeline',tick)
        slider(page,'#clipMix',mix)
        s=sample(page)
        out.append(s)
        print(key,tick,mix,s['bounds'],s['weights'],flush=True)
        assert len(s['joints'])==4 and s['time']==tick/500
        if tick==500:
            close(s['weights'],[1-.75*mix/100]*4)
            if key=='lift':
                el('#screen').screenshot(path=OUT/f'mix-{mix}.png')
        data=export(page,'pose')
        if key=='lift-packed':
            assert data==(OUT/f'lift-{tick}-{mix}.glb').read_bytes()
        doc,_=unpack(data)
        assert 'animations' not in doc and 'skins' not in doc
        info=check_file(OUT/f'{key}-{tick}-{mix}.glb',data)['info']
        for k in ('min','max'):
            close(s['bounds'][k],info['bounds'][k])
    slider(page,'#timeline',500)
    el('#joint').select_option(label='Wrist')
    el('#motion').evaluate("e=>e.scrollIntoView({block:'start'})")
    page.screenshot(path=OUT/f'{key}.png')
    el('#reach summary').click()
    slider(page,'#reachX',10)
    ik=sample(page)
    def wrist(s):
        return next(j['matrix'][12:15] for j in s['joints'] if j['name']=='Wrist')
    x,y,z=wrist(out[3])
    close(wrist(ik),[x+.285,y,z])
    pose=check_file(OUT/f'{key}-reach.glb',export(page,'pose'))['info']
    for k in ('min','max'):
        close(ik['bounds'][k],pose['bounds'][k])
    slider(page,'#reachX',100)
    assert 'Clamped' in el('#reachNote').inner_text()
    slider(page,'#reachX',10)
    same(sample(page),ik)
    el('#clearReach').click()
    assert sample(page)==out[3]
    data=download(page,'saveClip')
    path=OUT/f'{key}-edit.glb'
    info=check_file(path,data)['info']
    assert info['clips']==1 and info['skins']==1 and info['morphs']==4
    assert info['meshopt']==(key=='lift-packed')
    assert sample(page)==out[3]
    return out


def unusual_nodes(page):
    def instance(doc,_):
        doc['nodes'].append(dict(mesh=0,name='Second',translation=[4,0,0]))
        doc['scenes'][0]['nodes'].append(1)

    def joint_mesh(doc,_):
        nodes=doc['nodes']
        for field in ('mesh','skin'):
            nodes[3][field]=nodes[4].pop(field)
        for clip in doc['animations']:
            for channel in clip['channels']:
                if channel['target']['path']=='weights':
                    channel['target']['node']=3

    for source,edit in [('animation',instance),('lift',joint_mesh)]:
        data=change((MEDIA/(source+'.glb')).read_bytes(),edit)
        name=edit.__name__
        for step in range(2):
            page.locator('#importGLB').set_input_files(dict(name=name+'.glb',mimeType='model/gltf-binary',buffer=data))
            ready(page,name)
            slider(page,'#timeline',250)
            pose=sample(page)
            if step:
                same(pose,reference)
            else:
                reference=pose
                page.locator('#trim summary').click()
                data=download(page,'saveClip')
                name+='-edited'


def run(p):
    with ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=ROOT/'site')) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with session(p,f'http://127.0.0.1:{server.server_port}/') as page:
            reference=sweep(page,'lift')
            assert reference==sweep(page,'lift-packed')
            (OUT/'samples.json').write_text(json.dumps(reference,indent=2)+'\n')
            package(page)
            data=download(page,'savePackage')
            path=OUT/'lift.zip'
            models=check_file(path,data)['models']
            assert models[0]['info']['materials']==models[1]['info']['materials']
            assert models[1]['pose']['blend']=={'clip':1,'weight':.5}
        server.shutdown()
    with session(p,(ROOT/'build/3DLab.html').as_uri(),True) as page:
        el=page.locator
        el('#importProject').set_input_files(path)
        ready(page,'Lift · Meshopt')
        assert el('#blendClip').input_value()=='1' and el('#clipMix').input_value()=='50'
        assert sample(page)==reference[3]
        package(page)
        assert download(page,'savePackage')==data
        # A rejected second member must not replace either open model.
        plain=(MEDIA/'lift.glb').read_bytes()
        linked=change(plain,lambda doc,_:doc['buffers'][0].update(uri='https://example.invalid/lift.bin'))
        bad=archive([plain,linked])
        el('#importProject').set_input_files(dict(name='linked.zip',mimeType='application/zip',buffer=bad))
        el('#error').wait_for(state='visible')
        assert 'embedded' in el('#error').inner_text()
        assert sample(page)==reference[3]
        package(page)
        assert download(page,'savePackage')==data
        el('#error').wait_for(state='hidden')
        for name in ('lift','lift-packed'):
            edited=OUT/f'{name}-edit.glb'
            el('#importGLB').set_input_files(edited)
            ready(page,edited.stem)
            for tick,index in [(0,0),(500,3),(1000,4)]:
                slider(page,'#timeline',tick)
                same(sample(page),reference[index])
            assert export(page,'glb')==edited.read_bytes()
        unusual_nodes(page)
        page.set_viewport_size(dict(width=375,height=750))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('Matched original, packed, edited and offline ZIP',OUT.name)


if __name__=='__main__':
    with sync_playwright() as p:
        run(p)
