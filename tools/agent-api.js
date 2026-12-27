// Default transport is one request on stdin. The optional listener is loopback only.
import {failure,handle,maxRequest} from '../site/agents/api.js';

async function read(stream){
  if(!stream)return failure('JSON','Missing request.');
  const bytes=new Uint8Array(maxRequest);
  let used=0;
  for await(const chunk of stream){
    if(used+chunk.length>bytes.length)return failure('SIZE','Request exceeds the byte limit.');
    bytes.set(chunk,used);
    used+=chunk.length;
  }
  return handle(bytes.subarray(0,used));
}

export function serve(port){
  return Bun.serve({
    hostname:'127.0.0.1',port,
    async fetch(req,server){
      if(req.headers.get('host')!=='127.0.0.1:'+server.port||req.headers.has('origin')){
        return Response.json(failure('REQUEST','Local clients only.'),{status:403});
      }
      if(req.method!=='POST'||new URL(req.url).pathname!=='/v1'){
        return Response.json(failure('REQUEST','Use POST /v1.'),{status:404});
      }
      if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'){
        return Response.json(failure('REQUEST','Use application/json.'),{status:415});
      }
      const reply=await read(req.body);
      return Response.json(reply,{status:reply.ok?200:reply.error.code==='SIZE'?413:400});
    },
    error(){return Response.json(failure('IO','Cannot read request.'),{status:400});}
  });
}

if(import.meta.main){
  const args=process.argv.slice(2);
  if(!args.length){
    const result=await read(Bun.stdin.stream());
    console.log(JSON.stringify(result));
    if(!result.ok)process.exitCode=2;
  }else if(args[0]==='--serve'&&args.length<=2&&/^\d{1,5}$/.test(args[1]??'0')&&Number(args[1]??0)<=65535){
    const server=serve(Number(args[1]??0));
    console.error('http://127.0.0.1:'+server.port+'/v1');
  }else{
    console.error(JSON.stringify(failure('USAGE','bun tools/agent-api.js [--serve [PORT]]')));
    process.exitCode=2;
  }
}
