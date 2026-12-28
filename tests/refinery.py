"""Offline terrain benchmark. Pass an older standalone file to repeat the control."""
import base64
import json
from pathlib import Path
import sys
from time import perf_counter
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'build/refinery'
OUT.mkdir(parents=True, exist_ok=True)
baseline = len(sys.argv)>1 and sys.argv[1].endswith('.html')
html = Path(sys.argv[1]).resolve() if baseline else ROOT/'build/3DLab.html'
script = (ROOT/'tests/refinery.js').read_text()

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--enable-unsafe-swiftshader','--use-angle=swiftshader',
                                      '--enable-precise-memory-info'])
    for cpu in (False, True):
        page = browser.new_page(viewport=dict(width=1100,height=730))
        errors = []
        page.on('pageerror',lambda e:errors.append(str(e)[:200]))
        page.context.set_offline(True)
        start = perf_counter()
        page.goto(html.as_uri()+'#terrain')
        page.locator('#runSurvey:enabled').wait_for()
        startup = (perf_counter()-start)*1000
        long_run = '--100km' in sys.argv
        levels = [('baseline',100)] if baseline else [('low',60),('medium',80),('high',100)]
        for detail,scale in ([('high',100)] if long_run else levels):
            result = page.evaluate(script,dict(cpu=cpu,detail=detail,resolution=scale,metres=100000 if long_run else 4000,stress=False))
            result.update(browser=browser.version,startupMs=startup)
            name = result['renderer']+'-'+detail
            if long_run:
                name += '-100km'
                last = result['frames'][-1]
                assert (last['tick'],last['generated'],last['pairs'])==(446360,4479,207350)
            (OUT/(name+'.json')).write_text(json.dumps(result)+'\n')
            for crossing in (False,True):
                rows = [f for f in result['frames'][1:] if f['crossing']==crossing]
                times = sorted(f['ms'] for f in rows)
                print(name,crossing,len(rows),[round(times[int((len(rows)-1)*q)],2) for q in (.5,.95,.99,1)],
                      sum(f['triangles'] for f in rows)//len(rows),flush=True)
        if not baseline and not long_run:
            for detail in ('reference','high'):
                captures = page.evaluate(script,dict(cpu=cpu,detail=detail,resolution=100,metres=0,stress=True))
                name = captures['renderer']+'-'+detail
                for pair in captures['transitions']:
                    path = OUT/f"{name}-{pair['label']}-{int(pair['shadow'])}.png"
                    path.write_bytes(base64.b64decode(pair.pop('png')))
                    if pair['changed']:
                        print(name,pair,flush=True)
                (OUT/(name+'-seams.json')).write_text(json.dumps(captures)+'\n')
                assert all(t['changed']==0 for t in captures['transitions'])
                for shadow in (0,1):
                    assert (OUT/f'{name}-inlet-{shadow}.png').read_bytes()==(OUT/f'{name}-return-{shadow}.png').read_bytes()
        assert not errors,errors
        page.close()
    browser.close()
