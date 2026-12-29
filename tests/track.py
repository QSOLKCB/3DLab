"""Exercise the actual Test track panel, file transfers and Copper Run capture."""
import csv
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def check(browser,url,offline,renderer):
    page=browser.new_page(viewport=dict(width=1280,height=800))
    page.set_default_timeout(15000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:140]))
    if offline:
        page.context.set_offline(True)
        page.on('request',lambda r:errors.append(r.url[:140]) if not r.url.startswith((url,'blob:','data:')) else None)
    if renderer=='software':
        page.add_init_script("""const ctx=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(type,...args){
            return type==='webgl2'?null:ctx.call(this,type,...args)
          };""")
    page.goto(url+'?track=1')
    el=page.locator
    el('#trackPanel').wait_for()
    assert el('#screen').get_attribute('data-renderer')==renderer

    def download(ext):
        with page.expect_download() as save:
            el('#track'+ext.upper()).click()
        assert save.value.suggested_filename=='Copper-Run.'+ext
        return save.value.path().read_bytes()

    def upload(data):
        el('#trackFile').set_input_files(dict(name='drive.json',mimeType='application/json',buffer=data))

    def set_slider(selector,value):
        el(selector).evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input"))}',value)

    assert el('#trackSource').input_value()=='reference'
    assert el('#trackSummary .miss').count()==8 and el('#trackSummary .hit').count()==22
    report=json.loads(download('json'))
    # Drive the browser SDK from this exact download, including the one-file import map.
    fixture=json.loads((ROOT/'site/agents/Copper-Run.json').read_bytes())
    for key in ('format','hz','lateral','trace','setup'):
        assert report[key]==fixture[key]
    module='lab/agents/sdk.js' if offline else './agents/sdk.js'
    agent=page.evaluate("""async ([path,input])=>{
        const {sweep}=await import(path);
        return sweep(input);
    }""",[module,report])
    assert agent['ok'] and agent['result']['ticks']==7200
    with (ROOT/'docs/test-track.csv').open() as stream:
        expected=list(csv.DictReader(stream))
    for run,row in zip(agent['result']['runs'],expected,strict=True):
        assert run['chassis']==row['chassis'] and run['lateral']==int(row['lateral_pct'])
        assert run['ticks']==int(row['ticks']) and run['saturatedTicks']==int(row['saturated_ticks'])
        assert run['averageKmh']==float(row['avg_kmh']) and run['peakKmh']==float(row['peak_kmh'])
        assert run['missedGates']==list(map(int,row['missed_gates'].split()))
    assert [s['ticks'] for s in report['runs']]==[3029,2870,3395]
    assert [s['saturatedTicks'] for s in report['stock']]==[505,887,209]
    assert sum(r[0] for r in report['trace'])==7200
    data=download('csv')
    rows=list(csv.DictReader(io.StringIO(data.decode())))
    assert len(rows)==sum(s['ticks'] for s in report['stock']+report['runs'])
    for group in ['stock','runs']:
        name='test' if group=='runs' else group
        for s in report[group]:
            lap=[r for r in rows if r['setup']==name and r['chassis']==s['chassis']]
            assert len(lap)==s['ticks'] and float(lap[-1]['distance_m'])==1000
            assert sum(int(r['saturated']) for r in lap)==s['saturatedTicks']
            assert [int(r['tick']) for r in lap if r['result']=='miss']==[g['tick'] for g in s['crossings'] if not g['hit']]

    for width in (320,390,740,741,850,891,1280):
        page.set_viewport_size(dict(width=width,height=768))
        assert el('#trackPanel').evaluate('e=>e.scrollWidth===e.clientWidth'),width
    plots=set()
    for mode in ('speed','road','use'):
        el('[data-chart='+mode+']').click()
        plots.add(el('#trackGraph').evaluate('e=>e.toDataURL()'))
    assert len(plots)==3
    el('#trackRate').select_option('4')
    el('#trackPlay').click()
    page.wait_for_function('()=>Number(document.querySelector("#trackSeek").value)>20')
    el('#trackPlay').click()
    assert el('#trackPlay').inner_text()=='Replay'
    set_slider('#trackSeek',1321)
    assert 'Drift' in el('#trackControls').inner_text()
    el('[data-grip="140"]').click()
    el('button.miss[data-run="2"][data-index="2"]').click()
    assert el('#trackSeek').input_value()=='1323'
    assert 'Rampart' in el('#trackGate').inner_text() and '2.83 m' in el('#trackGate').inner_text()
    el('[data-grip="100"]').click()
    assert el('#trackSeek').input_value()=='1324'
    assert el('.hit[aria-current]').inner_text()=='3'
    assert '11.033 s' in el('#trackGate').inner_text()
    stock=json.loads(download('json'))
    assert stock['runs']==stock['stock']==report['stock']
    # Track the same gate through the three references without resetting grip.
    for key in ('mako','rampart'):
        el('#trackSource').select_option(key)
        trial=json.loads(download('json'))
        assert trial['lateral']==100
        fixture=json.loads((ROOT/f'site/agents/{key.title()}.json').read_bytes())
        assert trial['trace']==fixture['trace']
        assert int(el('#trackSeek').input_value())==trial['runs'][2]['crossings'][2]['tick']
    el('#trackSweep summary').click()
    el('#sweepCar').select_option('Rampart')
    assert el('#sweepRows tr').count()==9
    with page.expect_download() as save:
        el('#sweepCSV').click()
    assert save.value.path().read_bytes()==(ROOT/'docs/physics.csv').read_bytes()
    el('#sweepRows [data-source=reference][data-lateral="140"]').click()
    assert el('#trackSeek').input_value()=='1323'
    assert el('.miss[aria-current]').inner_text()=='3'
    page.set_viewport_size(dict(width=320,height=768))
    assert el('#trackPanel').evaluate('e=>e.scrollWidth===e.clientWidth')
    page.set_viewport_size(dict(width=1280,height=800))
    el('#trackSweep summary').click()
    set_slider('#lateralGrip',77)
    assert el('#lateralValue').inner_text()=='77%'
    upload(b' '*(1048576+1))
    el('#trackError').wait_for()
    assert el('#lateralGrip').input_value()=='77'
    fake=dict(report,runs=[],stock=[])
    upload(json.dumps(fake).encode())
    el('#trackError').wait_for(state='hidden')
    assert el('#trackSource').input_value()=='file'
    assert json.loads(download('json'))==report
    upload(json.dumps(dict(report,trace=[[10801,1,0,False]])).encode())
    el('#trackError').wait_for()
    assert json.loads(download('json'))==report

    # One manual tick, then some keyboard driving. The panel pauses the live scene.
    el('#closeTrack').click()
    set_slider('[data-key=power]',124)
    page.keyboard.down('w')
    el('#step').click()
    el('#testTrack').click()
    page.keyboard.up('w')
    assert el('#trackSource').input_value()=='drive'
    short=json.loads(download('json'))
    assert short['trace']==[[1,1,0,False]]
    assert el('.trackGates button:disabled').count()==30
    assert all(s['finishSeconds'] is None and s['missed']==0 for s in short['runs'])
    el('#closeTrack').click()
    set_slider('[data-key=power]',87)
    el('#play').click()
    page.keyboard.down('w')
    page.keyboard.down('d')
    page.wait_for_function("()=>document.querySelector('#meters').innerText.match(/[1-9]\\d* km/)")
    el('#testTrack').click()
    page.keyboard.up('w')
    page.keyboard.up('d')
    captured=json.loads(download('json'))
    assert captured['setup']['power']==124 and any(r[1:]==[1,1,False] for r in captured['trace'])
    el('#trackSource').select_option('reference')
    el('#trackSource').select_option('drive')
    assert json.loads(download('json'))==captured
    el('#closeTrack').click()
    assert el('#play').inner_text()=='Resume'
    el('#restart').click()
    el('#step').click()
    el('#testTrack').click()
    reset=json.loads(download('json'))
    assert reset['setup']['power']==87 and reset['trace']==[[1,0,0,False]]
    assert not errors,errors
    print('Offline' if offline else 'HTTP',renderer,len(rows),'telemetry rows, capture and import passed',flush=True)
    page.close()
    return report,data


if __name__=='__main__':
    handler=partial(SimpleHTTPRequestHandler,directory=ROOT/'site')
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),
            args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            try:
                results=[check(browser,url,offline,renderer)
                    for url,offline in [(f'http://127.0.0.1:{server.server_port}/',False),
                                        ((ROOT/'build/3DLab.html').as_uri(),True)]
                    for renderer in ('webgl2','software')]
            finally:
                server.shutdown()
        assert all(result==results[0] for result in results)
        browser.close()
        print('Matching results across both editions and renderers.')
