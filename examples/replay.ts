// TypeScript uses the SDK declarations. Run this example directly with Bun.
import {replay, sweep, compare, type Track} from '../site/agents/sdk.js';

const trace: Track = {
  format: '3dlab.track/1',
  hz: 120,
  lateral: 100,
  setup: {power: 100, grip: 110, mass: 100},
  trace: [[720, 1, 0, false], [120, 1, 0.35, false], [180, 0.4, 0, true]]
};
const prefix = replay(trace, {ticks: 480});
if (!prefix.ok) throw new Error(prefix.error.message);
const trial = sweep(trace, {lateral: [80, 120]});
if (!trial.ok) throw new Error(trial.error.message);
console.log(JSON.stringify({prefix: prefix.result, changes: compare(trial.result, 80, 120)}));
