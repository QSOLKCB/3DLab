"""Offline mobile emulation and Web Audio signal checks. No hardware claims."""
from pathlib import Path
import json
import os

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT/'build/3DLab.html').as_uri()+'?devices=1'

# A test-only silent side branch samples the signal sent to the destination.
# It needs no microphone, loopback driver, upload or production instrumentation.
TAP = """
const connect=AudioNode.prototype.connect;
window.bursts=[];
AudioNode.prototype.connect=function(dest,...args){
  const result=connect.call(this,dest,...args);
  if(this instanceof AudioBufferSourceNode && dest===this.context.destination){
    const meter=this.context.createScriptProcessor(1024,2,2);
    connect.call(this,meter);
    connect.call(meter,dest);
    meter.onaudioprocess=e=>{
      const levels=[];
      for(let c=0;c<2;c++){
        const x=e.inputBuffer.getChannelData(c);
        let peak=0,cycles=0;
        for(let i=1;i<x.length;i++){
          peak=Math.max(peak,Math.abs(x[i]));
          if(x[i-1]<=0&&x[i]>0)cycles++;
        }
        levels.push([peak,cycles*e.inputBuffer.sampleRate/x.length]);
      }
      if(levels.some(v=>v[0]>.01))bursts.push(levels);
    };
  }
  return result;
};
"""


def signal(blocks):
    order = []
    for block in blocks:
        active = int(block[1][0] > .01)
        assert block[1-active][0] == 0, block
        if not order or order[-1] != active:
            order.append(active)
    assert order == [0,1], order
    for channel,target in enumerate([510,760]):
        # Ignore partly filled boundary blocks when counting zero crossings.
        samples = [b[channel] for b in blocks if b[channel][0] > .078][1:-1]
        assert len(samples) >= 6
        peak = max(x[0] for x in samples)
        hz = sum(x[1] for x in samples)/len(samples)
        assert .079 < peak < .081 and abs(hz-target)<12, (peak,hz)
        print('LR'[channel],round(hz,1),'Hz, peak',round(peak,4),flush=True)


