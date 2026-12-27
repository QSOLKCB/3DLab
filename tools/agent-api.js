// Default transport is one request on stdin. The optional listener is loopback only.
import {failure,handle,maxRequest,maxArchive,binaryKind,validateBinary} from '../site/agents/api.js';

// Stdin can start with a split signature. Keep JSON on its original byte
// budget and never allocate the archive limit up front for a small request.
async function read(stream,type='auto'){
  if(!stream)return failure('JSON','Missing request.');
  const head=new Uint8Array(4),chunks=[];
  let used=0;
  for await(const chunk of stream){
    if(used<4)head.set(chunk.subarray(0,4-used),used);
    used+=chunk.length;
    if(type==='auto'&&used>=4)type=binaryKind(head)??'json';
    const limit=type==='zip'?maxArchive:type==='glb'?32*1024*1024:maxRequest;
    if(used>limit)return failure('SIZE',type==='json'?'Request exceeds the byte limit.':'Input exceeds its byte limit.');
    chunks.push(chunk.slice());
  }
  const blob=new Blob(chunks);
  if(type==='zip'||type==='glb')return validateBinary(blob,type);
  const bytes=new Uint8Array(await blob.arrayBuffer());
  if(type==='json'&&binaryKind(bytes))return failure('JSON','Use the binary content type.');
  return handle(bytes);
}

const media=new Map([['application/json','json'],['application/zip','zip'],['model/gltf-binary','glb']]);

export function serve(port){
  return Bun.serve({
    hostname:'127.0.0.1',port,maxRequestBodySize:maxArchive+1,
    async fetch(req,server){
      if(req.headers.get('host')!=='127.0.0.1:'+server.port||req.headers.has('origin')){
        return Response.json(failure('REQUEST','Local clients only.'),{status:403});
      }
      if(req.method!=='POST'||new URL(req.url).pathname!=='/v1'){
        return Response.json(failure('REQUEST','Use POST /v1.'),{status:404});
      }
      const type=media.get(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase());
      if(!type){
        return Response.json(failure('REQUEST','Use application/json, application/zip or model/gltf-binary.'),{status:415});
      }
      const reply=await read(req.body,type);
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
