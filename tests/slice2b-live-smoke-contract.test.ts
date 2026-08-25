// @ts-nocheck -- Node 22 strips test types; this pins an executable harness source contract.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../scripts/slice2b-live-smoke.mjs', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('Slice 2B smoke is a fresh headed system-Chrome 1600x900 DPR1 run against ARDENT_URL', () => {
  assert.equal(packageJson.scripts['acceptance:combat'], 'node scripts/slice2b-live-smoke.mjs');
  for (const token of [
    "const VIEWPORT = Object.freeze({ width: 1600, height: 900 })",
    'url: requireArdentUrl()',
    "process.env.ARDENT_URL",
    'headless: false',
    'executablePath: report.browser.executablePath',
    "'--use-angle=metal'",
    'await browser.newContext({',
    'deviceScaleFactor: 1',
    'freshContext: true',
    'initialStorageState.cookies.length === 0',
    'initialStorageState.origins.length === 0',
    "await openFreshSession('normal-fresh-load'",
    "output', 'playwright', 'slice2b-live-smoke'",
  ]) assert.ok(source.includes(token), `missing browser contract token ${token}`);
});

test('Slice 2B smoke enters through UI and uses only production keyboard authority', () => {
  for (const token of [
    "page.locator('.accessibility-panel > summary').click()",
    "page.locator('#toggle-grapple')",
    "page.locator('#enter-btn').click()",
    'await page.keyboard.down(key)',
    'await page.keyboard.up(key)',
    "pressProductionKey('KeyJ'",
    "keyDown('KeyK'",
    "keyUp('KeyK'",
    "pressProductionKey('Space'",
    "inputAuthority: 'production-keyboard-only'",
  ]) assert.ok(source.includes(token), `missing production input token ${token}`);

  const ardentCalls = [...source.matchAll(/__ARDENT__\.([A-Za-z]+)\s*\(/g)].map((match) => match[1]);
  assert.deepEqual(
    [...new Set(ardentCalls)].sort(),
    ['getCombatCoordination', 'getInstrumentation', 'getState'],
  );
  assert.doesNotMatch(source, /window\.advanceTime\s*\(/);
  assert.doesNotMatch(source, /__ARDENT__\.(?:teleport|startPlaying|runTraversal|resetMetrics)\s*\(/);
  assert.doesNotMatch(source, /dispatchEvent\s*\(\s*new (?:Event|KeyboardEvent)/);
  assert.doesNotMatch(source, /Input\.dispatch|Target\.activateTarget/);
});

test('ward interrupt capture is exact CDP PNG evidence correlated to passive rAF state', () => {
  for (const token of [
    "'capture-manifest.json'",
    "'03-ward-interrupt.png'",
    'await Promise.all(Object.values(artifacts).map((artifactPath) => rm(artifactPath, { force: true })))',
    'context.newCDPSession(page)',
    "session.on('Page.screencastFrame'",
    "session.send('Page.startScreencast'",
    "format: 'png'",
    'maxWidth: VIEWPORT.width',
    'maxHeight: VIEWPORT.height',
    'everyNthFrame: 1',
    "session.send('Page.screencastFrameAck'",
    "captureSession.session.send('Page.stopScreencast')",
    'requestAnimationFrame(sample)',
    'cancelAnimationFrame(observer.animationFrameId)',
    'window.__ARDENT__.getState()',
    'CAPTURE_CORRELATION_LIMIT_MS',
    "'firing-flight'",
    "'taut-interrupt-latch'",
    "left.kind === 'firing-flight' ? 0 : 1",
    'sample.action.cableProgress > 0',
    "sample.action.tetherPhase === 'taut'",
    'await writeFile(artifacts.interrupt, selection.frame.bytes)',
    "createHash('sha256')",
    'animationFrameWallTimestampMs',
    'cdpTimestampMs',
    'grappleReceiptId: report.combat.interrupt.grappleReceiptId',
    "event.label === 'ward-grapple-interrupt' && event.key === 'Space'",
    "scope: 'live-smoke-only-excluded-from-benchmark'",
    'const WARD_GRAPPLE_PRODUCTION_HOLD_MS = 120',
    'await page.waitForTimeout(WARD_GRAPPLE_PRODUCTION_HOLD_MS)',
    "capturedInterrupt?.selectionKind === 'firing-flight'",
    "capturedInterrupt?.selectionKind === 'taut-interrupt-latch'",
    "capturedInterrupt.state.action.tetherPhase === 'taut'",
    "capturedInterrupt.state.combat.phase === 'Staggered'",
    'targetId: ready.combat.socketId',
    'visualCaptureKind: capturedInterrupt.selectionKind',
  ]) assert.ok(source.includes(token), `missing honest interrupt capture token ${token}`);

  const interruptAction = source.slice(
    source.indexOf('async function performWardInterrupt()'),
    source.indexOf('async function completeWardInterruptEvidence'),
  );
  assert.doesNotMatch(
    interruptAction,
    /waitForState\(\s*\(sample\) => sample\.action\.state === 'Firing'/,
    'ward interrupt must not depend on Node observing transient Firing',
  );
  assert.ok(
    interruptAction.indexOf("await keyDown('Space', 'ward-grapple-interrupt')")
      < interruptAction.indexOf('await page.waitForTimeout(WARD_GRAPPLE_PRODUCTION_HOLD_MS)')
      && interruptAction.indexOf('await page.waitForTimeout(WARD_GRAPPLE_PRODUCTION_HOLD_MS)')
        < interruptAction.indexOf("await keyUp('Space', 'ward-grapple-interrupt')"),
    'production Space must remain held for the bounded interrupt flight window',
  );

  const cdpMethods = [...source.matchAll(/\.send\('([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(cdpMethods)].sort(), [
    'Page.captureScreenshot',
    'Page.screencastFrameAck',
    'Page.startScreencast',
    'Page.stopScreencast',
  ]);
  assert.doesNotMatch(source, /Debugger\.pause|Emulation\.setVirtualTimePolicy/);
});

test('fresh production route crosses the Retrieval Span and follows the authored court approach', () => {
  for (const token of [
    'const ROUTE_WAYPOINTS = Object.freeze([',
    'const SUPPORTED_COURT_APPROACH = Object.freeze([',
    "Object.freeze({ x: -26.5, z: -20.5, tolerance: 0.34 })",
    "Object.freeze({ x: -31.2, z: -25.6, tolerance: 0.2 })",
    "followProductionRoute('fresh-production-route'",
    'await navigateProductionPoints(SUPPORTED_COURT_APPROACH',
    'const direction = chooseProductionDirection(dx, dz)',
    'firstRoute.crossingDelta >= 2',
    "receipt.selection?.anchorId === FAR_ANCHOR",
    "receipt.outcome.completionKind === 'traversal'",
    'distanceXZ(receipt.player.final, FAR_PAD) <= 0.45',
  ]) assert.ok(source.includes(token), `missing route contract token ${token}`);

  const reloadRoute = source.slice(
    source.indexOf("const reloadRoute = await followProductionRoute('reload-production-route'"),
    source.indexOf("const ownerReloaded = await waitForState("),
  );
  assert.match(
    reloadRoute,
    /\.\.\.SUPPORTED_COURT_APPROACH,[\s\S]*Object\.freeze\(\{ x: COURT_RESET\.x, z: COURT_RESET\.z, tolerance: 0\.2 \}\)[\s\S]*'reload-supported-court-approach'/,
    'page-reload route must finish at the exact persisted court reset point',
  );
});

test('combat schedule proves interrupt/reset and a separate no-interrupt dodge/primary defeat path', () => {
  for (const token of [
    'report.combat.failureReset = await takeThreeSourcedHitsAndRecover()',
    'const defeated = await performStaggerFinishingStrike()',
    'await performDodgeAway(normalDodgeReady)',
    'await waitForInvulnerableContact(normalDodgeBaseline)',
    "hit.result === 'invulnerable'",
    'async function performWardInterrupt()',
    "moveNearEnemy(0.95, 'ward-interrupt-chain-staging', 24, false)",
    "sample.combat.phase === 'Telegraph'",
    'sample.combat.phaseUpdate >= 6',
    'sample.combat.phaseUpdate <= 35',
    'sample.combat.socketEligible',
    "sample.action.lockedTargetKind === 'fixed-combat-socket'",
    "candidate.events.some((event) => event.kind === 'grapple-interrupt')",
    'async function performTwoStepChain(baseline)',
    'const interruptChainReceiptBaseline = await currentCombatReceipt()',
    'async function takeThreeSourcedHitsAndRecover()',
    'production reset after interrupt path',
    'normal no-interrupt Telegraph dodge window',
    'normal no-interrupt Telegraph dodge window',
    'report.combat.normalNoInterruptChain = await performRecoveryTwoStepChain()',
    'normalCombatReceiptId = normalReceiptStart.id',
    'const normalReceiptBaseline = await readCombatCoordination(normalCombatReceiptId)',
    'const normalDefeated = await performRecoveryFinishingStrike()',
    'state.combat.phaseUpdate >= 36',
    'state.combat.phaseUpdate <= 37',
    'state.combat.enemyAttackSequenceId === openingSequence',
    "'normal finisher same-Telegraph strike window'",
    'if (stagingDistance > 0.62)',
    "moveNearEnemy(0.58, `${label}-radial-prestage`, 18, false)",
    'validateInterruptCombatReceipt(combatReceipt, grappleReceipt)',
    'validateNormalCombatReceipt(normalReceipt)',
    'async function prepareNoInterruptRecoveryWindow(label)',
    'const receiptBefore = await readCombatCoordination()',
    'const hitCountBefore = receiptBefore.counts.hits',
    'const coordination = await waitForCombatCoordination(',
    'candidate.receiptId === receiptBefore.receiptId',
    'recentValuesSince(candidate.recent.hits, hitCountBefore)',
    '`${label} compact attributable outside-volume contact`',
    "keyDown(key, `${label}-cross-locked-axis`)",
    'state.combat.phaseUpdate <= 28',
    'lockedForward <= -0.15',
    "keyUp(key, `${label}-cross-locked-axis`)",
    'counter.combat.phaseUpdate <= 6',
    'holdProductionKeys(counterDirection.keys, 18, `${label}-counter-facing`)',
    'const counterPose = (state) =>',
    'aimDistance <= 1e-9',
    'if (pose.distance > 1.08 || pose.facingDot < 0.90)',
    'counterPose(state).distance <= 1.08',
    'counterPose(state).facingDot >= 0.90',
    '`${label}-counter-pose-correction`',
    '`${label} bounded Recovery pose correction`',
    '        110,',
    'state.combat.enemyAttackSequenceId === expectedSequence',
    'pose.distance <= 1.1',
    'pose.facingDot >= 0.86',
    "pressProductionKey('KeyJ', 'primary-chain-step-1')",
    "pressProductionKey('KeyJ', 'primary-chain-step-2-buffer')",
    'new Set(damages.map((hit) => hit.sequenceId)).size === 1',
    'const newHits = candidate.hits.slice(opening.hitCountBefore)',
    'hit.fixedUpdate === opening.contact.fixedUpdate',
    'outsideVolumeContact: retainedContact',
    "state.combat.phase === 'Defeated'",
    "receipt.outcome.kind === 'defeated'",
    'receipt.grappleAttempts[0].grappleReceiptId === grappleReceipt.id',
    "grappleReceipt.selection?.targetKind === 'fixed-combat-socket'",
    'grappleReceipt.selection.anchorId === receipt.socket.id',
    'grappleReceipt.descriptorDigests.target === receipt.socket.digest',
    "grappleReceipt.outcome.completionKind === 'combat-interrupt'",
    'grappleReceipt.phases.pull === null',
    'grappleReceipt.phases.landing === null',
  ]) assert.ok(source.includes(token), `missing combat contract token ${token}`);

  const normalSetup = source.slice(
    source.indexOf('async function prepareNoInterruptRecoveryWindow'),
    source.indexOf('function chooseNoInterruptSetup'),
  );
  assert.doesNotMatch(normalSetup, /currentCombatReceipt|waitForCombatReceipt|getInstrumentation/,
    'normal contact-to-Recovery hot path must not cross the full ledger');
  assert.ok(
    normalSetup.indexOf('const coordination = await waitForCombatCoordination(')
      < normalSetup.indexOf('let counter = await waitForState('),
    'compact exact contact must bind the immediately following Recovery sample',
  );

  const normalChain = source.slice(
    source.indexOf('async function performRecoveryTwoStepChain'),
    source.indexOf('async function performRecoveryFinishingStrike'),
  );
  assert.match(normalChain, /const receipt = await waitForCombatReceipt/,
    'exact full receipt validation must remain deferred until after J/J');
});

test('same-page owner reload plus page reload preserve defeat while debug/perf/error gates remain explicit', () => {
  for (const token of [
    'async function performSamePageDefeatedOwnerReload(receiptId)',
    'Object.freeze({ x: FAR_PAD.x, z: FAR_PAD.z, tolerance: 0.38 })',
    "state.combat.resident === false",
    "state.combat.phase === 'Defeated'",
    'receipt.residentIntegrity.beforeUnload !== null',
    'receipt.residentIntegrity.afterReload !== null',
    'receipt.stateDigests.reload?.equal === true',
    'receipt.stateDigests.reload.beforeUnload === receipt.stateDigests.defeat',
    'receipt.stateDigests.reload.afterReload === receipt.stateDigests.defeat',
    'zeroResidentIntegrityFailures(receipt.residentIntegrity.beforeUnload)',
    'zeroResidentIntegrityFailures(receipt.residentIntegrity.afterReload)',
    'beforeReloadInstrumentation.combat.receiptCount === 1',
    'beforeReloadInstrumentation.combat.completedCount === 1',
    'beforeReloadInstrumentation.combat.activeEncounterReceiptId === null',
    "await page.reload({ waitUntil: 'domcontentloaded'",
    "reloadedIntro.combat.persistenceStatus === 'matched'",
    "followProductionRoute('reload-production-route'",
    "afterReloadInstrumentation.combat.receiptCount === 0",
    'report.persistence.semanticEquality = equalPersistentDefeat(',
    'before.stateDigest === after.stateDigest',
    'combatPerformance.status === \'measured\'',
    'combatPerformance.targetQuery.p95 <= gates.targetQueryP95Ms',
    'combatPerformance.grappleUpdate.p95 <= gates.grappleUpdateP95Ms',
    'combatPerformance.encounterUpdate.p95 <= gates.encounterUpdateP95Ms',
    "'renderSubmit'",
    "'workerBuild'",
    "'mainThreadCommit'",
    "'collision'",
    'receipt.timings[timing].sampleCount > 0',
    'validateCombatPerformance(beforeReloadInstrumentation, refreshedCombatReceipt)',
    'performanceSnapshot.fps >= 58',
    'performanceSnapshot.renderer.calls <= gates.rendererCalls',
    "'01-far-pad-approach.png'",
    "'02-ward-ready.png'",
    "'03-ward-interrupt.png'",
    "'04-defeated.png'",
    'report.errors.externalOrigin.push',
    'report.errors.websocket.push',
  ]) assert.ok(source.includes(token), `missing persistence/performance token ${token}`);
});