def check(page):
    el = page.locator
    wait = page.wait_for_function
    cdp = page.context.new_cdp_session(page)
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)[:200]))
    page.on('request',lambda r:errors.append(r.url[:120]) if not r.url.startswith(('blob:','data:',URL)) else None)
    page.context.set_offline(True)
    page.set_default_timeout(12000)
    page.add_init_script(TAP)
    software = bool(os.getenv('SOFTWARE'))
    if software:
        page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(k,...args){
            return k==='webgl2'?null:get.call(this,k,...args);
          };""")
    page.goto(URL)
    panel = el('#devicePanel')
    panel.wait_for()
    assert panel.evaluate('e=>e.scrollWidth===e.clientWidth')
    assert el('#checkFrame').is_visible()
    assert ('Canvas 2D' if software else 'SwiftShader') in el('#gpuPath').inner_text()
    for name in ['gpu','sound','touch']:
        assert el('#'+name+'Result option[value=confirmed]').is_disabled()
    el('#testStereo').tap()
    wait("()=>!document.querySelector('#soundResult').options[1].disabled")
    signal(page.evaluate('bursts'))
    print(el('#audioHint').inner_text(),flush=True)

    def gesture(kind,points=()):
        cdp.send('Input.dispatchTouchEvent',{'type':'touch'+kind,'touchPoints':list(points)})

    def controls():
        assert el('#play').evaluate("""b=>{
          const r=b.getBoundingClientRect();
          return r.height>=44 && r.width>=44 && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }""")
        return el('#touch button').evaluate_all("""buttons=>Object.fromEntries(buttons.map((b,id)=>{
          const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
          if(r.width<44||r.height<44||r.bottom>innerHeight||r.left<0||r.right>innerWidth||
             document.elementFromPoint(x,y)!==b)throw Error('Unreachable '+b.dataset.key+' at '+[x,y]);
          return [b.dataset.key,{x,y,id}];
        }))""")

    def start(scene):
        page.evaluate('s=>location.hash=s',scene)
        wait("s=>document.querySelector('#screen').dataset.scene===s",arg=scene)
        el('#metrics').evaluate('e=>e.parentElement.open=true')
        el('#play').tap()
        el('#viewport').evaluate("e=>e.scrollIntoView({block:'center'})")
        return controls()

    def released():
        assert el('#touch button.held').count()==0

    def report():
        with page.expect_download() as download:
            el('#saveDevices').tap()
        assert download.value.suggested_filename=='3DLab-device-checks.json'
        return json.loads(download.value.path().read_bytes())

    el('#tryTouch').tap()
    buttons = controls()
    pair = [buttons['KeyW'],buttons['KeyA']]
    gesture('Start',pair)
    wait("()=>parseInt(document.querySelector('#meters').innerText)>0")
    assert el('#touch .held').count()==2
    gesture('Cancel')
    released()
    assert not panel.is_visible()
    gesture('Start',pair)
    wait("()=>document.querySelectorAll('#touch .held').length===2")
    page.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
    gesture('End')
    panel.wait_for()
    assert el('#touchResult option[value=confirmed]').is_enabled()
    el('#deviceNotes').fill('Emulation only')
    data = report()
    assert data['format']=='3dlab.devices/1' and data['notes']=='Emulation only'
    assert data['graphics']['frame'] and data['graphics']['path']=='software'
    assert data['audio']['playback']['completed'] and data['audio']['playback']['channels']==2
    observed = data['touch']['observed']
    assert observed['scene']=='road' and observed['released'] and set(observed['actions'])=={'KeyW','KeyA'}
    assert all(data[k]['operator']=='pending' for k in ['graphics','audio','touch','godotDrop'])
    print('Road acceleration, steering, cancel, release and local report passed.',flush=True)
    el('#closeDevices').tap()

    page.set_viewport_size({'width':844,'height':390})
    buttons = start('range')
    gesture('Start',[buttons['KeyW'],buttons['Fire']])
    wait("()=>!document.querySelector('#meters').textContent.endsWith('8 / 8')")
    gesture('Cancel')
    released()
    ammo = el('#meters span').last.inner_text()
    page.wait_for_timeout(450)
    assert el('#meters span').last.inner_text()==ammo
    # Drag to turn while walking. The player should move sideways in world space.
    r = el('#screen').bounding_box()
    finger = dict(x=r['x']+r['width']*.27,y=r['y']+r['height']*.47,id=20)
    gesture('Start',[buttons['KeyW'],finger])
    finger['x']+=260
    gesture('Move',[buttons['KeyW'],finger])
    wait("()=>Math.abs(parseFloat(document.querySelector('#metrics .field:last-child output').value))>.1")
    gesture('End')
    released()
    print('Range walk, aim, fire and cancel passed.',flush=True)
    buttons = start('sky')
    gesture('Start',[buttons['KeyW'],buttons['KeyD']])
    wait("()=>parseInt(document.querySelector('#meters').innerText)>32")
    gesture('End')
    released()
    page.set_viewport_size({'width':360,'height':740})
    buttons = start('flag')
    gesture('Start',[buttons['KeyW'],buttons['ShiftLeft']])
    wait("()=>parseFloat(document.querySelector('#metrics .field:last-child output').value.split('/')[1])<35.5")
    gesture('End')
    released()
    el('#play').tap()
    assert not el('#touch').is_visible()
    print('Flight climb, flag run and portrait pause passed.',flush=True)

    el('#export').tap()
    el('#devices').tap()
    el('#testStereo').tap()
    el('#closeDevices').tap()
    page.wait_for_timeout(1750)
    el('#export').tap()
    el('#devices').tap()
    assert el('#soundResult option[value=confirmed]').is_disabled()
    assert report()['audio']['playback'] is None
    el('#dropResult').select_option('issue')
    assert report()['godotDrop']['operator']=='issue'
    with page.expect_download() as viewer:
        el('#viewerDownload').tap()
    assert viewer.value.path().read_bytes()==(ROOT/'site/media/3DLab-Godot.zip').read_bytes()
    assert not errors, errors
    print('Interrupted audio cannot qualify. No external requests or page errors.',flush=True)


if __name__=='__main__':
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM'),
            args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        print('Chromium',browser.version,flush=True)
        check(browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True))
        browser.close()
