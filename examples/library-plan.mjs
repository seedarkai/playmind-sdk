import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { listPlayMindLibrary, planPlayMindLibrarySelection, rankPlayMindLibraryMixes } = require('../dist/index.js');

const selection = {
  primaryCoreId: 'G15-01', supportingCoreIds: ['G14-01'],
  topology: 'economic-coupling', worldRole: 'persistent-business',
  randomSeed: 'existing-library-farm-kitchen', targetSessionSeconds: 120,
};
const catalogue = listPlayMindLibrary();
const plan = planPlayMindLibrarySelection(selection);
const ranking = rankPlayMindLibraryMixes({ ...selection, supportingCoreIds: [] }, 5);
console.log(JSON.stringify({
  familyCount: catalogue.familyCount, coreCount: catalogue.coreCount,
  referenceBindingCount: catalogue.referenceBindingCount,
  selection: plan.selected.map(core => ({ id: core.id, label: core.label, runtimeStatus: core.runtimeStatus })),
  variations: plan.extension.variations,
  resourceSuggestions: plan.mix.pairs.flatMap(pair => pair.resourceSuggestions),
  execution: plan.execution,
  rankedDesigns: ranking.proposals.map(proposal => ({ id: proposal.core.id, label: proposal.core.label,
    score: proposal.evaluation.score.confidenceAdjustedScore, blockers: proposal.evaluation.score.hardGateFailures })),
  modelInvoked: false, gameplayExecuted: false, publication: 'blocked',
}, null, 2));
