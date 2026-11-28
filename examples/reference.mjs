import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export const core=require('../dist/index.js');

/** Hand-authored reference fixture, not output from a trained model or an APK registry. */
export function reference(kind='warehouse'){
  if(!['warehouse','light-grid'].includes(kind))throw Error('REFERENCE_KIND_INVALID');
  const warehouse=kind==='warehouse';
  const layout=warehouse?{profile:core.WAREHOUSE_PROFILE,rows:['#####','# . #','# $ #','# @ #','#####'],moveBudget:8}:core.generateLightGrid('candidate-example','introductory');
  const actionIds=warehouse?[...core.WAREHOUSE_ACTIONS]:[...core.LIGHT_GRID_ACTIONS];
  const phases=id=>id==='restart'?['playing','paused','won','lost']:id==='resume'?['paused']:['playing'];
  const directional=id=>['up','down','left','right'].includes(id);
  const space=id=>directional(id)||id==='tap'?'board':'none';
  const slot=id=>id==='tap'?'board.surface':`control.${id}`;
  const input=id=>directional(id)?'directional':'tap';
  const atomId=`reference:${kind}`,kernelId=`reference.${kind}`,profileId=layout.profile;
  const request={protocol:core.INTERACTION_GAMEPLAY_PROTOCOL,requestId:`reference-${kind}`,randomSeed:'example-seed',surface:'feed',worldRole:'portable-activity',intent:`Reference ${kind}; no inference claimed.`,primaryAtomId:atomId,supportingAtomIds:[],topology:'layered',targetSessionSeconds:90,difficulty:'introductory',recentSemanticFingerprints:[]};
  const snapshot={id:'reference-snapshot-v1',runtimeVersion:'reference-node-v1',kernels:[{atomId,kernelId,version:'reference-v1',availability:'implemented',surfaces:['feed'],inputs:warehouse?['directional','tap']:['tap'],actionIds,eventIds:['state-snapshot'],profileIds:[profileId],compatibleKernelIds:[],topologies:['layered']}]};
  const text={};for(const id of actionIds){text[`control.${id}`]=id;text[`tutorial.${id}`]=`Use ${id}; see the reference runtime contract.`;}
  const policy={id:'reference-policy-v1',profiles:[{kernelId,version:'reference-v1',profileId,uiProfiles:['board'],requiredActionIds:actionIds,actions:actionIds.map(id=>({id,input:input(id),coordinateSpace:space(id),slots:[slot(id)],labelKeys:[`control.${id}`],enabledDuring:phases(id),completionEventIds:['state-snapshot'],instructionKeys:[`tutorial.${id}`]}))}],text,assets:[],rewardPolicyIds:['reference-no-rewards'],bridges:[]};
  const targetTotal=warehouse?1:layout.rows.join('').split('1').length-1;
  const variables=[{id:'remainingTargets',initial:targetTotal,minimum:0,maximum:36},{id:'targetTotal',initial:targetTotal,minimum:0,maximum:36},{id:'moves',initial:0,minimum:0,maximum:512},{id:'moveBudget',initial:layout.moveBudget,minimum:1,maximum:512}];
  const definition={protocol:core.INTERACTION_GAMEPLAY_PROTOCOL,definitionId:`definition-${kind}`,revision:1,requestId:request.requestId,randomSeed:request.randomSeed,capabilitySnapshotId:snapshot.id,generatorVersion:'reference-fixture-v1',kernels:[{instanceId:'main',atomId,kernelId,version:'reference-v1',profileId}],actions:actionIds.map(id=>({id,kernelInstanceId:'main',kernelActionId:id,input:input(id),labelKey:`control.${id}`,enabledDuring:phases(id),coordinateSpace:space(id)})),variables,rules:[],levels:[{id:'level-1',layoutSeed:'example-seed',generatorProfileId:profileId,objective:{kind:'compare',variableId:'remainingTargets',operator:'eq',value:0},failure:{kind:'compare',variableId:'moves',operator:'gte',value:layout.moveBudget},simultaneousOutcome:'win',restart:'level',introducedActionIds:actionIds}],ui:{profile:'board',respectSystemInsets:true,pauseOnModal:true,actionBindings:actionIds.map(id=>({actionId:id,slot:slot(id)})),visibleVariables:variables.map(v=>v.id),objectiveLevelId:'level-1',tutorial:actionIds.map(id=>({actionId:id,completionEventId:'state-snapshot',instructionKey:`tutorial.${id}`}))},assets:[],resourceBridges:[],settlement:{authority:'server',rewardPolicyId:'reference-no-rewards',continuation:'replay'}};
  const context={request,caller:{accountId:'reference-account',seedId:'reference-character',capabilitySnapshotId:snapshot.id,permittedSurfaces:['feed']},snapshot,policy,generatorVersion:'reference-fixture-v1'};
  return {kind,layout,definition,context,compiled:core.compilePlayMindGameplayDefinition(JSON.stringify(definition),context)};
}

export function observations(fixture,run){
  const remaining=fixture.kind==='warehouse'?run.position.crates.filter(c=>!run.goals.includes(c)).length:run.rows.join('').split('1').length-1;
  return {remainingTargets:remaining,targetTotal:fixture.definition.variables[1].initial,moves:fixture.kind==='warehouse'?run.position.moves:run.moves,moveBudget:fixture.layout.moveBudget};
}
