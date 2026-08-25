// @ts-nocheck -- Node 22 strips test types; this pins an executable harness source contract.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../scripts/slice3a-live-smoke.mjs', import.meta.url), 'utf8');

test('Slice 3A smoke is headed system Chrome at exact 1600x900 DPR1 and keeps its own artifacts', () => {
  for (const token of [
    'const VIEWPORT = Object.freeze({ width: 1600, height: 900 })',
    'url: requireLocalUrl()',
    'process.env.ARDENT_URL',
    'headless: false',
    "'--use-angle=metal'",
    'browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })',
    'initialStorageState.cookies.length === 0',
    'initialStorageState.origins.length === 0',
    "output', 'playwright', 'slice3a-live-smoke'",
    "'00-fixture-intro-1600x900.png'",
    "'01-ward-ember-carried-1600x900.png'",
    "'02-beacon-placed-1600x900.png'",
    "'03-grounding-pulse-1600x900.png'",
    "'04-first-dawn-1600x900.png'",
    "session.send('Page.captureScreenshot'",
    'captureBeyondViewport: false',
    '/metal/i.test(String(report.browser.gpu.renderer))',
  ]) assert.ok(source.includes(token), `missing exact headed contract token ${token}`);
});

test('the only fixture authority is a disclosed matching legacy Cinder defeat before first load', () => {
  for (const token of [
    "classification: 'disclosed-legacy-cinder-defeat-preload'",
    "authority: 'context.addInitScript localStorage preload before first document only'",
    "const STATE_STORAGE_KEY = 'ardent-isle.slice-1.world-state'",
    "id: `encounter:${CINDER_ID}`",
    "definitionDigest: CINDER_DIGEST",
    'defeated: true',
    'defeatPositionX: -31.5',
    'defeatPositionY: 8',
    'defeatPositionZ: -28.5',
    'await context.addInitScript',
    "const FIXTURE_SESSION_MARKER = 'ardent-isle.slice3a-smoke-fixture-applied'",
    'sessionStorage.getItem(marker) === null',
    "sessionStorage.setItem(marker, '1')",
    "expectedMigration: 'one available Ward Ember in day; Watcher remains defeated'",
    "intro.archive.resourceState === 'available'",
    "intro.archive.cyclePhase === 'day'",
    'readPassiveStorageTruth()',
    'report.fixture.finalPersisted = await readPassiveStorageTruth()',
    'persisted.firstNightDefeated',
  ]) assert.ok(source.includes(token), `missing fixture disclosure token ${token}`);

  const addInitIndex = source.indexOf('await context.addInitScript');
  const gotoIndex = source.indexOf('await page.goto');
  assert.ok(addInitIndex >= 0 && addInitIndex < gotoIndex,
    'fixture preload must be installed before the first document navigation');
  assert.equal((source.match(/localStorage\.setItem\(/g) ?? []).length, 1,
    'fixture harness may write localStorage only once inside its preload');
});

test('all post-load collection, return, placement, and combat actions use production controls', () => {
  for (const token of [
    "page.locator('#enter-btn').click()",
    'await page.keyboard.down(key)',
    'await page.keyboard.up(key)',
    "keyDown('Space', 'outbound-retrieval-span-hold')",
    "keyUp('Space', 'outbound-retrieval-span-hold')",
    "pressProductionKey('KeyE', 'collect-ward-ember')",
    "keyDown('Space', 'return-retrieval-span-hold')",
    "keyUp('Space', 'return-retrieval-span-hold')",
    "pressProductionKey('KeyE', 'place-grounding-beacon')",
    "pressProductionKey('KeyJ', 'first-night-pulse-opening-primary')",
    'finishFirstNightWithProductionStrikes()',
    "pressProductionKey('KeyJ', `first-night-primary-to-${expectedHealth}`)",
    "inputAuthority: 'post-load production keyboard only'",
  ]) assert.ok(source.includes(token), `missing production action token ${token}`);

  const ardentCalls = [...source.matchAll(/__ARDENT__\.([A-Za-z]+)\s*\(/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(ardentCalls)].sort(), ['getInstrumentation', 'getState']);
  assert.doesNotMatch(source, /window\.advanceTime\s*\(/);
  assert.doesNotMatch(source, /__ARDENT__\.(?:teleport|startPlaying|runTraversal|resetMetrics)\s*\(/);
  assert.doesNotMatch(source, /dispatchEvent\s*\(\s*new (?:Event|KeyboardEvent)/);
  assert.doesNotMatch(source, /page\.evaluate\([\s\S]{0,160}(?:resourceState|beaconPlaced|cyclePhase)\s*=/);
});

test('the bounded route proves outbound and return traversal before home placement', () => {
  for (const token of [
    'const ROUTE_WAYPOINTS = Object.freeze([',
    'const COURT_APPROACH = Object.freeze([',
    'const HOME_APPROACH = Object.freeze([',
    'await navigateProductionPoints(ROUTE_WAYPOINTS',
    'await performOutboundTraversal()',
    'await navigateProductionPoints([...ROUTE_WAYPOINTS].reverse()',
    'await performReturnTraversal()',
    'candidate.selection?.anchorId === FAR_ANCHOR',
    'candidate.selection?.anchorId === RETURN_ANCHOR',
    "candidate.outcome.completionKind === 'traversal'",
    'report.route.crossingDelta >= 4',
  ]) assert.ok(source.includes(token), `missing route proof token ${token}`);
});

test('archive and First Night gates require conservation, pulse attribution, defeat, receipt, and budgets', () => {
  for (const token of [
    "state.archive.resourceState === 'carried'",
    "state.archive.resourceState === 'spent'",
    "state.archive.cyclePhase === 'dusk-arming'",
    "state.archive.cyclePhase === 'night'",
    'state.archive.pulse.active',
    "state.combat.phase === 'Staggered'",
    'state.combat.enemyHealth === 3',
    "state.combat.phase === 'Defeated'",
    "state.archive.cyclePhase === 'first-dawn'",
    'state.archive.phaseUpdate === 240',
    "ledger.status === 'completed'",
    "ledger.receipt?.classification === 'production-archive-loop'",
    'ledger.receipt.dawnSettlement.contiguousStableFrames === 30',
    "JSON.stringify(['reveal', 'collect', 'return', 'place', 'night', 'first-dawn'])",
    'observeArchiveReceipt(',
    'contiguousStableFrames: ledger.receipt?.dawnSettlement.contiguousStableFrames ?? null',
    'validatePulseReceiptEvidence(instrumentation)',
    "pulse.sourceId === 'archive-threshold:grounding-beacon'",
    "pulse.sourceDigest === 'archive-threshold-v1:7e16907b'",
    "pulse.targetId === 'archive-threshold:ash-prowler'",
    "next?.kind === 'enemy-phase-changed'",
    "next.to === 'Staggered'",
    "event.kind === 'encounter-reset'",
    'pulse.healthBefore === pulse.healthAfter',
    'samePoint(openingEnemy, struckEnemy)',
    'summarizeOrderedArchiveReceipt(instrumentation.archive.receipt)',
    'receipt.inputs.records.filter((input) => input.result === \'accepted\').length === 2',
    "action.kind === 'collect'",
    "action.kind === 'place'",
    'receipt.conservation.spentCount === 1',
    'receipt.issues.totalCount === 0',
    "gate('rolling-fps'",
    "gate('frame-p95-ms'",
    "gate('triangles-absolute'",
    "gate('interaction-query-p95-ms'",
    "gate('archive-loop-update-p95-ms'",
    "gate('encounter-update-p95-ms'",
    "gate('archive-receipt-completed'",
    "gate('archive-peak-triangles'",
    "gate('first-night-action-frames-over-25-ms'",
    "gate('first-night-peak-triangles'",
    "gate('first-night-target-query-p95-ms'",
    'maxGeometries:',
    'maxTextures:',
    'maxVisibleInstances:',
    'maxCollisionQueries:',
    'archiveLongTasks:',
    'receiptObserverCoverage:',
    'globalPerformanceLongTasks:',
    'streamingTransitions:',
    'const failed = report.gates.filter((item) => !item.passed)',
  ]) assert.ok(source.includes(token), `missing honest Slice 3A gate token ${token}`);
});

test('fixture scope and unexercised acceptance matrices stay explicit', () => {
  for (const token of [
    "scope: 'fixture-production-path-smoke-not-complete-slice-acceptance'",
    "id: 'clean-uninterrupted-full-loop'",
    "id: 'reload-matrix'",
    "id: 'physical-controller'",
    "id: 'exact-archive-action-window-frames-over-25'",
    "id: 'archive-receipt-global-browser-long-task-observers'",
    "? 'passed-with-open-gates'",
    ": 'passed'",
    "if (report.status === 'failed') process.exitCode = 1",
  ]) assert.ok(source.includes(token), `missing honest open-gate token ${token}`);

  assert.doesNotMatch(source, /report\.status\s*=\s*report\.failures\.length === 0 \? 'passed'/);
});

test('passive parity, storage, instrumentation, and browser errors remain disclosed', () => {
  for (const token of [
    'JSON.parse(window.render_game_to_text())',
    'JSON.stringify(direct) === JSON.stringify(rendered)',
    'window.__ARDENT__.getState()',
    'window.__ARDENT__.getInstrumentation()',
    'errors: {',
    'console: []',
    'page: []',
    'crash: []',
    'request: []',
    'http: []',
    'externalOrigin: []',
    "page.on('requestfailed'",
    "page.on('response'",
  ]) assert.ok(source.includes(token), `missing observability token ${token}`);
});
