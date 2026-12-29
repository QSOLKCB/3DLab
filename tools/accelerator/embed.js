// Run after build.sh with Rust 1.88.0, including on offline build CI.
const file='site/vendor/height.js';
const binary=await Bun.file('build/accelerator/rust.wasm').arrayBuffer();
const base64=Buffer.from(binary).toString('base64');
const source="// Generated from tools/accelerator/rust.rs and cli/src/terrain/kernel.rs.\n"+
  "export const heightModule='"+base64+"';\n";
if(Bun.argv.includes('--check')){
  if(source!==await Bun.file(file).text())throw Error('Embedded terrain kernel differs from the Rust build.');
}else await Bun.write(file,source);
console.log('Height module',binary.byteLength,'bytes',new Bun.CryptoHasher('sha256').update(binary).digest('hex'));
