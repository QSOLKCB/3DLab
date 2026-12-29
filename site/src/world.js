// Presentation follows the compiled collision grid. Every solid occupies
// one wall cell, including its base, even when its crown is narrower.
export const brushes={
  moss:['Moss','#72bc83','.','Ground'],
  slate:['Slate','#7582b5','.','Ground'],
  crate:['Cargo','#cc885c','#','Structures'],
  pine:['Pine','#35bc9b','#','Vegetation'],
  amber:['Amber','#ffc066','#','Beacons'],
  cyan:['Cyan','#6dddf1','#','Beacons']
};
export const limit=256;
export function readWorld(rows,world){
  const fail=()=>{throw Error('Invalid world layer · check cells, collisions and the 256 placement limit.');};
  if(!Array.isArray(world)||world.length>limit)fail();
  const seen=new Set();
  return world.map(item=>{
    if(!Array.isArray(item)||item.length!==3)fail();
    const [x,y,kind]=item,key=y*48+x;
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<1||y<1||x>=rows[0].length-1||y>=rows.length-1||
       typeof kind!=='string'||!Object.hasOwn(brushes,kind)||rows[y][x]!==brushes[kind][2]||seen.has(key))fail();
    seen.add(key);
    return [x,y,kind];
  });
}

export function paint(state,x,y,pen){
  const {map,world}=state;
  if(x<1||y<1||x>=map.rows[0].length-1||y>=map.rows.length-1)return state;
  const brush=brushes[pen],tile=brush?brush[2]:pen;
  const at=world.findIndex(([u,v])=>u===x&&v===y);
  if(map.rows[y][x]===tile&&(brush?world[at]?.[2]===pen:at<0))return state;
  if(brush&&at<0&&world.length>=limit)throw Error('256 placements · remove one first');
  const rows=map.rows.map(row=>'abSE'.includes(tile)?row.replace(tile,'.'):row);
  rows[y]=rows[y].slice(0,x)+tile+rows[y].slice(x+1);
  const next=world.filter((_,i)=>i!==at);
  if(brush)next.push([x,y,pen]);
  return {map:{...map,rows},world:next};
}

export function move(state,index,x,y){
  const item=state.world[index];
  if(!item||state.map.rows[y]?.[x]!=='.'||state.world.some(([u,v])=>u===x&&v===y))
    throw Error('Choose an empty floor cell');
  return paint(paint(state,item[0],item[1],'.'),x,y,item[2]);
}

// Fill gaps between coalesced pointer events, including steep lines.
export function* segment([x,y],[u,v]){
  const n=Math.max(Math.abs(u-x),Math.abs(v-y));
  for(let i=1;i<=n;i++)yield [Math.round(x+(u-x)*i/n),Math.round(y+(v-y)*i/n)];
}

export function history(initial){
  const past=[],future=[];
  let state=initial;
  return {
    get state(){return state;},
    get canUndo(){return !!past.length;},
    get canRedo(){return !!future.length;},
    reset(next){state=next;past.length=future.length=0;},
    set(next,extend=false){
      if(next===state)return;
      if(!extend)past.push(state);
      if(past.length>80)past.shift();
      state=next;future.length=0;
    },
    undo(){if(past.length){future.push(state);state=past.pop();}},
    redo(){if(future.length){past.push(state);state=future.pop();}}
  };
}

// Flood the connected patch of one floor finish. Work on a new list so a
// large fill either fits the budget in full or leaves the old state intact.
export function fill(state,x,y,kind){
  const rows=state.map.rows,w=rows[0].length;
  if(rows[y]?.[x]!=='.'||!['moss','slate','.'].includes(kind))
    throw Error('Fill needs floor, moss or slate');
  const byCell=new Map(state.world.map(([u,v,k])=>[v*w+u,k]));
  const start=y*w+x,source=byCell.get(start)??'.';
  if(kind===source)return state;
  const patch=new Set([start]);
  for(const i of patch){
    for(const j of [i-1,i+1,i-w,i+w]){
      if(rows[Math.floor(j/w)]?.[j%w]==='.'&&(byCell.get(j)??'.')===source)patch.add(j);
    }
  }
  const world=state.world.filter(([u,v])=>!patch.has(v*w+u));
  if(kind!=='.'){
    if(world.length+patch.size>limit)throw Error('Fill exceeds 256 placements · use a smaller patch');
    for(const i of patch)world.push([i%w,Math.floor(i/w),kind]);
  }
  return {map:state.map,world};
}
