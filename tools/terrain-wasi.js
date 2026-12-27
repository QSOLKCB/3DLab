// Minimal WASI Preview 1 host for the trusted terrain-probe command only.
// No filesystem, network or environment. Unexpected calls fail the test.
export async function runProbe(bytes){
  const module=await WebAssembly.compile(bytes);
  let memory,stdout='',stderr='';
  const view=()=>new DataView(memory.buffer);
  function empty(count,length){
    view().setUint32(count,0,true);view().setUint32(length,0,true);return 0;
  }
  const exit={};
  const wasi={
    args_sizes_get:empty,environ_sizes_get:empty,args_get:()=>0,environ_get:()=>0,
    fd_prestat_get:()=>8,
    proc_exit(code){if(code)throw Error('Probe exit '+code);throw exit;},
    random_get(ptr,size){crypto.getRandomValues(new Uint8Array(memory.buffer,ptr,size));return 0;},
    fd_fdstat_get(fd,ptr){
      if(fd>2)return 8;
      new Uint8Array(memory.buffer,ptr,24).fill(0);view().setUint8(ptr,4); // Captured output, no terminal colours.
      return 0;
    },
    fd_write(fd,ptr,count,written){
      if(fd!==1&&fd!==2)return 8;
      const v=view();
      let total=0;
      for(let i=0;i<count;i++,ptr+=8){
        const start=v.getUint32(ptr,true),n=v.getUint32(ptr+4,true);
        const text=new TextDecoder().decode(new Uint8Array(memory.buffer,start,n));
        if(fd===1)stdout+=text;else stderr+=text;
        total+=n;
      }
      v.setUint32(written,total,true);
      return 0;
    }
  };
  for(const {name} of WebAssembly.Module.imports(module)){
    wasi[name]??=()=>{throw Error('Unexpected WASI call '+name);};
  }
  const instance=await WebAssembly.instantiate(module,{wasi_snapshot_preview1:wasi});
  memory=instance.exports.memory;
  try{instance.exports._start();}catch(e){if(e!==exit)throw e;}
  if(stderr)throw Error(stderr);
  return stdout;
}
