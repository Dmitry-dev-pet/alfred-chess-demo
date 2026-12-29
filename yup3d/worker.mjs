// The way of the hand is worked out here, aside, so that the picture does not stop.
import {Planner} from './plan.mjs';
let planner = null;
onmessage = ({data}) => {
  if (data.data) { planner = new Planner(data.data); postMessage({ready: true}); return; }
  try { postMessage({id: data.id, plan: planner.plan(data.pieces, data.carries, data.options)}); } catch (error) { postMessage({id: data.id, error: String(error?.stack || error)}); }
};
