// The way of the hand is worked out here, aside, so that the picture does not stop.
import {Planner} from './plan.mjs';
let given = null; const planners = {};
onmessage = ({data}) => {
  if (data.data) { given = data.data; planners.false = new Planner(given); postMessage({ready: true}); return; }
  try { postMessage({id: data.id, plan: (planners[!!data.plain] ??= new Planner(given, [], !!data.plain)).plan(data.pieces, data.carries, data.options)}); } catch (error) { postMessage({id: data.id, error: String(error?.stack || error)}); }
};
