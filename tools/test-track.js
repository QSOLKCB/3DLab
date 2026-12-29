// bun tools/test-track.js [Copper-Run.json | --all]
import {referenceTrace,testInput} from '../site/src/test-track.js';
import {referenceRuns,sweepCSV,sweepRuns} from '../site/src/track-sweep.js';

export const sweep=input=>sweepCSV(sweepRuns(input));

if(import.meta.main){
  const file=process.argv[2];
  if(file==='--all')process.stdout.write(sweepCSV(referenceRuns(),true));
  else process.stdout.write(sweep(file?await Bun.file(file).json():testInput(referenceTrace())));
}
