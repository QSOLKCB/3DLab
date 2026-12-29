export type Chassis = 'Jackal' | 'Mako' | 'Rampart';
export type Setup = {power: number, mass: number, grip: number};
export type Track = {
  format: '3dlab.track/1', hz: 120, lateral: number, setup: Setup,
  trace: [ticks: number, pedal: number, steering: number, drift: boolean][]
};
export type Run = {
  chassis: Chassis, lateral: number, ticks: number, finishSeconds: number | null,
  metres: number, averageKmh: number, peakKmh: number, saturatedTicks: number,
  saturatedPct: number, barrierTicks: number, missed: number, unreached: number,
  missedGates: number[]
};
export type Report = {hz: 120, ticks: number, setup: Setup, runs: Run[]};
export type Terrain = {
  format: '3dlab.terrain/1', seed: number, metres: 1000 | 5000 | 20000 | 100000
};
export type TerrainStats = {
  generated:number, retired:number, edges:number, pairs:number, mismatches:number,
  maxGap:number, maxNormal:number, maxColor:number
};
export type Survey = {
  seed:number, metres:Terrain['metres'], interval:40, simulationHz:120, residentTiles:49,
  model:'3DL-003/764x451',
  samples:(TerrainStats & {
    station:number, tick:number, tileX:number, tileS:number, x:number, y:number, forward:number,
    softwareCalls:number, softwareTriangles:number, webgl2Calls:number, webgl2Triangles:number
  })[],
  summary:TerrainStats & {
    verifiedMetres:number, ticks:number,
    firstFault:null | {metres:number, tile:[number,number], neighbour:[number,number],
      gap:number, normal:number, color:number, first:number}
  }
};
export type Size = 1024 | 512 | 256 | 128 | 0;
export type Lighting = {
  format:'3dl-lighting/1', view:'chase' | 'overhead' | 'kerb',
  selectedSize?:Size, baked?:boolean, contacts?:boolean
};
export type Measurement = {
  size:Size, depthTexels:number, depthBytes:number, bakeBytes:number, contactSteps:0 | 16,
  overlap:number, edgePixels:number, recall:number, precision:number, edgeF1:number
};
export type Capture = Required<Lighting> & {
  renderer:'software', width:960, height:540, scene:string, tick:480, hz:120, metres:number,
  camera:{world:number[], projection:number[]},
  light:{time:string, sun:number, fill:number, haze:number, direction:number[]},
  splits:number[], edgeThreshold:51, edgeTolerancePx:1, referenceSize:1024, contactSamples:number,
  measurements:Measurement[], isolated:Record<'cascades' | 'baked' | 'contacts' | 'unshadowed',Measurement>
};
export type Experiment = {
  id: '3DL-002', name: 'Copper Run', input: Track['format'], hz: 120, maxTicks: number,
  chassis: Chassis[], settings: Record<keyof Setup | 'lateral',[number,number]>, sweep: number[]
} | {
  id:'3DL-003', name:'Terrain', input:Terrain['format'], routes:Terrain['metres'][], interval:40, seed:[0,4294967295]
} | {
  id:'3DL-004', name:'Lighting', input:Lighting['format'], views:Lighting['view'][], sizes:Size[], tick:480
};
export type BinaryInput = ArrayBuffer | Uint8Array | Blob;
export type Vec3 = [number,number,number];
export type RGBA = [number,number,number,number];
export type TextureBinding = {
  index:number, image:number, texCoord:number, offset:[number,number], scale:[number,number],
  rotation:number, wrapS:number, wrapT:number, magFilter:number, minFilter:number, srgb:boolean
};
export type MaterialInfo = {
  index:number|null, name:string, unlit:boolean, doubleSided:boolean, alphaMode:'OPAQUE'|'MASK'|'BLEND',
  alphaCutoff:number, baseColorFactor:RGBA, metallicFactor:number, roughnessFactor:number,
  normalScale:number, occlusionStrength:number, emissiveFactor:Vec3, emissiveStrength:number,
  maps:Partial<Record<'baseColorTexture'|'metallicRoughnessTexture'|'normalTexture'|'occlusionTexture'|'emissiveTexture',TextureBinding>>,
  sample:{baseColor:RGBA, discard:boolean,
    lit:null|{metallic:number,roughness:number,occlusion:number,normal:Vec3,emissive:Vec3}}
};
export type ModelInfo = {
  bounds:{min:Vec3,max:Vec3,size:Vec3},
  images:{mimeType:'image/png'|'image/jpeg',width:number,height:number,rgbaSHA256:string}[],
  materials:MaterialInfo[],
  vertices:number, triangles:number, skins:number, clips:number, morphs:number, draco:boolean, meshopt:boolean
};
export type GLBReport = {format:'glb/2', size:number, sha256:string, info:ModelInfo};
export type PortableReport = {
  format:'3dlab.portable/1', scene:string, projectSHA256:string, selected:number|null, showModel:boolean,
  modelBytes:number, vertices:number, triangles:number,
  models:{
    name:string, path:string, size:number, sha256:string, info:ModelInfo,
    pose:null | {clip:number, time:number, rate:0.25|0.5|1|2, weights:number[], blend?:{clip:number, weight:number}}
  }[]
};
export type ErrorCode = 'GLB' | 'PORTABLE' | 'VERSION' | 'REQUEST' | 'JSON' | 'SIZE' | 'TRACE' | 'PROJECT' | 'TERRAIN' | 'LIGHTING' |
  'TICKS' | 'LATERAL' | 'IO' | 'USAGE';
