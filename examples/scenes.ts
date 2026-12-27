// Run with Bun from a checkout. The SDK also works in the single-file browser build.
import {terrain, lighting, validate} from '../site/agents/sdk.js';

const flight = terrain({format:'3dlab.terrain/1', seed:1983, metres:20000});
if (!flight.ok) throw new Error(flight.error.message);
const input = {format:'3dl-lighting/1', view:'chase', selectedSize:256} as const;
const check = validate(input);
if (!check.ok) throw new Error(check.error.message);
const light = await lighting(input);
if (!light.ok) throw new Error(light.error.message);
console.log(JSON.stringify({
  flight:flight.result.summary,
  shadows:light.result.measurements.find(row=>row.size===input.selectedSize)
}));
