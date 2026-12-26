// 3DLab: extracted the force kernel, using VANILLAJS clamp.
import {clamp} from './modules/math/index.js';
  function tyreGrip({longitudinal,lateral,load,mu}) {
    const limit=mu*load;
    const request=Math.hypot(longitudinal,lateral);
    const scale=request>limit ? limit/request : 1;
    // Independent clamps model a common mistake when combining two axes.
    const boxX=clamp(longitudinal,-limit,limit), boxY=clamp(lateral,-limit,limit);
    return {limit,request,scale,fx:longitudinal*scale,fy:lateral*scale,
      delivered:request*scale,boxX,boxY,independent:Math.hypot(boxX,boxY)};
  }
export {tyreGrip};
