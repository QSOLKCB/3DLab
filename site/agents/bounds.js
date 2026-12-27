// Rest-pose bounds from the decoded accessors. The studio separately evaluates
// its loaded Three.js graph with Box3.setFromObject(scene, true).
import {round} from '../src/surface.js';

const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function local({matrix,rotation=[0,0,0,1],translation=[0,0,0],scale=[1,1,1]}){
  if(matrix)return [...matrix.slice(0,15),1];
  const [x,y,z,w]=rotation;
  const cols=[[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y),0],
    [2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),0],
    [2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y),0]];
  return [...cols.flatMap((c,i)=>c.map(n=>n*scale[i])),...translation,1];
}
function mul(a,b){
  const result=new Array(16).fill(0);
  for(let i=0;i<16;i++)for(let k=0;k<4;k++)result[i]+=a[(i%4)+k*4]*b[(i&12)+k];
  if(!result.every(Number.isFinite))throw Error('Non-finite transform.');
  return result;
}
const axis=(m,k,x,y,z)=>m[k]*x+m[4+k]*y+m[8+k]*z+m[12+k];

export function measure(doc,stats){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],world=[];
  function visit(id,parent){
    const node=doc.nodes[id];
    world[id]=mul(parent,local(node));
    for(const child of node.children??[])visit(child,world[id]);
  }
  for(const root of doc.scenes[0].nodes)visit(root,identity);
  for(const [id,node] of doc.nodes.entries()){
    if(!world[id]||node.mesh===undefined)continue;
    const mesh=doc.meshes[node.mesh],skin=doc.skins?.[node.skin];
    const inverse=stats[skin?.inverseBindMatrices]?.values;
    const bones=skin?.joints.map((j,k)=>mul(world[j],inverse?.subarray(k*16,k*16+16)??identity));
    for(const part of mesh.primitives){
      const attr=part.attributes,positions=stats[attr.POSITION].values;
      const joints=stats[attr.JOINTS_0]?.values,weights=stats[attr.WEIGHTS_0]?.values;
      const morphs=(node.weights??mesh.weights??[]).map((weight,i)=>[weight,stats[part.targets[i].POSITION]?.values]);
      for(let start=0;start<positions.length;start+=3){
        let x=positions[start],y=positions[start+1],z=positions[start+2];
        for(const [w,delta] of morphs)if(delta){
          x+=w*delta[start];y+=w*delta[start+1];z+=w*delta[start+2];
        }
        const j=start/3*4;
        const total=bones?weights[j]+weights[j+1]+weights[j+2]+weights[j+3]:0;
        for(let k=0;k<3;k++){
          let value=0;
          if(bones){
            for(let h=0;h<4;h++){
              const w=total?Math.fround(weights[j+h]/total):Number(h===0);
              if(w)value+=axis(bones[joints[j+h]],k,x,y,z)*w;
            }
          }else value=axis(world[id],k,x,y,z);
          min[k]=Math.min(min[k],value);max[k]=Math.max(max[k],value);
        }
      }
    }
  }
  const size=max.map((m,i)=>m-min[i]),length=Math.sqrt(size.reduce((v,x)=>v+x*x,0));
  if(!Number.isFinite(length)||length<1e-7)throw Error('Empty or unbounded mesh.');
  return {min:min.map(round),max:max.map(round),size:size.map(round)};
}
