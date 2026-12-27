// A browser can report its active path. Only the operator can confirm hardware.
export function graphicsPath(api,renderer){
  if(api!=='WebGL 2')return 'software';
  return /swiftshader|llvmpipe|softpipe|swrast|lavapipe|software|microsoft basic render|\bwarp\b/i.test(renderer)
    ?'software':'unverified';
}

// Count two browser-dispatched touch pointers only after the simulation has sampled two
// distinct buttons together. Lost capture or cancellation invalidates the pair.
export class TouchTrial {
  pointers=new Map();
  armed=false;
  begin(scene){
    this.cancel();
    this.scene=scene;
    this.armed=true;
    this.result=null;
  }
  down(event,key){
    if(this.armed&&event.pointerType==='touch'&&event.isTrusted)this.pointers.set(event.pointerId,key);
  }
  sample(){
    if(!this.armed||this.pair||this.pointers.size<2)return;
    const keys=[...new Set(this.pointers.values())];
    if(keys.length>=2)this.pair=keys;
  }
  up(event){
    if(!this.pointers.delete(event.pointerId))return false;
    if(event.type!=='pointerup')this.pair=null;
    if(!this.pair||this.pointers.size)return false;
    this.result={scene:this.scene,actions:this.pair,released:true};
    this.cancel();
    return true;
  }
  cancel(){
    this.pointers.clear();
    this.pair=null;
    this.armed=false;
  }
}
