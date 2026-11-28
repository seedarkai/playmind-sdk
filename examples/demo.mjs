import {core,reference,observations} from './reference.mjs';
const results=[];
for(const kind of ['warehouse','light-grid']){
  const f=reference(kind);
  let run;
  if(kind==='warehouse'){run=core.createWarehouseRun(f.layout);run=core.applyWarehouseAction(run,'up').run;}
  else {run=core.createLightGridRun(f.layout);for(const cell of core.solveLightGrid(run.rows))run=core.applyLightGridAction(run,{kind:'tap',row:Math.floor(cell/run.rows[0].length),column:cell%run.rows[0].length});}
  const ui=core.projectPlayMindGameplayUi(f.compiled,observations(f,run),run.phase);
  if(run.phase!=='won'||ui.outcome!=='won')throw Error('REFERENCE_DEMO_FAILED');
  results.push({kind,phase:run.phase,definitionDigest:f.compiled.definitionDigest,uiOutcome:ui.outcome,rewardsGranted:ui.settlement.rewardsGranted});
}
console.log(JSON.stringify({status:'reference-demo-completed',provider:'hand-authored-fixtures-and-procedural-layouts',neuralInference:false,results},null,2));
