"""Verify the actual observer UI, exported game and native rejection paths."""
import json
import os
from io import BytesIO
from zipfile import ZipFile
from subprocess import run
from playwright.sync_api import sync_playwright
from portable import ROOT, SOFTWARE, session, download

OUT = ROOT/'build/scripting'/('software' if SOFTWARE else 'webgl')
OUT.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p, session(p,(ROOT/'build/3DLab.html').as_uri(),True) as page:
    page.set_default_timeout(10000)
    el = page.locator
    el('#export').click()
    el('#gameKit').click()
    el('#triggers summary').click()
    page.evaluate("()=>{const b=document.querySelector('#runTriggers');b.click();b.click()}")
    assert 'cancelled' in el('#triggerStatus').inner_text()
    assert el('#saveTriggers').is_disabled() and el('#saveKit').is_enabled()
    el('#runTriggers').click()
    el('#saveTriggers:enabled').wait_for()
    assert el('#triggerLog button').count() == 9
    el('#triggerLog button').nth(3).click()
    assert el('#triggerTime').input_value() == '215'
    page.evaluate("document.querySelector('#triggers').scrollIntoView()")
    el('#triggers').screenshot(path=OUT/'floor.png')
    default = download(page,'saveTriggers')
    (OUT/'default.json').write_bytes(default)
    el('#triggerX').fill('999')
    el('#addTrigger').click()
    assert 'Invalid' in el('#triggerStatus').inner_text()
    assert download(page,'saveTriggers') == default
    # Spawn checkpoint and second overlapping zone.
    el('#triggerMap').evaluate("""c=>{
        const r=c.getBoundingClientRect();
        c.dispatchEvent(new MouseEvent('click',{clientX:r.left+r.width*.5,clientY:r.top+r.height*9.5/11}))
    }""")
    assert [el('#trigger'+k).input_value() for k in 'XZ'] == ['7','9']
    el('#addTrigger').click()
    assert el('#saveTriggers').is_disabled()
    el('#triggerKind').select_option('zone')
    el('#triggerW').fill('2')
    el('#addTrigger').click()
    el('#runTriggers').click()
    el('#saveTriggers:enabled').wait_for()
    edited = download(page,'saveTriggers')
    (OUT/'edited.json').write_bytes(edited)
    doc = json.loads(edited)
    assert doc['expected']['triggers'][:4] == [[0,'spawn',0,142],[0,'enter',1,142],
        [0,'checkpoint',3,142],[0,'enter',4,142]]
    page.set_viewport_size(dict(width=360,height=740))
    assert el('#kitPanel').evaluate('d=>d.scrollWidth===d.clientWidth')
    el('#runTriggers').click()
    el('#saveTriggers:enabled').wait_for()
    assert download(page,'saveTriggers') == edited
    el("#resetTriggers").click()
    broken=json.loads(edited)
    broken["expected"]["triggers"][3][0]+=1
    el("#triggerFile").set_input_files(dict(name="bad.json",mimeType="application/json",buffer=json.dumps(broken).encode()))
    page.wait_for_function("document.querySelector('#triggerStatus').innerText.includes('mismatch at event 4')")
    assert el("#triggerRules button").count()==2 and el("#saveTriggers").is_disabled()
    el("#triggerFile").set_input_files(OUT/"edited.json")
    page.wait_for_function("document.querySelector('#triggerStatus').innerText.startsWith('Matched')")
    el("#triggerFile").set_input_files(dict(name="bad.json",mimeType="application/json",buffer=json.dumps(broken).encode()))
    page.wait_for_function("document.querySelector('#triggerStatus').innerText.includes('Previous run retained')")
    assert download(page,'saveTriggers') == edited
    kit = download(page,'saveKit')
    with ZipFile(BytesIO(kit)) as z:
        assert z.read('Signal-Rush/run.json') == edited
        z.extractall(OUT)
    el('#export').click()
    el('#gameKit').click()
    assert el('#saveTriggers').is_disabled()
    assert download(page,'saveKit') == (ROOT/'site/media/3DLab-Game-Kit.zip').read_bytes()


def verify(data, message='PASS'):
    path = OUT/'test.json'
    path.write_text(json.dumps(data))
    result = run([os.getenv('GODOT','godot'),'--headless','--path',str(OUT/'Signal-Rush'),
                  '--','--verify',str(path)],capture_output=True,text=True,timeout=15)
    assert (result.returncode==0)==(message=='PASS') and message in result.stdout+result.stderr, result
    assert 'SCRIPT ERROR' not in result.stderr


verify(doc)
bad = json.loads(edited)
bad['expected']['triggers'][3][0] += 1
verify(bad,'run.triggers[3][0]')
for rules in [None, [[{},1,1,1,1]], [['zone',14,10,2,2]], [['checkpoint',1,1,2,1]],
              [['zone',0,0,1,1]]*17]:
    verify(dict(doc,script=dict(doc['script'],rules=rules)),'Invalid trigger')
verify(dict(doc,commands=doc['commands']*22),'tick limit')
overflow = dict(doc,script=dict(doc['script'],rules=[['zone',7,9,1,1]]*16),
                commands=[[86,0,1,False,False,0],[86,0,-1,False,False,0]]*65)
verify(overflow,'event budget exceeded')
verify(dict(doc,expected=dict(doc['expected'],triggers=[[]]*2049)),'Invalid trigger log')
print('Verified ordered triggers, seek, reset, replays and native limits',OUT.name)
