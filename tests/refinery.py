"""Offline terrain benchmark. Pass an older standalone file to repeat the control."""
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
        for detail,scale in ([('baseline',100)] if baseline else [('low',60),('medium',80),('high',100)]):
            result = page.evaluate(script,dict(cpu=cpu,detail=detail,resolution=scale,metres=4000,stress=False))
            result.update(browser=browser.version,startupMs=startup)
            name = result['renderer']+'-'+detail
            (OUT/(name+'.json')).write_text(json.dumps(result)+'\n')
            for crossing in (False,True):
                rows = [f for f in result['frames'][1:] if f['crossing']==crossing]
                times = sorted(f['ms'] for f in rows)
                print(name,crossing,len(rows),[round(times[int((len(rows)-1)*q)],2) for q in (.5,.95,.99,1)],
                      sum(f['triangles'] for f in rows)//len(rows),flush=True)
        assert not errors,errors
        page.close()
    browser.close()