export type Response<C extends string,T> = {format:'3dlab.agent/1'} & (
  {ok:true, command:C, result:T} | {ok:false, error:{code:ErrorCode, message:string}});
export function list(): Response<'list',{experiments: Experiment[]}>;
export function validateBinary(input: BinaryInput, kind?: 'zip'|'glb'): Promise<Response<'validate',GLBReport|PortableReport>>;
export function validate(input: BinaryInput): Promise<Response<'validate',GLBReport|PortableReport>>;
export function validate(input: unknown): Response<'validate',
  {format:'3dlab.track/1',hz:120,ticks:number} | {format:'3dlab.project/1',scene:string} |
  Terrain | Required<Lighting>>;
export function terrain(input:Terrain): Response<'terrain',Survey>;
export function lighting(input:Lighting): Promise<Response<'lighting',Capture>>;
export function replay(input: Track, options?: {ticks?:number, lateral?:number}): Response<'replay',Report>;
export function sweep(input: Track, options?: {ticks?:number, lateral?:number[]}): Response<'sweep',Report>;
export function compare(result: Report, from: number, to: number): {
  chassis:Chassis, finishTickDelta:number|null, averageKmhDelta:number,
  peakKmhDelta:number, saturatedTickDelta:number, addedMisses:number[], recovered:number[]
}[];

export type Inspection = {
  format:'3dlab.inspection/1', scene:'road'|'sky'|'range'|'flag'|'studio'|'editor',
  settings:{time:'Daylight'|'Sunset'|'Twilight',haze:number,shadow:boolean,wire:boolean,resolution:number},
  sky:{seed:number,terrain:boolean,detail:'reference'|'low'|'medium'|'high'},
  placements:Partial<Record<'moss'|'slate'|'crate'|'pine'|'amber'|'cyan',number>>,
  map:{width:number,height:number,steps:number,reachableCells:number,walkableCells:number,isolatedCells:number}
};
export type Job = {id:string,input:unknown} & (
  {command:'inspect'|'validate'|'terrain'|'lighting'} |
  {command:'replay',ticks?:number,lateral?:number} |
  {command:'sweep',ticks?:number,lateral?:number[]});
export type Plan = {format:'3dlab.batch/1',jobs:Job[]};
type JobResults = {
  inspect:Inspection,
  validate:Extract<ReturnType<typeof validate>,{ok:true}>['result'],
  terrain:Pick<Survey,'seed'|'metres'|'summary'> & {stations:number},
  lighting:Capture, replay:Report, sweep:Report
};
export type JobResult = {id:string} & (
  {ok:false,command:Job['command'],code:ErrorCode} |
  {[C in keyof JobResults]:{ok:true,command:C,result:JobResults[C]}}[keyof JobResults]);
export type BatchReport = {format:'3dlab.report/1',passed:number,failed:number,jobs:JobResult[]};
export function inspect(input:unknown): Response<'inspect',Inspection>;
export function batch(input:Plan): Promise<Response<'batch',BatchReport>>;
