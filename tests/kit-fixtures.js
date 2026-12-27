import {initialMap} from '../site/src/sim.js';
import {gameRun} from '../site/src/game-kit.js';
import {seededRandom} from '../site/vendor/modules/math/index.js';

export function grid(name,...rows){
  const border='#'.repeat(rows[0].length+2);
  return {format:'le/1',name,rows:[border,...rows.map(s=>'#'+s+'#'),border]};
}
export const gates=grid('Interlocks','SaAA.bBE');
export const plan={format:'plan/1',name:'Relay hall',size:[9,5],rooms:[[1,1,7,3,'Hall']],
  links:[],marks:[[1,2,'S'],[2,2,'a'],[4,2,'A'],[7,2,'E'],[4,1,'~'],[4,3,'#']],
  survey:{minSteps:6,checkpoints:[[4,2]],optionalRooms:[[1,3,1,1]]}};
export const maze=grid('Sliding test','..~..A.E.','..#..#...','..#S.B.a.','.....#...','..b..#...');
export const failures=[
  grid('Unreachable','S#E'),grid('Missing key','SAE'),grid('Deadlock','SAaE'),
  grid('Duplicate','SaaE'),grid('No flag','S..'),grid('Hot floor','S~E'),
  grid('Unknown','S?E'),{...grid('Open','S.E'),rows:['##.##','#S.E#','#####']},
  {...initialMap,survey:{minSteps:35}},{...initialMap,survey:{checkpoints:[[1,1]]}},
  {...initialMap,survey:{optionalRooms:[[7,9,1,1]]}},
  {...initialMap,rooms:[[1,1,3,1,'Bay'],[2,1,3,1,'bay']]},
  {...initialMap,script:'invalid'}, {...initialMap,rows:['#'.repeat(49)]},null
];

// The last two command fields are jump held and yaw in radians.
const east=[110,1,0,false,false,0],north=[110,0,1,false,true,0];
export function probes(){
  return [
    gameRun(grid('Wall','S.E'),{},[north]),
    gameRun(grid('Lava','S~E','...'),{},[east]),
    gameRun(grid('A first','SAE','a##'),{},[east]),
    gameRun(grid('B first','SBE','b##'),{},[east]),
    gameRun(grid('Locked flag','SEa','...'),{},[east]),
    gameRun(grid('Slide','S..','..E'),{},[[110,1,1,false,true,0]]),
    gameRun(grid('Corner','S#.','.#.','..E'),{},[[90,1,-1,true,true,0]]),
    gameRun(maze,{walk:160,jump:160},[[250,1,1,true,true,.7],[30,0,0,false,false,0]]),
    gameRun(grid('Jump','S.E'),{jump:50},[[1,0,0,false,true,0],[50,0,0,false,false,0]]),
    gameRun(grid('After capture','S.E'),{},[[170,1,0,false,false,0],[170,-1,0,false,false,0],east])
  ];
}
export function* cases(){
  for(const map of [initialMap,gates,plan,maze,grid('No keys','S.E'),grid('B only','SbBE'),
    grid('Return through spawn','a.SA.E'),grid('A last','b.SBaAE')])yield gameRun(map);
  for(const speed of [60,99,101,160])yield gameRun(gates,{walk:speed});
  yield* probes();
  const rand=seededRandom(5005);
  for(let i=0;i<1000;i++){
    const controls=Array.from({length:7},()=>[1+Math.floor(rand()*98),Math.floor(rand()*3)-1,
      Math.floor(rand()*3)-1,rand()<.4,rand()<.3,[0,.35,-.77,1.2][Math.floor(rand()*4)]]);
    yield gameRun(maze,{walk:60+Math.floor(rand()*101),jump:50+Math.floor(rand()*111)},controls);
  }
}
