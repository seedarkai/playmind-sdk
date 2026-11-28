import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { generatePlayMindSlidingLayout, PlayMindSlidingSession, playMindSlidingUi } = require('../dist/index.js');
const layout = generatePlayMindSlidingLayout('seedark-G02-01-reference', 2, 'standard');
const session = new PlayMindSlidingSession(layout);
for (const direction of layout.solution) session.dispatch({ type: 'slide', direction });
console.log(JSON.stringify({ source: 'procedural-reference-not-neural', profile: layout.profile,
  snapshot: session.snapshot(), ui: playMindSlidingUi(session.snapshot()),
  nativeParityTested: false, modelInvoked: false, publication: 'blocked' }, null, 2));
