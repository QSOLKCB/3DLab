// Rebuild the native game template and the default browser trace together.
import {initialMap} from '../site/src/sim.js';
import {gameRun,kitArchive,kitFiles,kitName} from '../site/src/game-kit.js';

const run=gameRun(initialMap),files=[];
for(const name of kitFiles.slice(0,-1)){
  const path=['LICENSE','NOTICE'].includes(name)?name:'game-kit/'+name;
  files.push(new Uint8Array(await Bun.file(path).arrayBuffer()));
}
const zip=kitArchive(files,run);
for(const [path,content] of [['game-kit/run.json',new Blob([JSON.stringify(run)+'\n'])],['site/media/'+kitName,zip]]){
  if(process.argv.includes('--check')){
    if(!Buffer.from(await content.arrayBuffer()).equals(Buffer.from(await Bun.file(path).arrayBuffer())))
      throw Error('Stale '+path+'. Run bun tools/game-kit.js');
  }else await Bun.write(path,content);
  console.log(path,content.size,'bytes');
}
