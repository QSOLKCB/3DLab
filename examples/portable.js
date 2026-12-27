// Create a portable project from the original studio examples. This writes
// the ZIP bytes to stdout so callers can choose a file or pipe into validate.
import {packProject} from '../site/src/portable.js';

const file=path=>Bun.file(new URL('../site/'+path,import.meta.url));
const project=await file('agents/Project.json').json();
project.scene='studio';
const items=[];
for(const name of ['animation','skin','morph','draco','meshopt','kite']){
  const bytes=await file('media/'+name+'.glb').arrayBuffer();
  items.push({name,bytes});
}
items[0].pose={clip:1,time:.7,rate:.5,weights:[]};
items[1].pose={clip:0,time:.7,rate:1,weights:[]};
items[2].pose={clip:0,time:.7,rate:1,weights:[.61]};
await Bun.write(Bun.stdout,await packProject(project,items,2,true));
