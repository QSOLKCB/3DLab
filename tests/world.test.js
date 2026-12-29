import {expect,test} from 'bun:test';
import {Level} from '../site/vendor/level.js';
import {initialMap} from '../site/src/sim.js';
import {project,readProject} from '../site/src/project.js';
import {brushes,paint,move,fill,history,segment,readWorld} from '../site/src/world.js';

const start={map:initialMap,world:[]};
test('walkable finishes, wall props and movement keep one collision grid',()=>{
  for(const [kind,[,,tile]] of Object.entries(brushes)){
    const state=paint(start,2,1,kind);
    expect(state.map.rows[1][2]).toBe(tile);
    expect(Level.blocked(tile,0,0)).toBe(tile==='#');
    expect(move(state,0,3,1)).toEqual(paint(start,3,1,kind));
    expect(()=>move(state,0,7,1)).toThrow();
    expect(paint(state,2,1,'.')).toEqual(start);
    const doc=project('editor',state.map,{},state.world);
    expect(readProject(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  }
  expect(project('editor',initialMap,{})).not.toHaveProperty('world');
});
test('one drag, one undo, bounded history and a new project boundary',()=>{
  const edits=history(start);
  edits.set(paint(edits.state,1,1,'moss'));
  for(const p of segment([1,1],[6,1]))edits.set(paint(edits.state,...p,'moss'),true);
  const painted=edits.state;
  expect(painted.world.length).toBe(6);
  edits.undo();expect(edits.state).toBe(start);
  edits.redo();expect(edits.state).toBe(painted);
  edits.undo();edits.set(paint(start,1,1,'crate'));
  expect(edits.canRedo).toBe(false);
  for(let i=0;i<100;i++)edits.set(paint(edits.state,2,1,i%2?'slate':'moss'));
  for(let i=0;i<80;i++)edits.undo();
  expect(edits.canUndo).toBe(false);
  edits.reset(start);expect(edits.canRedo).toBe(false);
});
test('reject mismatches and enforce budget even on the largest grid',()=>{
  let state={map:{rows:Array(32).fill('.'.repeat(48))},world:[]};
  for(let i=0;i<256;i++)state=paint(state,1+i%40,1+Math.floor(i/40),'moss');
  expect(()=>paint(state,1,20,'moss')).toThrow();
  expect(move(state,1,1,20).world.length).toBe(256);
  for(const invalid of [[0,1,'moss'],[1,1,'pine'],[1,1,'constructor'],[NaN,1,'moss'],[1,1,null]])
    expect(()=>readWorld(state.map.rows,[invalid])).toThrow();
});
test('1,000 reproducible edits keep unique compatible placements and leave the border sealed',()=>{
  let state=start,seed=1983;
  function pick(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/2**32);}
  const tools=[...Object.keys(brushes),...Level.tiles];
  for(let i=0;i<1000;i++){
    state=paint(state,pick(15),pick(11),tools[pick(tools.length)]);
    expect(readWorld(state.map.rows,state.world)).toEqual(state.world);
    expect(state.map.rows.every(row=>row[0]==='#'&&row.at(-1)==='#')).toBe(true);
  }
});
test('connected fill stops at boundaries and leaves an oversized patch untouched',()=>{
  const state={map:{rows:['#######','#..#..#','#.S#E.#','#######']},world:[]};
  const patch=fill(state,1,1,'moss');
  expect(patch.world).toEqual([[1,1,'moss'],[2,1,'moss'],[1,2,'moss']]);
  expect(fill(patch,1,1,'.')).toEqual(state);
  const big={map:{rows:['#'.repeat(48),...Array(8).fill('#'+'.'.repeat(46)+'#'),'#'.repeat(48)]},world:[]};
  expect(()=>fill(big,1,1,'slate')).toThrow();
  expect(big.world).toEqual([]);
});
