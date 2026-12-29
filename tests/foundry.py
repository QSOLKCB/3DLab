"""Fixed-camera finish comparisons and GLB round trips, HTTP and offline."""
import base64
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from hashlib import sha256
import sys
import json
from threading import Thread
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright
from portable import ROOT, SOFTWARE, session, ready, slider, export, unpack

OUT=ROOT/'build/foundry'
OUT.mkdir(parents=True,exist_ok=True)


def compare(page, offline):
    if offline:
        page.evaluate("location.hash='studio'")
        ready(page)
    el=page.locator
    page.set_default_timeout(10000)
    el('#foundry summary').click()
    assert el('#finishKind').is_disabled()
    if offline:
        samples=page.evaluate('''async ()=>{
          const {tile,finishes}=await import('lab/src/finish.js');
          const times={};
          for(const name of finishes){
            const series=[];
            for(let seed=0;seed<55;seed++){
              const t=performance.now();
              tile(name,seed);
              series.push(performance.now()-t);
            }
            times[name]=series;
          }
          return times;
        }''')
        (OUT/('software.json' if SOFTWARE else 'webgl.json')).write_text(json.dumps(samples)+'\n')
    el('[data-key=asset]').select_option('Kite')
    ready(page,'Kite')
    el('#foundry summary').click()
    choices=el('#finishSlot option').all_text_contents()
    print(choices,el('#screen').evaluate('e=>[e.width,e.height]'),flush=True)
    pearl=next(i for i,s in enumerate(choices) if 'Pearl' in s)
    el('#finishSlot').select_option(str(pearl))
    assert el('#finishLights').is_disabled()==SOFTWARE
    mode='software' if SOFTWARE else 'webgl'
    frames={}

    def frame(key):
        page.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))')
        # Read the preserved framebuffer before desktop compositing and scaling.
        if os.getenv('LAB_GPU') == '1':
            raw=base64.b64decode(el('#screen').evaluate('c=>c.toDataURL().split(",")[1]'))
        else:
            raw=el('#screen').screenshot()
        frames[key]=Image.open(BytesIO(raw)).convert('RGB')
        if offline:
            (OUT/f'{mode}-{key}.png').write_bytes(raw)

    frame('source')
    el('#finishKind').select_option('Hammered')
    assert el('.mapStrip canvas').count()==3
    slider(page,'#finishRepeat',6)
    el('#finishSeed').fill('42')
    el('#finishSeed').press('Tab')
    slider(page,'#finishDepth',0)
    frame('paint')
    slider(page,'#finishDepth',150)
    frame('normal')
    slider(page,'#finishRough',21)
    frame('rough')
    slider(page,'#finishMetal',90)
    frame('metal')
    if not SOFTWARE:
        el('#finishLights').check()
        frame('lights')
    if offline:
        el('#foundry').evaluate("e=>e.scrollIntoView({block:'start'})")
        page.screenshot(path=OUT/f'{mode}-inspector.png')
    el('#finishFilter').uncheck()
    frame('nearest')
    data=export(page,'glb')
    (OUT/f'{mode}.glb').write_bytes(data)
    doc,binary=unpack(data)
    m=next(m for m in doc['materials'] if 'normalTexture' in m)
    p=m['pbrMetallicRoughness']
    assert p['metallicFactor']==.9 and p['roughnessFactor']==.21
    assert m['normalTexture']['scale']==1.5
    # SHA-256 of the RGBA arrays before texture upload or GLB encoding.
    hashes=['cf10c5d00f836828e67f10f310e3b3f165340447bb55869441555737b77c00a1',
            'fcd1810c0a8df5b91aa3390a6723e4747cfb00d1d611abd9ad53715988e7a495',
            '402a5162e3dfd9a6cec51f4fd05f4dda888e8eac1b879e4552330c29a7181459']
    maps=[p['baseColorTexture'],m['normalTexture'],p['metallicRoughnessTexture']]
    for info,expected in zip(maps,hashes,strict=True):
        assert info['extensions']['KHR_texture_transform']['scale']==[6,6]
        texture=doc['textures'][info['index']]
        sampler=doc['samplers'][texture['sampler']]
        assert sampler['magFilter']==sampler['minFilter']==9728
        image=doc['images'][texture['source']]
        view=doc['bufferViews'][image['bufferView']]
        offset=view.get('byteOffset',0)
        rgba=Image.open(BytesIO(binary[offset:offset+view['byteLength']])).convert('RGBA')
        assert rgba.size==(128,128) and sha256(rgba.tobytes()).hexdigest()==expected
    if offline and '--agents' in sys.argv:
        from binary import cli_and_agents, block_network
        result=cli_and_agents(OUT/f'{mode}.glb',block_network)
        assert result['ok']
        assert sorted(i['rgbaSHA256'] for i in result['result']['info']['images'])==sorted(hashes)
    if not SOFTWARE:
        el('#finishLights').uncheck()
    el('#finishSlot').select_option('1')
    slider(page,'#finishMetal',65)
    el('#finishSlot').select_option(str(pearl))
    assert el('#finishMetal').input_value()=='90'
    el('#finishOriginal').check()
    frame('original')
    el('#finishOriginal').uncheck()
    el('#finishReset').click()
    el('#finishSlot').select_option('1')
    assert el('#finishMetal').input_value()=='65'
    el('#finishReset').click()
    frame('reset')
    prev='source'
    results={}
    for name,img in frames.items():
        target='source' if name in ('original','reset') else prev
        diff=ImageChops.difference(frames[target],img)
        results[name]=round(sum(ImageStat.Stat(diff).mean)/3,5)
        prev=name
    print(mode,offline,img.size,results,flush=True)
    for name,delta in results.items():
        unchanged=name in ('source','original','reset') or SOFTWARE and name in ('normal','rough','metal')
        assert (delta==0)==unchanged,(name,delta)
    el('#importGLB').set_input_files(dict(name='Finish.glb',mimeType='model/gltf-binary',buffer=data))
    ready(page,'Finish')
    el('#foundry summary').click()
    slot=next(i for i,s in enumerate(el('#finishSlot option').all_text_contents()) if 'Pearl' in s)
    el('#finishSlot').select_option(str(slot))
    assert el('#finishMetal').input_value()=='90'
    slider(page,'#finishMetal',12)
    assert export(page,'glb')==data
    pose,_=unpack(export(page,'pose'))
    assert any(m['pbrMetallicRoughness'].get('metallicFactor')==.12 for m in pose['materials'])
    for kind in ('Weave','Brushed','Hammered','Source')*3:
        el('#finishKind').select_option(kind)
        assert el('.mapStrip canvas').count()==(0 if kind=='Source' else 3)
    el('#finishKind').select_option('Weave')
    el('#finishSeed').fill('65536')
    el('#finishSeed').press('Tab')
    assert el('#finishSeed').input_value()=='1983'
    assert export(page,'glb')==data
    page.set_viewport_size(dict(width=375,height=760))
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    return results


if __name__=='__main__':
    handler=partial(SimpleHTTPRequestHandler,directory=ROOT/'site')
    with sync_playwright() as p:
        with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            with session(p,f'http://127.0.0.1:{server.server_port}/') as page:
                reference=compare(page,False)
            server.shutdown()
        with session(p,(ROOT/'build/3DLab.html').as_uri(),True) as page:
            assert compare(page,True)==reference
