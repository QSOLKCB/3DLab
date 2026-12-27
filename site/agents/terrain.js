import {fresh} from '../src/sim.js';
import {width,stream,forest,inHorizon,validSeed} from '../src/terrain.js';
import {flyTo,routes,interval} from '../src/survey.js';

const aspect=764/451;
export function terrainInput(input){
  if(input?.format!=='3dlab.terrain/1'||!validSeed(input.seed)||!routes.includes(input.metres))return null;
  const {interval:step=interval,simulationHz=120,tileWidth=width,cells=24,residentTiles=49}=input;
  if(step!==interval||simulationHz!==120||tileWidth!==width||cells!==24||residentTiles!==49)return null;
  return {format:input.format,seed:input.seed,metres:input.metres};
}

// The fixed 3DL-003 camera looks down 4 m over 18 m. Test the same 185 m
// bounding spheres as Three.js against its six planes. No GPU is queried.
const tangent=Math.tan(26*Math.PI/180),tx=aspect*tangent,norm=Math.hypot(18,4);
function visible(dx,ds,y){
  if(!inHorizon(dx,ds))return false;
  const x=dx+width/2,dy=90-y-5,z=-ds-width/2-13;
  const depth=(-4*dy-18*z)/norm,up=(18*dy-4*z)/norm;
  return depth+185>=.4&&depth-185<=1800&&
    Math.abs(x)<=depth*tx+185*Math.hypot(tx,1)&&
    Math.abs(up)<=depth*tangent+185*Math.hypot(tangent,1);
}
const fixed=n=>Number(n.toFixed(6));
export function surveyRoute({seed,metres}){
  const state=fresh('sky',undefined,{terrain:true});
  const field=stream(seed,t=>{t.triangles=t.index.length/3+5*forest(t,seed).length;});
  const samples=[];
  let verifiedMetres=0;
  for(let station=0;station<=metres;station+=interval){
    flyTo(state,seed,station);
    const [x,y]=state.plane.position,s=state.s;
    field.move(x,s);
    // Five Kite primitives plus the horizon plane. WebGL also submits the sky.
    let calls=6,triangles=4436+2;
    for(const t of field.tiles.values()){
      if(visible(t.x*width-x,t.s*width-s,y)){calls++;triangles+=t.triangles;}
    }
    const {generated,retired,edges,pairs,mismatches,maxGap,maxNormal,maxColor}=field.stats;
    if(!mismatches)verifiedMetres=station;
    samples.push({station,tick:state.tick,x:fixed(x),y:fixed(y),forward:fixed(s),
      tileX:Math.floor(x/width),tileS:Math.floor(s/width),generated,retired,edges,pairs,
      mismatches,maxGap,maxNormal,maxColor,softwareCalls:calls,softwareTriangles:triangles,
      webgl2Calls:calls+1,webgl2Triangles:triangles+1520});
  }
  return {seed,metres,interval,simulationHz:120,residentTiles:field.tiles.size,
    model:'3DL-003/764x451',samples,summary:{...field.stats,verifiedMetres,ticks:state.tick}};
}
