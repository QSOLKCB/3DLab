import * as T from 'three';

const position=node=>node.getWorldPosition(new T.Vector3());
function aim(parent,child,target){
  const origin=position(parent);
  const delta=new T.Quaternion().setFromUnitVectors(
    position(child).sub(origin).normalize(),target.clone().sub(origin).normalize());
  const basis=parent.parent.getWorldQuaternion(new T.Quaternion());
  parent.quaternion.premultiply(basis.clone().invert().multiply(delta).multiply(basis)).normalize();
}

// Two rigid links. Reject mirrored, stretched and zero-length chains.
// Solve from the displayed pose each time, never from the last slider result.
export function reach(tip,offset){
  const middle=tip.parent,root=middle.parent;
  for(let n=middle;n;n=n.parent){
    const {x,y,z}=n.scale;
    if(!(x>0&&Math.abs(x-y)<1e-5*x&&Math.abs(x-z)<1e-5*x))return;
  }
  const origin=position(root),elbow=position(middle).sub(origin),end=position(tip).sub(origin);
  const a=elbow.length(),b=end.distanceTo(elbow);
  if(!(a>1e-8&&b>1e-8))return;
  const goal=end.clone().addScaledVector(new T.Vector3(...offset),a+b);
  const distance=goal.length(),d=T.MathUtils.clamp(distance,Math.max(1e-9,Math.abs(a-b)),a+b);
  const axis=distance>0?goal.normalize():new T.Vector3(1,0,0);
  const bend=elbow.clone().addScaledVector(axis,-axis.dot(elbow));
  if(bend.lengthSq()<1e-16){
    bend.set(0,1,0);
    if(Math.abs(axis.y)>.9)bend.set(1,0,0);
    bend.addScaledVector(axis,-axis.dot(bend));
  }
  const along=(a*a-b*b+d*d)/(2*d);
  const next=origin.clone().addScaledVector(axis,along)
    .addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,a*a-along*along)));
  const saved=[root.quaternion.clone(),middle.quaternion.clone()];
  aim(root,middle,next);
  aim(middle,tip,origin.clone().addScaledVector(axis,d));
  return {limited:d!==distance,restore(){
    root.quaternion.copy(saved[0]);
    middle.quaternion.copy(saved[1]);
  }};
}
