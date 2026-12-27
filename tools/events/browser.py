"""Replay the bundled Lua fixture inside a network-disabled Chromium worker."""
import base64
import json
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

dist=Path(__file__).resolve().parent/'node_modules/wasmoon/dist'
job=json.load(sys.stdin)
job['wasm']='data:application/octet-stream;base64,'+base64.b64encode((dist/'glue.wasm').read_bytes()).decode()
job['source']=(dist/'index.js').read_text()+'\n'+job['source']+'''
self.onmessage=async ({data})=>{
  try{
    const factory=new wasmoon.LuaFactory(data.wasm);
    self.postMessage(await replay(factory,data.script,data.rows));
  }catch(error){self.postMessage({error:String(error)});}
};
'''
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page=browser.new_page()
    page.context.set_offline(True)
    requests=[]
    page.context.on('request',lambda r:requests.append(r.url[:100]) if r.url.startswith(('http:','https:')) else None)
    events=page.evaluate("""({source,...data})=>new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
      const worker=new Worker(url);
      const timeout=setTimeout(()=>{worker.terminate();reject(Error('Event timeout'));},10000);
      worker.onmessage=e=>{
        clearTimeout(timeout);worker.terminate();URL.revokeObjectURL(url);
        if(e.data.error)reject(Error(e.data.error));else resolve(e.data);
      };
      worker.onerror=e=>reject(Error(e.message));
      worker.postMessage(data);
    })""",job)
    browser.close()
    assert not requests,requests
    print(json.dumps(events))
