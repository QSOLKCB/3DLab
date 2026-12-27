// All marks use the same 24-unit grid.
const paths={
  wave:"M2 10v4m4-9v14m4-17v20m4-15v10m4-13v16m4-10v4",
  cube:'M12 2 3 7v10l9 5 9-5V7L12 2Zm0 20V12L3 7m9 5 9-5M7.5 4.5l9 5',
  layers:'m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  play:'M6 4v16l14-8Z',pause:'M6 4h4v16H6zM15 4h4v16h-4z',step:'M5 5v14l11-7ZM19 5v14',
  reset:'M3 4v6h6M3.5 10a8.5 8.5 0 1 1 .8 7',
  camera:'M2 8h5l2-3h6l2 3h5v12H2zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  car:'M3 17h18v-6l-2-1-2-5H7l-2 5-2 1zM5 10h14M3 9h2m14 0h2M6 14h2m8 0h2M5 17v3m14-3v3',
  plane:'M11 4a1 1 0 0 1 3 0l.5 5 7 5v2l-7-2v4l2 2v1l-4-1-4 1v-1l2-2v-4l-7 2v-2l7-5z',
  target:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 1v5m0 12v5M1 12h5m12 0h5m-9 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  flag:'M5 22V4q4-3 8 0t7 0v10q-4 3-8 0t-7 0',
  save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  volume:'M3 9v6h4l5 4V5L7 9zM16 8q4 4 0 8m3-11q7 7 0 14',
  mute:'M3 9v6h4l5 4V5L7 9zM16 9l6 6m0-6-6 6',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.3q-2 1-2 2.7m0 3v.1',
  sliders:'M3 5h3m4 0h11M3 12h11m4 0h3M3 19h4m4 0h10M10 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0m8 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m-7 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  down:'m6 9 6 6 6-6',x:'M5 5l14 14M5 19 19 5',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11 1.5 1.5M5 19l1.5-1.5m11-11L19 5',
  gauge:'M3 19a10 10 0 1 1 18 0H3Zm9-4 5-6m-5-4v2M5 12l2 1',
  monitor:'M2 4h20v13H2zM12 17v4m-5 0h10',
  mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 6v4'
};
export function icon(id){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="'+(['play','pause'].includes(id)?'currentColor':'none')+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>';
}
export const button=(id,label,symbol,text='',cls='')=>'<button id="'+id+'" class="'+cls+'" title="'+label+'" aria-label="'+label+'">'+icon(symbol)+text+'</button>';
