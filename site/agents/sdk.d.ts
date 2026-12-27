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
export type Experiment = {
  id: '3DL-002', name: 'Copper Run', input: Track['format'], hz: 120, maxTicks: number,
  chassis: Chassis[], settings: Record<keyof Setup | 'lateral',[number,number]>, sweep: number[]
};
export type ErrorCode = 'VERSION' | 'REQUEST' | 'JSON' | 'SIZE' | 'TRACE' | 'PROJECT' |
  'TICKS' | 'LATERAL' | 'IO' | 'USAGE';
export type Response<C extends string,T> = {format:'3dlab.agent/1'} & (
  {ok:true, command:C, result:T} | {ok:false, error:{code:ErrorCode, message:string}});
export function list(): Response<'list',{experiments: Experiment[]}>;
export function validate(input: unknown): Response<'validate',
  {format:'3dlab.track/1',hz:120,ticks:number} | {format:'3dlab.project/1',scene:string}>;
export function replay(input: Track, options?: {ticks?:number, lateral?:number}): Response<'replay',Report>;
export function sweep(input: Track, options?: {ticks?:number, lateral?:number[]}): Response<'sweep',Report>;
export function compare(result: Report, from: number, to: number): {
  chassis:Chassis, finishTickDelta:number|null, averageKmhDelta:number,
  peakKmhDelta:number, saturatedTickDelta:number, addedMisses:number[], recovered:number[]
}[];
