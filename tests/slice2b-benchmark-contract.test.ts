// @ts-nocheck -- Node 22 strips test types; this pins an executable harness source contract.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../scripts/slice2b-benchmark.mjs', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('Slice 2B benchmark is headed Apple Metal at exact 1600x900 DPR1 for at least 120 seconds', () => {
  assert.equal(packageJson.scripts['benchmark:combat'], 'node scripts/slice2b-benchmark.mjs');
  for (const token of [
    'const VIEWPORT = Object.freeze({ width: 1600, height: 900 })',
    'const DEFAULT_DURATION_MS = 120_000',
    'const DEFAULT_RESET_COUNT = 10',
    'url: requireArdentUrl()',
    'headless: false',
    "'--use-gl=angle'",
    "'--use-angle=metal'",
    'await browser.newContext({',
    'deviceScaleFactor: 1',
    "process.env.ARDENT_URL",
    "output', 'playwright', 'slice2b-benchmark'",
    'rm(target, { force: true })',
    '!/swiftshader|llvmpipe|software raster/i.test(renderer)',
  ]) assert.ok(source.includes(token), `missing headed benchmark token ${token}`);
});

test('benchmark enters through UI and gameplay uses only production keyboard events', () => {
  for (const token of [
    "page.locator('.accessibility-panel > summary').click()",
    "page.locator('#toggle-grapple')",
    "page.locator('#enter-btn').click()",
    'await page.keyboard.down(key)',
    'await page.keyboard.up(key)',
    "pressProductionKey('KeyJ'",
    "pressProductionKey('KeyK'",
    "pressProductionKey('Space'",
    "inputAuthority: 'production-keyboard-and-ui-entry-only'",
    "resetAuthority: 'production-player-zero-health-recovery-only'",
  ]) assert.ok(source.includes(token), `missing production authority token ${token}`);

  const ardentCalls = [...source.matchAll(/__ARDENT__\.([A-Za-z]+)\s*\(/g)]
    .map((match) => match[1]);
  assert.deepEqual([...new Set(ardentCalls)].sort(), [
    'getCombatCoordination',
    'getInstrumentation',
    'getState',
    'resetMetrics',
  ]);
  assert.doesNotMatch(source, /window\.advanceTime\s*\(/);
  assert.doesNotMatch(source, /__ARDENT__\.(?:teleport|startPlaying|runTraversal)\s*\(/);
  assert.doesNotMatch(source, /dispatchEvent\s*\(\s*new (?:Event|KeyboardEvent)/);
  assert.doesNotMatch(source, /newCDPSession|Input\.dispatch|Target\.activateTarget/);
});

test('combat schedule requires ten attacks, directional dodges, chains, resets and five legal interrupts', () => {
  for (const token of [
    'const MINIMUM_ENEMY_ATTACK_SEQUENCES = 10',
    'const MINIMUM_DIRECTIONAL_DODGES = 10',
    'const MINIMUM_PRIMARY_CHAINS = 10',
    'const MINIMUM_WARD_INTERRUPTS = 5',
    'const expectedAttackSequences = Math.min(MINIMUM_ENEMY_ATTACK_SEQUENCES, config.resetCount)',
    'const expectedDirectionalDodges = Math.min(MINIMUM_DIRECTIONAL_DODGES, config.resetCount)',
    'const expectedPrimaryChains = Math.min(MINIMUM_PRIMARY_CHAINS, config.resetCount)',
    'const expectedWardInterrupts = Math.min(MINIMUM_WARD_INTERRUPTS, config.resetCount)',
    'const expectedPlayerZeroHealthResets = config.resetCount',
    'const expectedDamagingEnemyContacts = config.resetCount * 3',
    'for (let cycle = 1; cycle <= config.resetCount; cycle += 1)',
    'await performDirectionalDodge(cycle)',
    'await performWardInterrupt(`reset-${cycle}`)',
    'await performTwoStepChain(`reset-${cycle}`)',
    'await takeThreeSourcedHitsAndRecover(cycle, hitCountAtStart)',
    'recentValuesSince(retainedBefore.recent.hits, hitCountAtStart)',
    "const dodge = await performDirectionalDodge('final-defeat-no-interrupt')",
    "path: 'normal-no-interrupt'",
    'interrupt: null',
    "event.kind === 'encounter-reset'",
    "event.reason === 'player-zero-health'",
    "phase.phase === 'Recovering'",
    'phase.fixedUpdate >= lethalFixedUpdate',
    'hit.fixedUpdate === lethalFixedUpdate',
    'distanceXZ(state.player, COURT_RESET) <= 0.05',
    'async function readCombatCoordination(receiptId = activeCombatReceiptId)',
    'async function waitForCompactCombatResetEvidence(',
    "cycle.damage?.resetEvent?.reason === 'player-zero-health'",
    'evidence.debugResetCount === 0',
    'evidence.enemyAttackSequenceCount >= expectedAttackSequences',
    'evidence.directionalDodgeEdges >= expectedDirectionalDodges',
    'evidence.primaryChainCount >= expectedPrimaryChains',
    'evidence.wardInterruptCount >= expectedWardInterrupts',
    'evidence.playerZeroHealthResetCount >= expectedPlayerZeroHealthResets',
    'evidence.invulnerableContactCount >= expectedDirectionalDodges',
    'evidence.damagingEnemyContactCount >= expectedDamagingEnemyContacts',
    'evidence.grappleCrossReferenceCount >= expectedWardInterrupts',
    'requireOrRecord(config.durationMs >= DEFAULT_DURATION_MS',
    'requireOrRecord(config.resetCount >= DEFAULT_RESET_COUNT',
    'report.schedule.cycles.length >= DEFAULT_RESET_COUNT',
    'async function waitForPrimaryChainQueueWindow(label)',
    "polling: 'raf'",
    "}, undefined, { timeout: config.actionTimeoutMs, polling: 'raf' })",
    "state.combat.playerAttackStepIndex !== 1",
    "state.action.state === 'AttackRecovery'",
    'update <= 3',
    'candidate.counts.primaryPressEdges < primaryEdgeCountBefore + 2',
    "state.action.lockedTargetKind === 'fixed-combat-socket'",
  ]) assert.ok(source.includes(token), `missing combat schedule token ${token}`);

  const readNumericConstant = (name) => Number(
    source.match(new RegExp(`const ${name} = (\\d+);`))?.[1],
  );
  const authorityResetCount = readNumericConstant('DEFAULT_RESET_COUNT');
  assert.deepEqual([
    Math.min(readNumericConstant('MINIMUM_ENEMY_ATTACK_SEQUENCES'), authorityResetCount),
    Math.min(readNumericConstant('MINIMUM_DIRECTIONAL_DODGES'), authorityResetCount),
    Math.min(readNumericConstant('MINIMUM_PRIMARY_CHAINS'), authorityResetCount),
    Math.min(readNumericConstant('MINIMUM_WARD_INTERRUPTS'), authorityResetCount),
  ], [10, 10, 10, 5], 'the default authority schedule minima must remain 10/10/10/5');
  assert.match(source,
    /receipt\.frameWindow\.intervalMs\.p95 <= GATES\.combatActionP95MsMaximum\s+&& receipt\.frameWindow\.framesOver25Ms === GATES\.combatActionFramesOver25MsMaximum/,
    'diagnostic schedule scaling must not relax either combat frame gate');

  const postCombatValidation = source.slice(
    source.indexOf('function validateInstrumentationBeforeReload'),
    source.indexOf('function validateRun'),
  );
  assert.match(postCombatValidation,
    /const expectedWardInterrupts = Math\.min\(MINIMUM_WARD_INTERRUPTS, config\.resetCount\)/,
    'post-combat receipt validation must use the same diagnostic-scaled interrupt expectation');
  assert.match(postCombatValidation, /interruptReceipts\.length >= expectedWardInterrupts/,
    'post-combat receipt validation must apply its scaled interrupt expectation');
  assert.doesNotMatch(postCombatValidation,
    /interruptReceipts\.length >= MINIMUM_WARD_INTERRUPTS/,
    'a reduced diagnostic must not abort before page reload on the authority-only interrupt count');

  const resetRecovery = source.slice(
    source.indexOf('async function takeThreeSourcedHitsAndRecover'),
    source.indexOf('async function performPersistentDefeat'),
  );
  assert.doesNotMatch(resetRecovery, /currentCombatReceipt|waitForCombatReceipt/,
    'reset recovery must not cross the full growing combat receipt');
  assert.ok(
    resetRecovery.indexOf('const reset = await waitForLightweightState(')
      < resetRecovery.indexOf('const retained = await waitForCompactCombatResetEvidence('),
    'stable live Grounded reset truth must be captured before durable receipt filtering',
  );

  const compactPolling = source.slice(
    source.indexOf('async function waitForCombatReceipt'),
    source.indexOf('async function waitUntilMeasuredOffset'),
  );
  assert.match(compactPolling, /__ARDENT__\.getCombatCoordination\(id\)/,
    'combat polling must cross only the compact coordination surface');
  assert.doesNotMatch(compactPolling, /getInstrumentation\(/,
    'combat polling must never serialize the full growing receipt');

  const completedReceipt = source.slice(
    source.indexOf('async function waitForCompletedCombatReceipt'),
    source.indexOf('async function waitForCombatReceipt'),
  );
  assert.match(completedReceipt, /const instrumentation = await readInstrumentation\(\)/,
    'the final completed receipt must still come from exact full instrumentation');
});

test('final normal path proves a locked-axis miss, two-step chain, and same-tell finisher', () => {
  for (const token of [
    'async function prepareNoInterruptRecoveryWindow(label)',
    'async function performRecoveryTwoStepChain(label)',
    'async function performRecoveryFinishingStrike(label)',
    'state.combat.phaseUpdate >= 2',
    'const expectedSequence = tell.combat.enemyAttackSequenceId + 1',
    'const lockedFacingX = tell.player.worldX - tell.combat.enemyPosition.x',
    'const crossingDirection = chooseProductionDirection(',
    '`${label}-cross-locked-axis`',
    'state.combat.enemyAttackSequenceId === tell.combat.enemyAttackSequenceId',
    'state.combat.phaseUpdate <= 28',
    'const lockedForward = relativeX * lockedFacing.x + relativeZ * lockedFacing.z',
    'if (lockedForward <= -0.15)',
    'lockedAxisCrossing: recovery.lockedAxisCrossing',
    'await waitForLightweightState(',
    "state.combat.phase === 'Recovery'",
    'state.combat.phaseUpdate <= 3',
    'counter.combat.phaseUpdate <= 6',
    'const counterPose = (state) =>',
    'aimDistance <= 1e-9',
    'if (pose.distance > 1.08 || pose.facingDot < 0.90)',
    'counterPose(state).distance <= 1.08',
    'counterPose(state).facingDot >= 0.90',
    '`${label}-counter-range-correction`',
    '`${label} bounded Recovery pose correction`',
    'const stagedContactReceipt = await waitForCombatReceipt(',
    '`${label} compact attributable outside-volume contact`',
    'retainedContact: { ...retainedContact }',
    'hit.fixedUpdate === recovery.retainedContact.fixedUpdate',
    'candidate.receiptId !== recovery.receiptId',
    'candidate.counts.primaryPressEdges < recovery.primaryEdgeCountBefore + 2',
    'hit.sequenceId === recovery.expectedEnemySequenceId',
    "contact?.result === 'outside-volume'",
    'state.combat.phaseUpdate >= 36',
    'state.combat.phaseUpdate <= 37',
    'state.combat.enemyAttackSequenceId === openingSequence',
    'return { defeated, openingSequence }',
    "const chain = await performRecoveryTwoStepChain('final-defeat')",
    "const finishingStrike = await performRecoveryFinishingStrike('final-defeat')",
    "event.kind === 'grapple-interrupt'",
    'interruptCountAfter === interruptCountBefore',
    'lockedAxisCrossing: recovery.lockedAxisCrossing',
    'finishingStrike?.openingSequence',
  ]) assert.ok(source.includes(token), `missing normal-path parity token ${token}`);

  const noInterruptSetup = source.slice(
    source.indexOf('async function prepareNoInterruptRecoveryWindow'),
    source.indexOf('async function performRecoveryTwoStepChain'),
  );
  assert.equal(noInterruptSetup.match(/currentCombatReceipt\(\)/g)?.length, 1,
    'the setup may capture one receipt baseline before Telegraph, never during Recovery');
  assert.equal(noInterruptSetup.match(/waitForCombatReceipt\(/g)?.length, 1,
    'the setup must use one compact contact-causality poll before Recovery');
  assert.ok(
    noInterruptSetup.indexOf('const stagedContactReceipt = await waitForCombatReceipt(')
      < noInterruptSetup.indexOf('let counter = await waitForLightweightState('),
    'the exact compact outside-volume contact must bind the following Recovery',
  );
  assert.match(noInterruptSetup, /await holdProductionKeys\(counterDirection\.keys, 18, `\$\{label\}-counter-facing`\)/,
    'the Recovery counter facing must use production keyboard authority');
  assert.doesNotMatch(noInterruptSetup, /missTarget|correctionDistance|stagingDeadline/,
    'the normal path must not restore flaky lateral-point convergence');

  const resetCycle = source.slice(
    source.indexOf('async function performProductionResetCycle'),
    source.indexOf('async function performDirectionalDodge'),
  );
  assert.match(resetCycle, /performTwoStepChain\(`reset-\$\{cycle\}`\)/,
    'reset cycles must retain the Stagger-only chain proof');

  const persistentDefeat = source.slice(
    source.indexOf('async function performPersistentDefeat'),
    source.indexOf('async function performDefeatedTraversalRegression'),
  );
  assert.doesNotMatch(persistentDefeat, /performTwoStepChain\(/,
    'the normal final life must not call the Stagger-only helper');
  assert.doesNotMatch(persistentDefeat, /pressProductionKey\('Space'/,
    'the normal final life must not issue a ward-grapple input');

  const recoveryFinisher = source.slice(
    source.indexOf('async function performRecoveryFinishingStrike'),
    source.indexOf('async function takeThreeSourcedHitsAndRecover'),
  );
  assert.match(recoveryFinisher, /pressProductionKey\('KeyJ'/,
    'the normal finisher must end with the production primary');
  assert.doesNotMatch(recoveryFinisher, /prepareNoInterruptRecoveryWindow\(/,
    'the finisher must not substitute a second staged miss for the proved dodge');
});

test('benchmark proves outbound/return, same-page owner unload/reload receipt equality, and page reload defeat', () => {
  for (const token of [
    'const FINAL_ROLLING_WINDOW_FRAMES = 240',
    'const FINAL_ROLLING_WINDOW_RECOVERY_MS = 4_500',
    "expectedAnchorId: RETURN_ANCHOR",
    "expectedAnchorId: FAR_ANCHOR",
    'const REVERSE_COURT_ROUTE = Object.freeze([',
    'Object.freeze({ x: FAR_PAD.x, z: FAR_PAD.z, tolerance: 0.38 })',
    'navigateProductionPoints(\n    REVERSE_COURT_ROUTE,',
    'Object.freeze({ x: COURT_RESET.x, z: COURT_RESET.z, tolerance: 0.2 })',
    "'defeated-far-pad-to-court'",
    "state.combat.resident === false",
    "state.combat.resident",
    "receipt.stateDigests.reload?.equal === true",
    'postOutcomeReloadReceipt.residentIntegrity.beforeUnload !== null',
    'postOutcomeReloadReceipt.residentIntegrity.afterReload !== null',
    'postOutcomeReloadReceipt.stateDigests.reload?.equal === true',
    'zeroResidentIntegrityFailures(receipt.residentIntegrity.beforeUnload)',
    'zeroResidentIntegrityFailures(receipt.residentIntegrity.afterReload)',
    "await page.reload({ waitUntil: 'domcontentloaded'",
    "state.combat.phase === 'Defeated'",
    'state.combat.persistenceStatus === \'matched\'',
    'report.persistence.postReloadCombatReceiptCount === 0',
    "await waitUntilMeasuredOffset(config.durationMs, 'measured-tail')",
    'report.runtime.finalRollingWindowRecovery = await waitForFreshRollingWindowAfterDiagnosticClone()',
    'report.runtime.preReloadMeasuredDurationMs = measuredElapsed()',
    'state.performance.measuredFrameCount - baselineMeasuredFrameCount',
    'newMeasuredFrames >= FINAL_ROLLING_WINDOW_FRAMES',
    'state.performance.sampleCount === FINAL_ROLLING_WINDOW_FRAMES',
    'state.performance.warmupFramesRemaining === 0',
    "state.action.state === 'Grounded'",
    "state.combat.phase === 'Defeated'",
    'state.combat.enemyDefeated',
    'state.combat.resident',
    'state.world.queuedChunks.length === 0',
  ]) assert.ok(source.includes(token), `missing persistence/traversal token ${token}`);

  const exactPostOutcomeRead = source.indexOf('const postOutcomeReloadLedger = await readInstrumentation()');
  const durationFloor = source.indexOf("await waitUntilMeasuredOffset(config.durationMs, 'measured-tail')");
  const freshRollingWindow = source.indexOf(
    'report.runtime.finalRollingWindowRecovery = await waitForFreshRollingWindowAfterDiagnosticClone()',
  );
  const finalExactRead = source.indexOf(
    'report.instrumentation.beforePageReload = await readInstrumentation()',
  );
  assert.ok(exactPostOutcomeRead < durationFloor
      && durationFloor < freshRollingWindow
      && freshRollingWindow < finalExactRead,
  'exact post-outcome proof must precede duration floor, fresh rolling replacement, and final exact gates');

  const rollingWindowRecovery = source.slice(
    source.indexOf('async function waitForFreshRollingWindowAfterDiagnosticClone'),
    source.indexOf('async function readState'),
  );
  const rollingWindowRecoveryCode = rollingWindowRecovery.replace(/\/\/.*$/gm, '');
  assert.match(rollingWindowRecovery, /await page\.waitForTimeout\(50\)/,
    'the receipt-clone interval must commit before the measured-frame baseline');
  assert.doesNotMatch(rollingWindowRecoveryCode, /readInstrumentation|getInstrumentation|\.fps|frameMs/,
    'rolling-window replacement must use lightweight state and never wait on performance gates');
});

test('benchmark hard-gates frame timings, combat timings, resources, streaming, receipts and browser errors', () => {
  for (const token of [
    'finalRollingFpsMinimum: 58',
    'globalFrameP95MsMaximum: 20',
    'combatActionP95MsMaximum: 20',
    'combatActionFramesOver25MsMaximum: 0',
    'targetQueryP95MsMaximum: 0.25',
    'grappleUpdateP95MsMaximum: 0.5',
    'encounterUpdateP95MsMaximum: 0.75',
    'rendererCallsMaximum: 47',
    'preferredTrianglesMaximum: 12_676',
    'absoluteTrianglesMaximum: 15_000',
    'preferredSceneObjectsMaximum: 94',
    'absoluteSceneObjectsMaximum: 96',
    'preferredLiveMaterialsMaximum: 4',
    'absoluteLiveMaterialsMaximum: 5',
    "entry.outcome.completionKind === 'combat-interrupt'",
    'entry.phases.pull === null',
    'entry.phases.landing === null',
    'instrumentation.streaming.missingVisibleChunks === 0',
    "'renderSubmit'",
    "'workerBuild'",
    "'mainThreadCommit'",
    "'collision'",
    'receipt.timings[timing].sampleCount > 0',
    'instrumentation.transitions.activeReceiptId === null',
    'instrumentation.transitions.cancelledCount === 0',
    "entry.status === 'completed' || entry.status === 'superseded'",
    "!('completedAtRenderedFrame' in entry)",
    'Number.isInteger(entry.completedAtRenderedFrame)',
    "!('after' in entry) || entry.after !== null",
    'entry.frameWindow.status === entry.status',
    'Number.isFinite(entry.frameWindow.completedAtMs)',
    "entry.status !== 'superseded'",
    "typeof entry.supersededBy === 'string' && entry.supersededBy.length > 0",
    '(entry.issues?.length ?? 0) === 0',
    '&& terminalTransitionsAreClean',
    'report.observations.missingVisibleTerrain.length === 0',
    'report.observations.continuityFailures.length === 0',
    "report.errors.externalOrigin.push",
    "report.errors.websocket.push",
  ]) assert.ok(source.includes(token), `missing benchmark gate token ${token}`);
});

test('enemy presentation architecture remains one fixed strict-cuboid batch with no local materials', () => {
  for (const token of [
    "src', 'style', 'GroundedEnemyView.ts'",
    "source.includes('export const GROUNDED_ENEMY_INSTANCE_CAPACITY = 20')",
    'instancedMeshConstructionCount !== 1',
    'object3dConstructionCount !== 0',
    'materialConstructionCount !== 0',
    'geometryConstructionCount !== 0',
    '/createUnitCuboidGeometry\\s*\\(\\s*0xffffff',
  ]) assert.ok(source.includes(token), `missing enemy architecture token ${token}`);
});
