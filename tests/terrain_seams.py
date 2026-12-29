"""Cross resident window boundaries while keeping the visible pose fixed."""
from pathlib import Path
import os

from native_gpu import launch_browser
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]

with sync_playwright() as p:
    browser=launch_browser(p)
    page=browser.new_page(viewport=dict(width=1280,height=850))
    page.context.set_offline(True)
    page.goto((ROOT/'build/3DLab.html').as_uri()+'#terrain')
    page.locator('#runSurvey:enabled').wait_for()
    page.on('console',lambda m:print(m.text) if m.text.startswith('Cold vs warm') else None)
    results=page.evaluate('''async hardware=>{
      const {createView,renderer}=await import("lab/src/view.js");
      const {fresh}=await import("lab/src/sim.js"),{opts}=await import("lab/src/project.js");
      const copy=document.createElement('canvas'),list=[];
      for(const cpu of [false,true]){
        const canvas=document.createElement("canvas");
        canvas.style="width:512px;height:288px;position:absolute;top:0;left:0;";
        document.body.append(canvas);
        const gl=renderer(canvas,cpu);
        const state=fresh("sky",undefined,{terrain:true});
        const view=await createView(gl,"sky",state,{...opts("sky"),terrain:true,shadow:false});
        function frame(x,y,s){
          state.plane.position=[x,y,-s];
          view.render(state,true);
          if(!gl.info.render.calls)throw Error('Empty frame');
          copy.width=canvas.width;copy.height=canvas.height;
          const ctx=copy.getContext("2d");
          ctx.drawImage(canvas,0,0);
          return ctx.getImageData(0,0,copy.width,copy.height).data;
        }
        if(hardware&&!cpu){
          // Measure startup separately. The desktop driver can change pixels
          // between identical draws even without replacing any tiles.
          const cold=frame(1-1e-10,82,192-1e-10),warm=frame(1-1e-10,82,192-1e-10);
          let count=0;
          for(let i=0;i<cold.length;i+=4){
            if([0,1,2].some(c=>Math.abs(cold[i+c]-warm[i+c])>8))count++;
          }
          console.log('Cold vs warm pixels over 8 at identical pose: '+count);
        }
        for(const [x,s,y] of [[1,192,82],[-24,576,50],[70,1920,120],[0,480,50],
                              [192,1088,130],[0,9984,89],[0,19968,84]]){
          const a=frame(x-1e-10,y,s-1e-10),before=view.terrain.stats.generated;
          const b=frame(x,y,s);
          if(before===view.terrain.stats.generated)throw Error('No tile transition');
          if(new Set(a).size<64)throw Error('Blank image');
          let max=0,changed=0;
          for(let i=0;i<a.length;i+=4){
            const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
            max=Math.max(max,d);
            if(d>8)changed++;
          }
          list.push([canvas.dataset.renderer,x,s,max,changed]);
        }
        view.dispose();canvas.remove();gl.dispose?.();
      }
      return list;
    }''',os.getenv('LAB_GPU')=='1')
    browser.close()
    assert len(results)==14 and {row[0] for row in results}=={'software','webgl2'}
    print('Renderer, east, forward, largest channel delta, pixels over 8',results)
    assert all(row[-1]==0 for row in results)
