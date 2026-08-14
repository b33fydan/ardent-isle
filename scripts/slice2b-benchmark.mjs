import { constants as fsConstants } from 'node:fs';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { performance } from 'node:perf_hooks';

import { chromium } from 'playwright';

const VIEWPORT = Object.freeze({ width: 1600, height: 900 });
const DEFAULT_DURATION_MS = 120_000;
const DEFAULT_RESET_COUNT = 10;
const MINIMUM_ENEMY_ATTACK_SEQUENCES = 10;
const MINIMUM_DIRECTIONAL_DODGES = 10;
const MINIMUM_PRIMARY_CHAINS = 10;
const MINIMUM_WARD_INTERRUPTS = 5;
const FINAL_ROLLING_WINDOW_FRAMES = 240;
const FINAL_ROLLING_WINDOW_RECOVERY_MS = 4_500;
const EXPECTED_VISIBLE_CHUNKS = 25;
const EXPECTED_RESIDENT_CHUNKS = 49;
const ENCOUNTER_ID = 'cinder-court';
const ENCOUNTER_DIGEST = 'cinder-court-v1:a015d63f';
const ENEMY_ID = 'cinder-court:watcher';
const OWNER_CHUNK_KEY = '-3:-3';
const FAR_ANCHOR = 'retrieval-span:far';
const RETURN_ANCHOR = 'retrieval-span:return';
const NEAR_PAD = Object.freeze({ x: -20, y: 6, z: -15 });
const FAR_PAD = Object.freeze({ x: -26, y: 7, z: -19 });
const COURT_RESET = Object.freeze({ x: -31.5, y: 8, z: -25.5 });
const OWNER_UNLOAD_POINT = Object.freeze({ x: 12.5, z: 12.5, tolerance: 0.5 });
const ROUTE_WAYPOINTS = Object.freeze([
  Object.freeze({ x: -9.15, z: -9.15, tolerance: 0.42 }),
  Object.freeze({ x: -10.15, z: -9.45, tolerance: 0.42 }),
  Object.freeze({ x: -13.15, z: -12.15, tolerance: 0.42 }),
  Object.freeze({ x: -14.15, z: -12.25, tolerance: 0.42 }),
  Object.freeze({ x: -16.15, z: -14.15, tolerance: 0.42 }),
  Object.freeze({ x: -17.15, z: -14.45, tolerance: 0.42 }),
  Object.freeze({ x: -18.15, z: -15.15, tolerance: 0.42 }),
  Object.freeze({ x: -19.7, z: -15.5, tolerance: 0.42 }),
]);
const SUPPORTED_COURT_APPROACH = Object.freeze([
  Object.freeze({ x: -26.5, z: -20.5, tolerance: 0.34 }),
  Object.freeze({ x: -27.5, z: -21.5, tolerance: 0.34 }),
  Object.freeze({ x: -28.5, z: -22.5, tolerance: 0.34 }),
  Object.freeze({ x: -29.5, z: -23.5, tolerance: 0.34 }),
  Object.freeze({ x: -30.5, z: -24.5, tolerance: 0.34 }),
  Object.freeze({ x: -31.2, z: -25.6, tolerance: 0.2 }),
]);
const REVERSE_COURT_ROUTE = Object.freeze([
  ...[...SUPPORTED_COURT_APPROACH].reverse(),
  Object.freeze({ x: FAR_PAD.x, z: FAR_PAD.z, tolerance: 0.38 }),
]);
const OWNER_UNLOAD_ROUTE = Object.freeze([
  Object.freeze({ x: -7.5, z: -7.5, tolerance: 0.46 }),
  Object.freeze({ x: -4.5, z: -4.5, tolerance: 0.46 }),
  Object.freeze({ x: -1.5, z: -1.5, tolerance: 0.46 }),
  Object.freeze({ x: 1.5, z: 1.5, tolerance: 0.46 }),
  Object.freeze({ x: 4.5, z: 4.5, tolerance: 0.46 }),
  Object.freeze({ x: 8.5, z: 8.5, tolerance: 0.48 }),
  OWNER_UNLOAD_POINT,
]);
const PRODUCTION_DIRECTIONS = Object.freeze([
  Object.freeze({ keys: Object.freeze(['KeyW']), worldX: -Math.SQRT1_2, worldZ: -Math.SQRT1_2 }),
  Object.freeze({ keys: Object.freeze(['KeyD']), worldX: Math.SQRT1_2, worldZ: -Math.SQRT1_2 }),
  Object.freeze({ keys: Object.freeze(['KeyS']), worldX: Math.SQRT1_2, worldZ: Math.SQRT1_2 }),
  Object.freeze({ keys: Object.freeze(['KeyA']), worldX: -Math.SQRT1_2, worldZ: Math.SQRT1_2 }),
  Object.freeze({ keys: Object.freeze(['KeyW', 'KeyA']), worldX: -1, worldZ: 0 }),
  Object.freeze({ keys: Object.freeze(['KeyW', 'KeyD']), worldX: 0, worldZ: -1 }),
  Object.freeze({ keys: Object.freeze(['KeyS', 'KeyD']), worldX: 1, worldZ: 0 }),
  Object.freeze({ keys: Object.freeze(['KeyS', 'KeyA']), worldX: 0, worldZ: 1 }),
]);
const GATES = Object.freeze({
  finalRollingFpsMinimum: 58,
  globalFrameP95MsMaximum: 20,
  combatActionP95MsMaximum: 20,
  combatActionFramesOver25MsMaximum: 0,
  targetQueryP95MsMaximum: 0.25,
  grappleUpdateP95MsMaximum: 0.5,
  encounterUpdateP95MsMaximum: 0.75,
  rendererCallsMaximum: 47,
  preferredTrianglesMaximum: 12_676,
  absoluteTrianglesMaximum: 15_000,
  preferredSceneObjectsMaximum: 94,
  absoluteSceneObjectsMaximum: 96,
  preferredLiveMaterialsMaximum: 4,
  absoluteLiveMaterialsMaximum: 5,
  enemyViewInstancedDrawsMaximum: 1,
  enemyViewSceneObjectsMaximum: 1,
  enemyViewTexturesAddedMaximum: 0,
  enemyViewMaterialsAddedMaximum: 0,
});

const config = Object.freeze({
  url: requireArdentUrl(),
  durationMs: readPositiveInteger('ARDENT_DURATION_MS', DEFAULT_DURATION_MS),
  resetCount: readPositiveInteger('ARDENT_COMBAT_RESETS', DEFAULT_RESET_COUNT),
  readyTimeoutMs: readPositiveInteger('ARDENT_READY_TIMEOUT_MS', 60_000),
  routeTimeoutMs: readPositiveInteger('ARDENT_ROUTE_TIMEOUT_MS', 120_000),
  actionTimeoutMs: readPositiveInteger('ARDENT_ACTION_TIMEOUT_MS', 20_000),
  persistenceTimeoutMs: readPositiveInteger('ARDENT_PERSISTENCE_TIMEOUT_MS', 120_000),
  routePulseMs: readPositiveInteger('ARDENT_ROUTE_PULSE_MS', 90),
  routeSettleMs: readPositiveInteger('ARDENT_ROUTE_SETTLE_MS', 75),
  pollMs: readPositiveInteger('ARDENT_POLL_MS', 250),
  outputDirectory: path.resolve(process.cwd(), 'output', 'playwright', 'slice2b-benchmark'),
});

const artifacts = Object.freeze({
  report: path.join(config.outputDirectory, 'report.json'),
});

await mkdir(config.outputDirectory, { recursive: true });
await Promise.all(Object.values(artifacts).map((target) => rm(target, { force: true })));

const report = {
  schemaVersion: 1,
  status: 'running',
  startedAt: new Date().toISOString(),
  completedAt: null,
  config: {
    url: config.url,
    durationMs: config.durationMs,
    resetCount: config.resetCount,
    viewport: { ...VIEWPORT },
    deviceScaleFactor: 1,
    browserMode: 'headed-system-chrome-apple-metal',
    inputAuthority: 'production-keyboard-and-ui-entry-only',
    resetAuthority: 'production-player-zero-health-recovery-only',
    gates: { ...GATES },
  },
  browser: {
    executablePath: null,
    version: null,
    gpu: null,
    viewport: null,
    freshContext: true,
    initialStorageState: null,
  },
  architecture: null,
  input: {
    uiEntryClicks: 0,
    accessibilityUiChanges: 0,
    keyboardEventCount: 0,
    debugGameplayCalls: 0,
    metricsResets: 0,
  },
  runtime: {
    prewarmStartedAtMs: null,
    prewarmCompletedAtMs: null,
    benchmarkStartedAtMs: null,
    actualMeasuredDurationMs: 0,
    preReloadMeasuredDurationMs: 0,
    finalRollingWindowRecovery: null,
    initial: null,
    finalBeforePageReload: null,
    finalAfterPageReload: null,
  },
  schedule: {
    cycles: [],
    finalDefeat: null,
    aggregate: null,
  },
  traversal: {
    records: [],
    freshRouteCrossingDelta: 0,
    outboundReturnRegression: null,
    ownerUnload: null,
    ownerReload: null,
    uniqueChunks: [],
  },
  persistence: {
    beforeOwnerUnload: null,
    afterOwnerReload: null,
    ownerSemanticEquality: null,
    combatReloadEvidence: null,
    beforePageReload: null,
    afterPageReloadIntro: null,
    afterPageReloadEntered: null,
    pageSemanticEquality: null,
    postReloadCombatReceiptCount: null,
  },
  instrumentation: {
    beforePageReload: null,
    afterPageReload: null,
  },
  observations: {
    count: 0,
    minActiveChunks: null,
    maxActiveChunks: null,
    maxQueuedChunks: 0,
    maxEnemyInstances: 0,
    missingVisibleTerrain: [],
    continuityFailures: [],
    focusFailures: [],
  },
  parityChecks: [],
  errors: {
    console: [],
    page: [],
    crash: [],
    request: [],
    http: [],
    externalOrigin: [],
    websocket: [],
  },
  failures: [],
  artifacts: Object.fromEntries(
    Object.entries(artifacts).map(([key, value]) => [key, path.relative(process.cwd(), value)]),
  ),
  visualCaptureStatus: 'separate-running-build-pass',
};

let browser;
let context;
let page;
let benchmarkStartedAt = null;
let lastObservation = null;
let activeCombatReceiptId = null;
const heldKeys = new Set();
const uniqueChunks = new Set();
const continuityFailures = new Set();
const harnessStartedAt = performance.now();

try {
  report.architecture = await inspectCombatArchitectureContract();
  requireCondition(report.architecture.passed,
    `Combat view architecture failed: ${report.architecture.failures.join('; ')}`);

  report.browser.executablePath = await findSystemChrome();
  browser = await chromium.launch({
    executablePath: report.browser.executablePath,
    headless: false,
    args: [
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=metal',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
    ],
  });
  report.browser.version = browser.version();
  context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  report.browser.initialStorageState = await context.storageState();
  requireCondition(
    report.browser.initialStorageState.cookies.length === 0
      && report.browser.initialStorageState.origins.length === 0,
    'Fresh benchmark context unexpectedly contained stored origin state',
  );
  page = await context.newPage();
  installRuntimeListeners(page);
  await page.bringToFront();

  await navigateAndWaitForIntro('fresh-load');
  await assertTextStateParity('fresh-intro');
  const fresh = await readState();
  requireCondition(fresh.mode === 'intro'
      && fresh.combat.encounterId === ENCOUNTER_ID
      && fresh.combat.phase === 'Dormant'
      && fresh.combat.enemyHealth === 3,
  `Fresh combat truth was invalid: ${JSON.stringify(fresh.combat)}`);

  await page.locator('.accessibility-panel > summary').click();
  const toggle = page.locator('#toggle-grapple');
  requireCondition(await toggle.isChecked() === false,
    'Fresh context unexpectedly restored toggle grapple mode');
  await toggle.check();
  report.input.accessibilityUiChanges += 1;
  await enterThroughUi('fresh-load');
  report.browser.gpu = await readGpuInfo();
  report.browser.viewport = await readViewport();
  validateViewportAndGpu();
  report.runtime.initial = compactState(await readState());

  const freshRoute = await followFreshProductionRoute();
  report.traversal.freshRouteCrossingDelta = freshRoute.crossingDelta;
  requireCondition(freshRoute.crossingDelta >= 2,
    `Fresh production route crossed only ${freshRoute.crossingDelta} boundaries`);

  report.runtime.prewarmStartedAtMs = elapsed();
  await performFarPadPrewarm();
  report.runtime.prewarmCompletedAtMs = elapsed();

  await navigateProductionPoints(
    SUPPORTED_COURT_APPROACH,
    'prewarmed-supported-court-approach',
  );
  const aggro = await waitForState(
    (state) => state.combat.resident
      && state.combat.phase !== 'Dormant'
      && state.combat.enemyHealth === 3,
    'production combat aggro',
    config.actionTimeoutMs,
    10,
  );
  requireCondition(aggro.combat.enemyId === ENEMY_ID,
    `Aggro resolved the wrong enemy: ${aggro.combat.enemyId}`);
  const initialLedger = await readInstrumentation();
  activeCombatReceiptId = initialLedger.combat.activeEncounterReceiptId;
  requireCondition(typeof activeCombatReceiptId === 'string',
    'Production aggro did not begin a combat receipt');

  await page.evaluate(() => window.__ARDENT__.resetMetrics());
  report.input.metricsResets += 1;
  await waitForState(
    (state) => state.performance.warmupFramesRemaining === 0,
    'post-reset performance warmup',
    config.readyTimeoutMs,
    100,
  );
  benchmarkStartedAt = performance.now();
  report.runtime.benchmarkStartedAtMs = elapsed();

  for (let cycle = 1; cycle <= config.resetCount; cycle += 1) {
    report.schedule.cycles.push(await performProductionResetCycle(cycle));
  }

  report.schedule.finalDefeat = await performPersistentDefeat();
  const defeatedReceipt = await waitForCompletedCombatReceipt(activeCombatReceiptId);
  // Screenshot readback is intentionally outside the measured combat/action
  // receipt window so capture stalls cannot contaminate the zero->25 ms gate.
  report.schedule.aggregate = summarizeCombatReceipt(defeatedReceipt);
  validateCombatSchedule(defeatedReceipt);
  report.persistence.beforeOwnerUnload = compactPersistence(await readState());

  const regression = await performDefeatedTraversalRegression();
  report.traversal.outboundReturnRegression = regression;
  report.persistence.afterOwnerReload = compactPersistence(await readState());
  report.persistence.ownerSemanticEquality = equalPersistentDefeat(
    report.persistence.beforeOwnerUnload,
    report.persistence.afterOwnerReload,
  );
  requireCondition(report.persistence.ownerSemanticEquality,
    'Defeated truth drifted across owner chunk unload/reload');
  const postOutcomeReloadLedger = await readInstrumentation();
  const postOutcomeReloadReceipt = findCombatReceipt(
    postOutcomeReloadLedger.combat,
    activeCombatReceiptId,
  );
  requireCondition(postOutcomeReloadReceipt.residentIntegrity.beforeUnload !== null
      && postOutcomeReloadReceipt.residentIntegrity.afterReload !== null
      && postOutcomeReloadReceipt.stateDigests.reload?.equal === true,
  'Post-outcome receipt did not record beforeUnload/afterReload before page reload');

  await waitUntilMeasuredOffset(config.durationMs, 'measured-tail');
  report.runtime.finalRollingWindowRecovery = await waitForFreshRollingWindowAfterDiagnosticClone();
  report.runtime.preReloadMeasuredDurationMs = measuredElapsed();
  report.instrumentation.beforePageReload = await readInstrumentation();
  const beforeReloadReceipt = findCombatReceipt(
    report.instrumentation.beforePageReload.combat,
    activeCombatReceiptId,
  );
  report.persistence.combatReloadEvidence = beforeReloadReceipt.stateDigests.reload;
  requireCondition(beforeReloadReceipt.stateDigests.reload?.equal === true,
    'Combat receipt lacks equal beforeUnload/afterReload state digests');
  validateInstrumentationBeforeReload(report.instrumentation.beforePageReload, beforeReloadReceipt);
  report.runtime.finalBeforePageReload = compactState(await readState());
  report.persistence.beforePageReload = compactPersistence(await readState());
  await assertTextStateParity('before-page-reload');

  await releaseAllKeys();
  await page.reload({ waitUntil: 'domcontentloaded', timeout: config.readyTimeoutMs });
  await waitForReadyIntro('persistent-defeat-page-reload');
  await assertTextStateParity('after-page-reload-intro');
  const pageReloadIntro = await readState();
  report.persistence.afterPageReloadIntro = compactPersistence(pageReloadIntro);
  requirePersistentDefeat(pageReloadIntro, 'page reload intro');
  await enterThroughUi('persistent-defeat-page-reload');
  const pageReloadEntered = await waitForState(
    (state) => state.mode === 'exploring'
      && state.combat.phase === 'Defeated'
      && state.combat.enemyHealth === 0,
    'persistent defeat after page reload UI entry',
    config.readyTimeoutMs,
    25,
  );
  report.persistence.afterPageReloadEntered = compactPersistence(pageReloadEntered);
  report.persistence.pageSemanticEquality = equalPersistentDefeat(
    report.persistence.beforePageReload,
    report.persistence.afterPageReloadEntered,
  );
  requireCondition(report.persistence.pageSemanticEquality,
    'Defeated truth drifted across the page reload');
  await page.waitForTimeout(1_000);
  report.instrumentation.afterPageReload = await readInstrumentation();
  report.persistence.postReloadCombatReceiptCount = report.instrumentation.afterPageReload.combat.receiptCount;
  requireCondition(report.persistence.postReloadCombatReceiptCount === 0,
    'Reloading persistent Defeated truth replayed combat aggro');
  report.runtime.finalAfterPageReload = compactState(await readState());
  report.runtime.actualMeasuredDurationMs = measuredElapsed();
  await assertTextStateParity('after-page-reload-entered');
} catch (error) {
  addFailure('harness-fatal', error instanceof Error ? error.message : String(error), {
    stack: error instanceof Error ? error.stack : null,
  });
} finally {
  await releaseAllKeys();
  if (benchmarkStartedAt !== null && report.runtime.actualMeasuredDurationMs === 0) {
    report.runtime.actualMeasuredDurationMs = measuredElapsed();
  }
  if (page && !page.isClosed()) {
    try {
      if (!report.runtime.finalAfterPageReload) report.runtime.finalAfterPageReload = compactState(await readState());
      if (!report.instrumentation.afterPageReload) report.instrumentation.afterPageReload = await readInstrumentation();
    } catch {
      // Browser failure evidence already explains an unavailable final sample.
    }
  }
  report.traversal.uniqueChunks = [...uniqueChunks].sort(compareChunkKeys);
  validateRun();
  report.completedAt = new Date().toISOString();
  report.status = report.failures.length === 0 ? 'passed' : 'failed';
  if (browser) await browser.close();
  await writeFile(artifacts.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  process.stdout.write(`${JSON.stringify({
    status: report.status,
    report: report.artifacts.report,
    measuredDurationMs: report.runtime.actualMeasuredDurationMs,
    cycles: report.schedule.cycles.length,
    aggregate: report.schedule.aggregate,
    ownerReloadEqual: report.persistence.ownerSemanticEquality,
    pageReloadEqual: report.persistence.pageSemanticEquality,
    failures: report.failures.map(({ code, message }) => ({ code, message })),
  }, null, 2)}\n`);
  if (report.status !== 'passed') process.exitCode = 1;
}

async function navigateAndWaitForIntro(label) {
  const response = await page.goto(config.url, {
    waitUntil: 'domcontentloaded',
    timeout: config.readyTimeoutMs,
  });
  requireCondition(response !== null && response.status() < 400,
    `${label} navigation returned ${String(response?.status() ?? null)}`);
  await waitForReadyIntro(label);
}

async function waitForReadyIntro(label) {
  const deadline = performance.now() + config.readyTimeoutMs;
  while (performance.now() < deadline) {
    const ready = await page.evaluate(() => {
      if (!window.__ARDENT__ || typeof window.render_game_to_text !== 'function') return false;
      const state = window.__ARDENT__.getState();
      const button = document.querySelector('#enter-btn');
      return state.world.activeChunks.length === 25
        && state.world.queuedChunks.length === 0
        && state.world.continuityFailures.length === 0
        && button instanceof HTMLButtonElement
        && !button.disabled;
    });
    if (ready) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`Timed out waiting for ${label} intro readiness`);
}

async function enterThroughUi(label) {
  await page.locator('#enter-btn').click();
  report.input.uiEntryClicks += 1;
  await waitForState(
    (state) => state.mode === 'exploring' && state.action.state === 'Grounded',
    `${label} UI entry`,
    config.readyTimeoutMs,
    25,
  );
  await page.waitForTimeout(300);
  await assertTextStateParity(`${label}-entered`);
}

async function followFreshProductionRoute() {
  const start = await readState();
  const record = beginRouteRecord('fresh-spawn-to-far-pad', start);
  await navigateProductionPoints(ROUTE_WAYPOINTS, 'fresh-gate-to-near-pad', record);
  const near = await readState();
  requireCondition(distanceXZ(near.player, NEAR_PAD) <= 1.15
      && Math.abs(near.player.worldY - NEAR_PAD.y) <= 0.2,
  `Fresh route missed the near pad: ${JSON.stringify(compactPlayer(near.player))}`);
  record.grapple = await performTraversal({
    label: 'fresh-outbound',
    expectedAnchorId: FAR_ANCHOR,
    expectedStart: NEAR_PAD,
    expectedEnd: FAR_PAD,
    aimPoint: FAR_PAD,
  });
  finishRouteRecord(record, await readState());
  return record;
}

async function performFarPadPrewarm() {
  const before = await readState();
  requireCondition(distanceXZ(before.player, FAR_PAD) <= 0.5,
    'View/audio prewarm did not begin on the far pad');
  await page.waitForTimeout(1_500);
  const direction = chooseProductionDirection(
    COURT_RESET.x - before.player.worldX,
    COURT_RESET.z - before.player.worldZ,
  );
  for (const key of direction.keys) await keyDown(key, 'prewarm-dodge-direction');
  try {
    await pressProductionKey('KeyK', 'prewarm-audio-dodge');
  } finally {
    for (const key of [...direction.keys].reverse()) await keyUp(key, 'prewarm-dodge-direction');
  }
  await waitForState(
    (state) => state.action.state === 'Grounded',
    'prewarm dodge completion',
    config.actionTimeoutMs,
    12,
  );
  await page.waitForTimeout(3_000);
}

async function performProductionResetCycle(cycle) {
  const startedAtMs = measuredElapsed();
  const start = await readState();
  requireCondition(start.action.state === 'Grounded'
      && start.player.health === 3
      && start.combat.enemyHealth === 3
      && !start.combat.enemyDefeated,
  `Reset cycle ${cycle} began outside clean combat truth: ${JSON.stringify(compactState(start))}`);
  const cycleReceipt = await currentCombatReceipt();
  const hitCountAtStart = cycleReceipt.counts.hits;

  const dodge = await performDirectionalDodge(cycle);
  const interrupt = await performWardInterrupt(`reset-${cycle}`);
  const chain = await performTwoStepChain(`reset-${cycle}`);
  const damage = await takeThreeSourcedHitsAndRecover(cycle, hitCountAtStart);
  const end = await readState();
  requireCondition(end.action.state === 'Grounded'
      && end.player.health === 3
      && end.combat.enemyHealth === 3
      && !end.combat.enemyDefeated
      && distanceXZ(end.player, COURT_RESET) <= 0.05,
  `Reset cycle ${cycle} did not return exact court reset truth`);
  return {
    cycle,
    startedAtMs,
    completedAtMs: measuredElapsed(),
    dodge,
    interrupt,
    chain,
    damage,
    end: compactState(end),
  };
}

async function performDirectionalDodge(cycle) {
  const start = await readState();
  const startHealth = start.player.health;
  // Let the deterministic Approach stop at its authored 1.55-unit acquire
  // distance. Moving while the enemy closes can overshoot inside the 1.25-unit
  // strike reach and manufacture damage before the requested dodge edge.
  const ready = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Telegraph'
      && state.combat.phaseUpdate >= 39
      && state.combat.phaseUpdate <= 40
      && state.player.health === startHealth
      && distanceXZ(state.player, state.combat.enemyPosition) >= 1.25
      && distanceXZ(state.player, state.combat.enemyPosition) <= 1.65,
    `reset ${cycle} safe Telegraph dodge window`,
    config.actionTimeoutMs,
    2,
  );
  const beforeHealth = ready.player.health;
  const sequenceBefore = ready.combat.enemyAttackSequenceId;
  const direction = chooseInvulnerableContactDodgeDirection(ready);
  for (const key of direction.keys) await keyDown(key, `reset-${cycle}-dodge-direction`);
  try {
    await pressProductionKey('KeyK', `reset-${cycle}-directional-dodge`);
  } finally {
    for (const key of [...direction.keys].reverse()) await keyUp(key, `reset-${cycle}-dodge-direction`);
  }
  await waitForState(
    (state) => state.action.state === 'Dodging',
    `reset ${cycle} production Dodging`,
    config.actionTimeoutMs,
    4,
  );
  const contact = await waitForState(
    (state) => state.player.health === beforeHealth
      && state.combat.lastEvent?.kind === 'enemy-contact'
      && state.combat.lastEvent.outcome === 'invulnerable'
      && state.combat.enemyAttackSequenceId > sequenceBefore,
    `reset ${cycle} invulnerable contact`,
    config.actionTimeoutMs,
    4,
  );
  const event = contact.combat.lastEvent;
  await waitForState(
    (state) => state.action.state === 'Grounded',
    `reset ${cycle} dodge recovery`,
    config.actionTimeoutMs,
    8,
  );
  return {
    key: 'KeyK',
    directionKeys: [...direction.keys],
    sequenceId: event.sequenceId,
    outcome: event.outcome,
    healthBefore: beforeHealth,
    healthAfter: contact.player.health,
  };
}

function chooseInvulnerableContactDodgeDirection(state) {
  const facingLength = Math.hypot(state.combat.enemyFacing.x, state.combat.enemyFacing.z);
  requireCondition(facingLength > 0, 'Enemy facing was unavailable for the dodge proof');
  const facingX = state.combat.enemyFacing.x / facingLength;
  const facingZ = state.combat.enemyFacing.z / facingLength;
  const predictedDistance = 0.54;
  const forwardReach = 1.25;
  const halfWidth = 0.6;
  return PRODUCTION_DIRECTIONS.reduce((best, candidate) => {
    const predictedX = state.player.worldX + candidate.worldX * predictedDistance;
    const predictedZ = state.player.worldZ + candidate.worldZ * predictedDistance;
    const relativeX = predictedX - state.combat.enemyPosition.x;
    const relativeZ = predictedZ - state.combat.enemyPosition.z;
    const forward = relativeX * facingX + relativeZ * facingZ;
    const lateral = Math.abs(relativeX * -facingZ + relativeZ * facingX);
    const margin = Math.min(forward, forwardReach - forward, halfWidth - lateral);
    return margin > best.margin ? { direction: candidate, margin } : best;
  }, { direction: PRODUCTION_DIRECTIONS[0], margin: Number.NEGATIVE_INFINITY }).direction;
}

async function performDodgeAway(before, label) {
  requireCondition(before.action.state === 'Grounded',
    `${label} dodge proof requires Grounded, saw ${before.action.state}`);
  const contactDistance = distanceXZ(before.player, before.combat.enemyPosition);
  requireCondition(contactDistance >= 1.25 && contactDistance <= 1.65,
    `${label} dodge proof began at invalid ${contactDistance.toFixed(3)} unit contact range`);
  const contactDirection = chooseProductionDirection(
    before.combat.enemyPosition.x - before.player.worldX,
    before.combat.enemyPosition.z - before.player.worldZ,
  );
  for (const key of contactDirection.keys) await keyDown(key, `${label}-dodge-direction`);
  try {
    await keyDown('KeyK', `${label}-directional-dodge`);
    await waitForState(
      (state) => state.action.state === 'Dodging',
      `${label} production KeyK Dodging`,
      config.actionTimeoutMs,
      2,
    );
  } finally {
    await keyUp('KeyK', `${label}-directional-dodge`);
    for (const key of [...contactDirection.keys].reverse()) {
      await keyUp(key, `${label}-dodge-direction`);
    }
  }
  return contactDirection;
}

async function waitForInvulnerableContact(invulnerableCountBefore, label) {
  const receipt = await waitForCombatReceipt(
    (candidate) => candidate.receiptId === activeCombatReceiptId
      && candidate.counts.invulnerableEnemyHits > invulnerableCountBefore,
    `${label} invulnerable enemy contact receipt evidence`,
  );
  const hit = receipt.recent.hits.values.filter(isEnemyInvulnerableHit).at(-1);
  requireCondition(hit !== undefined,
    `${label} invulnerable contact evidence disappeared from the receipt`);
  return hit;
}

function isEnemyInvulnerableHit(hit) {
  return hit.sourceId === ENEMY_ID
    && hit.targetId === 'player'
    && hit.result === 'invulnerable'
    && hit.dodgeInvulnerable === true
    && hit.healthBefore === hit.healthAfter;
}

async function performWardInterrupt(label) {
  await waitForState(
    (state) => state.action.state === 'Grounded',
    `${label} Grounded before ward setup`,
    config.actionTimeoutMs,
    8,
  );
  const aimState = await readState();
  requireCondition(distanceXZ(aimState.player, aimState.combat.enemyPosition) <= 7,
    `${label} dodge settlement left the authored combat-socket range`);
  await orientTowardPoint(aimState.combat.enemyPosition, `${label}-ward-facing`);
  const ready = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Telegraph'
      && state.combat.wardWindow?.open === true
      && state.combat.socketEligible
      && state.combat.socketId !== null
      && state.combat.socketDigest !== null,
    `${label} legal ward window`,
    config.actionTimeoutMs,
    4,
  );
  const playerBefore = compactPlayer(ready.player);
  const enemyBefore = { ...ready.combat.enemyPosition };
  await pressProductionKey('Space', `${label}-ward-interrupt`);
  const firing = await waitForState(
    (state) => state.action.state === 'Firing'
      && state.action.lockedTargetKind === 'fixed-combat-socket'
      && state.action.lockedTargetId === ready.combat.socketId,
    `${label} combat socket flight`,
    config.actionTimeoutMs,
    2,
  );
  const staggered = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Staggered'
      && state.combat.enemyHealth === 3,
    `${label} no-damage Staggered`,
    config.actionTimeoutMs,
    4,
  );
  requireCondition(distanceXZ(playerBefore, staggered.player) <= 0.05
      && distanceXZ(enemyBefore, staggered.combat.enemyPosition) <= 0.001,
  `${label} combat interrupt moved a body`);
  return {
    key: 'Space',
    targetKind: firing.action.lockedTargetKind,
    targetId: firing.action.lockedTargetId,
    targetDigest: firing.action.lockedTargetDigest,
    wardUpdate: ready.combat.wardWindow.currentUpdate,
    playerDisplacement: round(distanceXZ(playerBefore, staggered.player)),
    enemyDisplacement: round(distanceXZ(enemyBefore, staggered.combat.enemyPosition)),
    enemyHealthAfter: staggered.combat.enemyHealth,
  };
}

async function performTwoStepChain(label) {
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Staggered'
      && state.combat.phaseUpdate <= 24
      && state.combat.hitstopRemainingUpdates === 0,
    `${label} vulnerable chain window`,
    config.actionTimeoutMs,
    4,
  );
  await moveNearEnemy(0.9, `${label}-chain-range`, 90);
  const before = await readState();
  requireCondition(before.action.state === 'Grounded'
      && before.combat.phase === 'Staggered'
      && before.combat.phaseUpdate <= 38
      && distanceXZ(before.player, before.combat.enemyPosition) <= 1.05,
  `${label} did not establish a close Staggered damage window`);
  const receiptBefore = await currentCombatReceipt();
  const hitCountBefore = receiptBefore.counts.hits;
  const primaryEdgeCountBefore = receiptBefore.counts.primaryPressEdges;
  await pressProductionKey('KeyJ', `${label}-primary-step-1`);
  const queueWindow = await waitForPrimaryChainQueueWindow(
    `${label} first primary queue window`,
  );
  const sequenceId = queueWindow.sequenceId;
  await pressProductionKey('KeyJ', `${label}-primary-step-2-buffer`);
  await waitForCombatReceipt(
    (candidate) => {
      if (candidate.receiptId !== receiptBefore.receiptId
        || candidate.counts.primaryPressEdges < primaryEdgeCountBefore + 2) return false;
      const damages = recentValuesSince(candidate.recent.hits, hitCountBefore).filter((hit) => (
        hit.targetId === ENEMY_ID
          && hit.result === 'damage'
          && hit.sequenceId === sequenceId
      ));
      return damages.some((hit) => hit.stepIndex === 1)
        && damages.some((hit) => hit.stepIndex === 2);
    },
    `${label} exact durable primary chain evidence`,
  );
  const settled = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.enemyHealth === 1,
    `${label} two-hit chain settlement`,
    config.actionTimeoutMs,
    5,
  );
  return {
    key: 'KeyJ',
    sequenceId,
    queueObserved: true,
    queueWindow,
    enemyHealthBefore: 3,
    enemyHealthAfter: settled.combat.enemyHealth,
  };
}

async function prepareNoInterruptRecoveryWindow(label) {
  const receiptBefore = await currentCombatReceipt();
  const hitCountBefore = receiptBefore.counts.hits;
  const primaryEdgeCountBefore = receiptBefore.counts.primaryPressEdges;
  const stagingWindow = await waitForState(
    (state) => state.action.state === 'Grounded'
      && (state.combat.phase === 'Recovery' || state.combat.phase === 'Approach'),
    `${label} pre-Telegraph staging window`,
    config.actionTimeoutMs,
    3,
  );
  const stagingDistance = distanceXZ(stagingWindow.player, stagingWindow.combat.enemyPosition);
  if (stagingDistance > 0.62) {
    await moveNearEnemy(0.58, `${label}-radial-prestage`, 18);
  }
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && Math.hypot(state.player.velocityX, state.player.velocityZ) <= 0.08,
    `${label} radial prestage settle`,
    config.actionTimeoutMs,
    3,
  );
  const tell = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Telegraph'
      && state.combat.phaseUpdate >= 2
      && state.combat.phaseUpdate <= 8,
    `${label} early Telegraph`,
    config.actionTimeoutMs,
    3,
  );
  const expectedSequence = tell.combat.enemyAttackSequenceId + 1;
  const healthBefore = tell.player.health;
  // Telegraph owns a fixed facing, but the debug presentation may still be a
  // render behind at the Approach -> Telegraph seam. Derive the identical
  // simulation direction from the settled bodies after two Telegraph ticks.
  const lockedFacingX = tell.player.worldX - tell.combat.enemyPosition.x;
  const lockedFacingZ = tell.player.worldZ - tell.combat.enemyPosition.z;
  const lockedFacingLength = Math.hypot(lockedFacingX, lockedFacingZ);
  requireCondition(lockedFacingLength > 0,
    `${label} early Telegraph did not expose a locked enemy facing`);
  const lockedFacing = {
    x: lockedFacingX / lockedFacingLength,
    z: lockedFacingZ / lockedFacingLength,
  };
  const crossingDirection = chooseProductionDirection(
    tell.combat.enemyPosition.x - tell.player.worldX,
    tell.combat.enemyPosition.z - tell.player.worldZ,
  );
  let crossedBehind = null;
  let crossedLockedForward = null;
  for (const key of crossingDirection.keys) {
    await keyDown(key, `${label}-cross-locked-axis`);
  }
  try {
    const crossingDeadline = performance.now() + config.actionTimeoutMs;
    while (performance.now() < crossingDeadline) {
      const state = await readState();
      requireCondition(state.action.state === 'Grounded'
          && state.combat.phase === 'Telegraph'
          && state.combat.enemyAttackSequenceId === tell.combat.enemyAttackSequenceId
          && state.combat.phaseUpdate <= 28,
      `${label} did not cross the locked attack axis during Telegraph`);
      const relativeX = state.player.worldX - tell.combat.enemyPosition.x;
      const relativeZ = state.player.worldZ - tell.combat.enemyPosition.z;
      const lockedForward = relativeX * lockedFacing.x + relativeZ * lockedFacing.z;
      if (lockedForward <= -0.15) {
        crossedBehind = state;
        crossedLockedForward = lockedForward;
        break;
      }
      await page.waitForTimeout(6);
    }
  } finally {
    for (const key of [...crossingDirection.keys].reverse()) {
      await keyUp(key, `${label}-cross-locked-axis`);
    }
  }
  requireCondition(crossedBehind !== null && crossedLockedForward !== null,
    `${label} never crossed behind the locked enemy attack axis`);

  // Bind this handoff to the exact compact outside-volume contact before its
  // three-update Active tail enters Recovery. The completed receipt still
  // proves the same contact again after both production primary edges.
  const stagedContactReceipt = await waitForCombatReceipt(
    (candidate) => candidate.receiptId === receiptBefore.receiptId
      && candidate.counts.hits > hitCountBefore
      && recentValuesSince(candidate.recent.hits, hitCountBefore).some((hit) => (
        hit.sourceId === ENEMY_ID
          && hit.targetId === 'player'
          && hit.sequenceId === expectedSequence
          && hit.result === 'outside-volume'
          && hit.healthBefore === healthBefore
          && hit.healthAfter === healthBefore
      )),
    `${label} compact attributable outside-volume contact`,
  );
  const retainedContact = recentValuesSince(stagedContactReceipt.recent.hits, hitCountBefore)
    .find((hit) => hit.sourceId === ENEMY_ID
      && hit.targetId === 'player'
      && hit.sequenceId === expectedSequence
      && hit.result === 'outside-volume'
      && hit.healthBefore === healthBefore
      && hit.healthAfter === healthBefore);
  requireCondition(retainedContact !== undefined,
    `${label} compact contact evidence disappeared before Recovery`);
  let counter = await waitForLightweightState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Recovery'
      && state.combat.phaseUpdate <= 3
      && state.combat.enemyAttackSequenceId === expectedSequence
      && state.player.health === healthBefore,
    `${label} exact unchanged-health Recovery`,
    config.actionTimeoutMs,
    2,
  );
  const counterAimX = counter.combat.enemyPosition.x - counter.player.worldX;
  const counterAimZ = counter.combat.enemyPosition.z - counter.player.worldZ;
  const counterDirection = chooseProductionDirection(counterAimX, counterAimZ);
  await holdProductionKeys(counterDirection.keys, 18, `${label}-counter-facing`);
  counter = await readState();
  const counterPose = (state) => {
    const aimX = state.combat.enemyPosition.x - state.player.worldX;
    const aimZ = state.combat.enemyPosition.z - state.player.worldZ;
    const aimDistance = Math.hypot(aimX, aimZ);
    return {
      distance: aimDistance,
      facingDot: aimDistance <= 1e-9
        ? 1
        : state.action.facing.x * aimX / aimDistance
          + state.action.facing.z * aimZ / aimDistance,
    };
  };
  let pose = counterPose(counter);
  if (pose.distance > 1.08 || pose.facingDot < 0.90) {
    const correctionDirection = chooseProductionDirection(
      counter.combat.enemyPosition.x - counter.player.worldX,
      counter.combat.enemyPosition.z - counter.player.worldZ,
    );
    for (const key of correctionDirection.keys) {
      await keyDown(key, `${label}-counter-range-correction`);
    }
    try {
      counter = await waitForLightweightState(
        (state) => state.action.state === 'Grounded'
          && state.combat.phase === 'Recovery'
          && state.combat.phaseUpdate <= 6
          && state.combat.enemyAttackSequenceId === expectedSequence
          && state.player.health === healthBefore
          && counterPose(state).distance <= 1.08
          && counterPose(state).facingDot >= 0.90,
        `${label} bounded Recovery pose correction`,
        110,
        1,
      );
    } finally {
      for (const key of [...correctionDirection.keys].reverse()) {
        await keyUp(key, `${label}-counter-range-correction`);
      }
    }
    pose = counterPose(counter);
  }
  requireCondition(counter.player.health === healthBefore
      && counter.combat.phase === 'Recovery'
      && counter.combat.phaseUpdate <= 6
      && pose.distance <= 1.1
      && pose.facingDot >= 0.86,
  `${label} did not preserve a legal primary hit stance `
    + `(phase=${counter.combat.phase}:${counter.combat.phaseUpdate}, `
    + `distance=${pose.distance.toFixed(3)}, facingDot=${pose.facingDot.toFixed(3)}, `
    + `health=${counter.player.health}/${healthBefore})`);
  return {
    state: counter,
    receiptId: receiptBefore.receiptId,
    hitCountBefore,
    primaryEdgeCountBefore,
    expectedEnemySequenceId: expectedSequence,
    healthBefore,
    retainedContact: { ...retainedContact },
    lockedAxisCrossing: {
      phaseUpdate: crossedBehind.combat.phaseUpdate,
      lockedForward: round(crossedLockedForward),
      lockedFacing: { ...lockedFacing },
    },
  };
}

async function performRecoveryTwoStepChain(label) {
  const recovery = await prepareNoInterruptRecoveryWindow(`${label}-normal-chain`);
  await pressProductionKey('KeyJ', `${label}-normal-primary-chain-step-1`);
  const queueWindow = await waitForPrimaryChainQueueWindow(
    `${label} normal first primary queue window`,
  );
  await pressProductionKey('KeyJ', `${label}-normal-primary-chain-step-2-buffer`);
  const receipt = await waitForCombatReceipt(
    (candidate) => {
      if (candidate.receiptId !== recovery.receiptId
        || candidate.counts.primaryPressEdges < recovery.primaryEdgeCountBefore + 2) return false;
      const newHits = recentValuesSince(candidate.recent.hits, recovery.hitCountBefore);
      const outsideVolumeContact = newHits.find((hit) => hit.sourceId === ENEMY_ID
        && hit.targetId === 'player'
        && hit.sequenceId === recovery.expectedEnemySequenceId
        && hit.fixedUpdate === recovery.retainedContact.fixedUpdate
        && hit.result === 'outside-volume'
        && hit.healthBefore === recovery.healthBefore
        && hit.healthAfter === recovery.healthBefore);
      const damages = newHits.filter((hit) => (
        hit.targetId === ENEMY_ID
          && hit.result === 'damage'
          && hit.sequenceId === queueWindow.sequenceId
      ));
      return outsideVolumeContact !== undefined
        && damages.some((hit) => hit.stepIndex === 1)
        && damages.some((hit) => hit.stepIndex === 2);
    },
    `${label} normal legal two-step primary chain`,
  );
  const newHits = recentValuesSince(receipt.recent.hits, recovery.hitCountBefore);
  const contact = newHits.find((hit) => hit.sourceId === ENEMY_ID
    && hit.targetId === 'player'
    && hit.sequenceId === recovery.expectedEnemySequenceId
    && hit.fixedUpdate === recovery.retainedContact.fixedUpdate);
  requireCondition(contact?.result === 'outside-volume'
      && contact.healthBefore === recovery.healthBefore
      && contact.healthAfter === recovery.healthBefore,
  `${label} exact staged contact was not the durable outside-volume miss`);
  const damages = newHits.filter((hit) => (
    hit.targetId === ENEMY_ID && hit.result === 'damage'
  ));
  const stepOne = damages.find((hit) => hit.stepIndex === 1);
  const stepTwo = damages.find((hit) => hit.stepIndex === 2
    && hit.sequenceId === stepOne?.sequenceId);
  requireCondition(stepOne !== undefined && stepTwo !== undefined,
    `${label} normal two-step chain did not retain both damage steps`);
  const settled = await waitForState(
    (state) => state.action.state === 'Grounded' && state.combat.enemyHealth === 1,
    `${label} normal two-step chain settlement`,
    config.actionTimeoutMs,
    3,
  );
  return {
    key: 'KeyJ',
    sequenceId: stepOne.sequenceId,
    stepOne,
    stepTwo,
    lockedAxisCrossing: recovery.lockedAxisCrossing,
    outsideVolumeContact: {
      sequenceId: contact.sequenceId,
      result: contact.result,
      sourceId: contact.sourceId,
      targetId: contact.targetId,
      healthBefore: contact.healthBefore,
      healthAfter: contact.healthAfter,
    },
    enemyHealthAfter: settled.combat.enemyHealth,
  };
}

async function waitForPrimaryChainQueueWindow(label) {
  const handle = await page.waitForFunction(() => {
    const state = window.__ARDENT__.getState();
    const update = state.action.combatPhaseUpdate;
    const legalWindow = (state.action.state === 'AttackActive' && update !== null && update >= 1)
      || (state.action.state === 'AttackRecovery'
        && update !== null
        && update <= 3);
    if (!legalWindow
      || state.combat.playerAttackStepIndex !== 1
      || state.combat.playerAttackSequenceId === null) return false;
    return {
      sequenceId: state.combat.playerAttackSequenceId,
      actionState: state.action.state,
      phaseUpdate: update,
    };
  }, undefined, { timeout: config.actionTimeoutMs, polling: 'raf' });
  const result = await handle.jsonValue();
  await handle.dispose();
  requireCondition(result !== false && result !== null,
    `${label} did not expose a legal primary buffer window`);
  return result;
}

async function performRecoveryFinishingStrike(label) {
  const opening = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Telegraph'
      && state.combat.phaseUpdate <= 18
      && state.combat.enemyHealth === 1,
    `${label} normal finisher early Telegraph`,
    config.actionTimeoutMs,
    2,
  );
  const openingSequence = opening.combat.enemyAttackSequenceId;
  const ready = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Telegraph'
      && state.combat.phaseUpdate >= 36
      && state.combat.phaseUpdate <= 37
      && state.combat.enemyAttackSequenceId === openingSequence
      && distanceXZ(state.player, state.combat.enemyPosition) <= 1.10,
    `${label} normal finisher same-Telegraph strike window`,
    config.actionTimeoutMs,
    2,
  );
  const dx = ready.combat.enemyPosition.x - ready.player.worldX;
  const dz = ready.combat.enemyPosition.z - ready.player.worldZ;
  const distance = Math.hypot(dx, dz);
  const facingDot = ready.action.facing.x * dx / distance
    + ready.action.facing.z * dz / distance;
  requireCondition(distance <= 1.10 && facingDot >= 0.86,
  `${label} normal finisher lacked a legal same-Telegraph strike stance `
    + `(phase=${ready.combat.phase}:${ready.combat.phaseUpdate}, `
    + `distance=${distance.toFixed(3)}, facingDot=${facingDot.toFixed(3)})`);
  await pressProductionKey('KeyJ', `${label}-normal-finishing-primary`);
  const defeated = await waitForState(
    (state) => state.combat.phase === 'Defeated'
      && state.combat.enemyDefeated
      && state.combat.enemyHealth === 0,
    `${label} persistent watcher defeat`,
    config.actionTimeoutMs,
    3,
  );
  return { defeated, openingSequence };
}

async function takeThreeSourcedHitsAndRecover(cycle, hitCountAtStart) {
  const hits = [];
  const evidenceAtStart = await readCombatCoordination();
  const resetCountBefore = evidenceAtStart.counts.resetEvents;
  while (hits.length < 3) {
    const retainedBefore = await readCombatCoordination();
    const retainedCycleHits = recentValuesSince(retainedBefore.recent.hits, hitCountAtStart)
      .filter(isDamagingEnemyHit)
      .slice(0, 3);
    while (hits.length < retainedCycleHits.length) {
      const retainedHit = retainedCycleHits[hits.length];
      hits.push({
        ordinal: hits.length + 1,
        fixedUpdate: retainedHit.fixedUpdate,
        sourceId: ENEMY_ID,
        sequenceId: retainedHit.sequenceId,
        healthBefore: retainedHit.healthBefore,
        healthAfter: retainedHit.healthAfter,
      });
    }
    if (hits.length >= 3) break;
    const ordinal = hits.length + 1;
    await waitForState(
      (state) => state.action.state === 'Grounded',
      `reset ${cycle} ready for sourced hit ${ordinal}`,
      config.actionTimeoutMs,
      4,
    );
    // Capture durable evidence before entering the next attack lane. Reading the
    // growing receipt in the final Telegraph updates can finish after contact,
    // which would incorrectly treat the just-landed hit as the new baseline.
    const beforeState = await readState();
    const beforeEvidence = await readCombatCoordination();
    const beforeHealth = beforeState.player.health;
    const hitCountBefore = beforeEvidence.counts.hits;
    await moveNearEnemy(0.46, `reset-${cycle}-take-hit-${ordinal}-close`, 24, true);
    const hit = await waitForCombatDamageEvidence(
      beforeHealth,
      hitCountBefore,
      `reset ${cycle} sourced hit ${ordinal}`,
    );
    hits.push({
      ordinal,
      fixedUpdate: hit.fixedUpdate,
      sourceId: ENEMY_ID,
      sequenceId: hit.sequenceId,
      healthBefore: hit.healthBefore,
      healthAfter: hit.healthAfter,
    });
  }
  // Capture the stable live reset before asking the growing receipt for proof.
  // By cycle six the full ledger is several MB and crossing it can consume the
  // entire next-life safety window. This state-only poll cannot miss the reset
  // while protocol serialization catches up.
  const reset = await waitForLightweightState(
    (state) => state.action.state === 'Grounded'
      && state.player.health === 3
      && state.combat.enemyHealth === 3
      && !state.combat.enemyDefeated
      && distanceXZ(state.player, COURT_RESET) <= 0.05,
    `reset ${cycle} production player-zero-health reset`,
    config.actionTimeoutMs,
    2,
  );
  const retained = await waitForCompactCombatResetEvidence(
    resetCountBefore,
    hits.at(-1)?.fixedUpdate,
    `reset ${cycle} retained player-zero-health event`,
  );
  requireCondition(retained.resetEvent !== null
      && retained.lethalHit !== null
      && retained.recoveringPhase !== null,
  `Reset ${cycle} receipt omitted the lethal-hit Recovering cadence`);
  return {
    hits,
    resetEvent: { ...retained.resetEvent },
    resetPoint: compactPlayer(reset.player),
  };
}

async function performPersistentDefeat() {
  const startedAtMs = measuredElapsed();
  // The final encounter life is deliberately the normal path: read and dodge
  // the tell, then defeat with the two-step primary chain plus one finisher.
  // The ten prior reset lives separately prove the ward interrupt.
  const receiptBefore = await currentCombatReceipt();
  const interruptCountBefore = receiptBefore.counts.grappleInterruptEvents;
  const dodge = await performDirectionalDodge('final-defeat-no-interrupt');
  const chain = await performRecoveryTwoStepChain('final-defeat');
  const finishingStrike = await performRecoveryFinishingStrike('final-defeat');
  const defeated = finishingStrike.defeated;
  const receiptAfter = await currentCombatReceipt();
  const interruptCountAfter = receiptAfter.counts.grappleInterruptEvents;
  requireCondition(interruptCountAfter === interruptCountBefore,
    'Normal no-interrupt defeat path recorded an unexpected grapple interrupt');
  return {
    startedAtMs,
    completedAtMs: measuredElapsed(),
    path: 'normal-no-interrupt',
    dodge,
    interrupt: null,
    chain,
    finishingStrike: {
      key: 'KeyJ',
      openingSequence: finishingStrike.openingSequence,
      interruptCountBefore,
      interruptCountAfter,
    },
    finishingKey: 'KeyJ',
    final: compactState(defeated),
  };
}

async function performDefeatedTraversalRegression() {
  const started = await readState();
  const record = beginRouteRecord('defeated-return-unload-outbound', started);
  await navigateProductionPoints(
    REVERSE_COURT_ROUTE,
    'defeated-court-to-far-pad',
    record,
  );
  const atFar = await readState();
  requireCondition(distanceXZ(atFar.player, FAR_PAD) <= 1.2,
    `Defeated traversal missed the far pad: ${JSON.stringify(compactPlayer(atFar.player))}`);
  const returning = await performTraversal({
    label: 'defeated-return-grapple',
    expectedAnchorId: RETURN_ANCHOR,
    expectedStart: FAR_PAD,
    expectedEnd: NEAR_PAD,
    aimPoint: NEAR_PAD,
  });

  await navigateProductionPoints(
    [...ROUTE_WAYPOINTS].reverse(),
    'defeated-near-pad-to-gate',
    record,
  );
  await navigateProductionPoints(
    OWNER_UNLOAD_ROUTE,
    'defeated-gate-to-owner-unload',
    record,
  );
  const unloaded = await waitForState(
    (state) => state.combat.resident === false
      && state.combat.phase === 'Defeated'
      && state.combat.enemyHealth === 0,
    'defeated owner chunk unload',
    config.persistenceTimeoutMs,
    20,
  );
  report.traversal.ownerUnload = {
    player: compactPlayer(unloaded.player),
    ownerChunkKey: OWNER_CHUNK_KEY,
    resident: unloaded.combat.resident,
    stateDigest: unloaded.combat.stateDigest,
  };

  await navigateProductionPoints(
    [...OWNER_UNLOAD_ROUTE].reverse(),
    'defeated-owner-unload-to-gate',
    record,
  );
  await navigateProductionPoints(
    ROUTE_WAYPOINTS,
    'defeated-gate-to-near-pad',
    record,
  );
  const reloadedBeforeOutbound = await waitForState(
    (state) => state.combat.resident
      && state.combat.phase === 'Defeated'
      && state.combat.enemyHealth === 0,
    'defeated owner chunk reload',
    config.persistenceTimeoutMs,
    20,
  );
  report.traversal.ownerReload = {
    player: compactPlayer(reloadedBeforeOutbound.player),
    ownerChunkKey: OWNER_CHUNK_KEY,
    resident: reloadedBeforeOutbound.combat.resident,
    stateDigest: reloadedBeforeOutbound.combat.stateDigest,
  };

  const outbound = await performTraversal({
    label: 'defeated-outbound-grapple',
    expectedAnchorId: FAR_ANCHOR,
    expectedStart: NEAR_PAD,
    expectedEnd: FAR_PAD,
    aimPoint: FAR_PAD,
  });
  await navigateProductionPoints(
    [
      ...SUPPORTED_COURT_APPROACH,
      Object.freeze({ x: COURT_RESET.x, z: COURT_RESET.z, tolerance: 0.2 }),
    ],
    'defeated-far-pad-to-court',
    record,
  );
  const court = await waitForState(
    (state) => state.combat.resident
      && state.combat.phase === 'Defeated'
      && state.combat.enemyHealth === 0
      && distanceXZ(state.player, COURT_RESET) <= 0.5,
    'defeated court return',
    config.persistenceTimeoutMs,
    20,
  );
  finishRouteRecord(record, court);
  return {
    return: returning,
    outbound,
    startCrossings: record.startCrossings,
    endCrossings: record.endCrossings,
    crossingDelta: record.crossingDelta,
    ownerUnloadObserved: report.traversal.ownerUnload,
    ownerReloadObserved: report.traversal.ownerReload,
  };
}

async function performTraversal(plan) {
  const before = await readState();
  requireCondition(before.action.state === 'Grounded',
    `${plan.label} began in ${before.action.state}`);
  requireCondition(distanceXZ(before.player, plan.expectedStart) <= 1.2,
    `${plan.label} began away from its authored pad`);
  const beforeLedger = await readInstrumentation();
  const beforeIds = new Set(beforeLedger.grapple.receipts.map((receipt) => receipt.id));
  await orientTowardPoint(plan.aimPoint, `${plan.label}-aim`);
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.action.selectedAnchorId === plan.expectedAnchorId
      && state.action.eligible,
    `${plan.label} target eligibility`,
    config.actionTimeoutMs,
    10,
  );
  await pressProductionKey('Space', `${plan.label}-production-grapple`);
  await waitForState(
    (state) => state.action.lockedTargetId === plan.expectedAnchorId
      && ['Firing', 'Pulling', 'Landing'].includes(state.action.state),
    `${plan.label} immutable traversal lock`,
    config.actionTimeoutMs,
    6,
  );
  const landed = await waitForState(
    (state) => state.action.state === 'Grounded'
      && distanceXZ(state.player, plan.expectedEnd) <= 0.5,
    `${plan.label} authored landing`,
    config.actionTimeoutMs,
    10,
  );
  await page.waitForTimeout(700);
  const afterLedger = await readInstrumentation();
  const receipt = afterLedger.grapple.receipts.find((candidate) => (
    !beforeIds.has(candidate.id)
      && candidate.status === 'completed'
      && candidate.selection?.anchorId === plan.expectedAnchorId
      && candidate.outcome.completionKind === 'traversal'
  ));
  requireCondition(receipt !== undefined,
    `${plan.label} did not produce one completed production traversal receipt`);
  requireCondition(receipt.inputSource === 'keyboard'
      && receipt.outcome.failureReason === 'none'
      && receipt.phases.pull !== null
      && receipt.phases.landing !== null,
  `${plan.label} traversal receipt lacked pull/landing truth`);
  return {
    label: plan.label,
    receiptId: receipt.id,
    anchorId: receipt.selection.anchorId,
    start: receipt.player.start,
    final: receipt.player.final,
    completionKind: receipt.outcome.completionKind,
    landed: compactPlayer(landed.player),
  };
}

async function navigateProductionPoints(points, label, routeRecord = null) {
  const routeDeadline = performance.now() + config.routeTimeoutMs;
  for (const [index, target] of points.entries()) {
    const waypoint = {
      label,
      index: index + 1,
      target: { ...target },
      pulses: 0,
      finalDistance: null,
    };
    routeRecord?.waypoints.push(waypoint);
    let bestDistance = Number.POSITIVE_INFINITY;
    let stalledPulses = 0;
    while (performance.now() < routeDeadline) {
      const state = await readObservedState(`${label}-${index + 1}`);
      requireCondition(state.action.state === 'Grounded',
        `${label} entered ${state.action.state} at waypoint ${index + 1}`);
      const dx = target.x - state.player.worldX;
      const dz = target.z - state.player.worldZ;
      const distance = Math.hypot(dx, dz);
      if (distance <= target.tolerance) {
        waypoint.finalDistance = round(distance);
        break;
      }
      if (distance < bestDistance - 0.02) {
        bestDistance = distance;
        stalledPulses = 0;
      } else {
        stalledPulses += 1;
      }
      requireCondition(stalledPulses < 50,
        `${label} stalled ${distance.toFixed(3)} units from waypoint ${index + 1}`);
      const direction = chooseProductionDirection(dx, dz);
      await holdProductionKeys(direction.keys, config.routePulseMs, `${label}-${index + 1}`);
      await page.waitForTimeout(config.routeSettleMs);
      waypoint.pulses += 1;
    }
    requireCondition(waypoint.finalDistance !== null,
      `${label} timed out at waypoint ${index + 1}`);
  }
}

function beginRouteRecord(label, state) {
  const record = {
    label,
    start: compactPlayer(state.player),
    end: null,
    startCrossings: state.world.crossedBoundaries,
    endCrossings: null,
    crossingDelta: 0,
    waypoints: [],
    grapple: null,
  };
  report.traversal.records.push(record);
  return record;
}

function finishRouteRecord(record, state) {
  record.end = compactPlayer(state.player);
  record.endCrossings = state.world.crossedBoundaries;
  record.crossingDelta = record.endCrossings - record.startCrossings;
}

async function moveNearEnemy(
  stopDistance,
  label,
  pulseMs = 24,
  acceptCombatContact = false,
) {
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const state = await readObservedState(label);
    if (acceptCombatContact
      && (state.action.state === 'Hitstun'
        || state.action.state === 'Recovering')) {
      return state;
    }
    requireCondition(state.action.state === 'Grounded',
      `${label} requires Grounded, saw ${state.action.state}`);
    const distance = distanceXZ(state.player, state.combat.enemyPosition);
    if (distance <= stopDistance) {
      return state;
    }
    const direction = chooseProductionDirection(
      state.combat.enemyPosition.x - state.player.worldX,
      state.combat.enemyPosition.z - state.player.worldZ,
    );
    await holdProductionKeys(direction.keys, pulseMs, label);
    await page.waitForTimeout(pulseMs > 24 ? 5 : 18);
  }
  throw new Error(`${label} did not reach ${stopDistance} units from the enemy`);
}

async function moveAwayFromEnemy(stopDistance, label, pulseMs = 24) {
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const state = await readObservedState(label);
    if (state.action.state === 'Hitstun') {
      await page.waitForTimeout(12);
      continue;
    }
    requireCondition(state.action.state === 'Grounded',
      `${label} requires Grounded, saw ${state.action.state}`);
    const distance = distanceXZ(state.player, state.combat.enemyPosition);
    if (distance >= stopDistance) return state;
    const direction = chooseProductionDirection(
      state.player.worldX - state.combat.enemyPosition.x,
      state.player.worldZ - state.combat.enemyPosition.z,
    );
    await holdProductionKeys(direction.keys, pulseMs, label);
    await page.waitForTimeout(pulseMs > 24 ? 5 : 18);
  }
  throw new Error(`${label} did not open ${stopDistance} units from the enemy`);
}

async function moveToCombatPoint(
  target,
  label,
  pulseMs = 70,
  tolerance = 0.12,
  allowHitstun = true,
) {
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const state = await readObservedState(label);
    if (state.action.state === 'Hitstun' && allowHitstun) {
      await page.waitForTimeout(12);
      continue;
    }
    requireCondition(state.action.state === 'Grounded',
      `${label} requires Grounded, saw ${state.action.state}`);
    const dx = target.x - state.player.worldX;
    const dz = target.z - state.player.worldZ;
    if (Math.hypot(dx, dz) <= tolerance) return state;
    const direction = chooseProductionDirection(dx, dz);
    await holdProductionKeys(direction.keys, pulseMs, label);
    await page.waitForTimeout(5);
  }
  throw new Error(`${label} did not reach its combat point`);
}

async function orientTowardPoint(target, label, pulseMs = 42) {
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && Math.hypot(state.player.velocityX, state.player.velocityZ) <= 0.08,
    `${label} motion settle`,
    config.actionTimeoutMs,
    5,
  );
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const state = await readObservedState(`${label}-facing-${attempt + 1}`);
    const dx = target.x - state.player.worldX;
    const dz = target.z - state.player.worldZ;
    const length = Math.hypot(dx, dz);
    requireCondition(length > 0.01, `${label} target overlaps the player`);
    const facingDot = state.action.facing.x * dx / length + state.action.facing.z * dz / length;
    if (facingDot >= 0.92) return state;
    const direction = chooseProductionDirection(dx, dz);
    await holdProductionKeys(direction.keys, pulseMs, label);
    await page.waitForTimeout(12);
  }
  const final = await readObservedState(`${label}-facing-final`);
  const dx = target.x - final.player.worldX;
  const dz = target.z - final.player.worldZ;
  const length = Math.hypot(dx, dz);
  requireCondition(length > 0.01
      && final.action.facing.x * dx / length + final.action.facing.z * dz / length >= 0.86,
  `${label} could not establish a production-input facing`);
  return final;
}

async function waitForState(predicate, label, timeoutMs = config.actionTimeoutMs, pollMs = 8) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const state = await readObservedState(label);
    if (predicate(state)) return state;
    await page.waitForTimeout(pollMs);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function waitForLightweightState(
  predicate,
  label,
  timeoutMs = config.actionTimeoutMs,
  pollMs = 2,
) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const state = await readState();
    if (predicate(state)) return state;
    await page.waitForTimeout(pollMs);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function waitForCompletedCombatReceipt(receiptId) {
  await page.waitForTimeout(850);
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const coordination = await readCombatCoordination(receiptId);
    if (coordination.receiptStatus === 'completed') {
      const instrumentation = await readInstrumentation();
      const receipt = instrumentation.combat.receipts.find((candidate) => candidate.id === receiptId);
      requireCondition(receipt?.status === 'completed',
        `Combat receipt ${receiptId} compact/full completion truth diverged`);
      return receipt;
    }
    await page.waitForTimeout(500);
  }
  throw new Error(`Combat receipt ${receiptId} did not settle on exactly 30 frames`);
}

async function waitForCombatReceipt(predicate, label, timeoutMs = config.actionTimeoutMs) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const receipt = await readCombatCoordination();
    if (predicate(receipt)) return receipt;
    await page.waitForTimeout(12);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function currentCombatReceipt() {
  return readCombatCoordination();
}

async function waitForCombatDamageEvidence(beforeHealth, hitCountBefore, label) {
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const evidence = await readCombatCoordination();
    const hit = recentValuesSince(evidence.recent.hits, hitCountBefore)
      .find(isDamagingEnemyHit);
    if (hit) {
      requireCondition(hit.healthBefore === beforeHealth
          && hit.healthAfter === Math.max(0, beforeHealth - 1),
      `${label} carried an unexpected health delta`);
      return hit;
    }
    await page.waitForTimeout(8);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function readCombatCoordination(receiptId = activeCombatReceiptId) {
  requireCondition(typeof receiptId === 'string', 'Combat coordination receipt ID is unavailable');
  return page.evaluate(
    (id) => window.__ARDENT__.getCombatCoordination(id),
    receiptId,
  );
}

async function waitForCompactCombatResetEvidence(resetIndex, lethalFixedUpdate, label) {
  requireCondition(Number.isInteger(lethalFixedUpdate),
    `${label} requires the retained lethal fixed update`);
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const coordination = await readCombatCoordination();
    const resetEvent = coordination.counts.resetEvents > resetIndex
      ? coordination.recent.events.values.find((event) => event.kind === 'encounter-reset'
        && event.reason === 'player-zero-health'
        && event.fixedUpdate >= lethalFixedUpdate) ?? null
      : null;
    const lethalHit = coordination.recent.hits.values.find((hit) => isDamagingEnemyHit(hit)
      && hit.healthAfter === 0
      && hit.fixedUpdate === lethalFixedUpdate) ?? null;
    const recoveringPhase = coordination.recent.playerPhases.values.find(
      (phase) => phase.phase === 'Recovering'
        && phase.fixedUpdate >= lethalFixedUpdate
        && (resetEvent === null || phase.fixedUpdate <= resetEvent.fixedUpdate),
    ) ?? null;
    if (resetEvent !== null && lethalHit !== null && recoveringPhase !== null) {
      return { resetEvent, lethalHit, recoveringPhase };
    }
    await page.waitForTimeout(2);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function recentValuesSince(window, absoluteStart) {
  requireCondition(Number.isInteger(absoluteStart) && absoluteStart >= window.offset,
    `Compact combat history no longer retains absolute index ${absoluteStart}`);
  return window.values.slice(absoluteStart - window.offset);
}

function isDamagingEnemyHit(hit) {
  return hit.sourceId === ENEMY_ID
    && hit.targetId === 'player'
    && hit.result === 'damage';
}

async function waitUntilMeasuredOffset(offsetMs, label) {
  requireCondition(benchmarkStartedAt !== null, 'Measured benchmark clock never started');
  const deadline = benchmarkStartedAt + offsetMs;
  while (performance.now() < deadline) {
    const remaining = deadline - performance.now();
    await page.waitForTimeout(Math.max(1, Math.min(config.pollMs, remaining)));
    await readObservedState(label);
  }
}

async function waitForFreshRollingWindowAfterDiagnosticClone() {
  // getInstrumentation() is deliberately exact and can serialize a completed
  // multi-megabyte receipt. Let the interval containing that diagnostic read
  // commit before taking the baseline, then require a complete replacement
  // rolling window. Thresholds are checked once on the following exact snapshot;
  // this helper never waits for FPS or p95 to become favorable.
  await page.waitForTimeout(50);
  const baseline = await readState();
  const baselineMeasuredFrameCount = baseline.performance.measuredFrameCount;
  const startedAtMs = performance.now();
  const deadline = startedAtMs + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const state = await readState();
    const elapsedMs = performance.now() - startedAtMs;
    const newMeasuredFrames = state.performance.measuredFrameCount - baselineMeasuredFrameCount;
    const quiescent = state.action.state === 'Grounded'
      && state.combat.phase === 'Defeated'
      && state.combat.enemyDefeated
      && state.combat.resident
      && state.world.queuedChunks.length === 0;
    const rollingWindowReplaced = newMeasuredFrames >= FINAL_ROLLING_WINDOW_FRAMES
      && state.performance.sampleCount === FINAL_ROLLING_WINDOW_FRAMES
      && state.performance.warmupFramesRemaining === 0;
    if (elapsedMs >= FINAL_ROLLING_WINDOW_RECOVERY_MS
        && rollingWindowReplaced
        && quiescent) {
      return {
        minimumWaitMs: FINAL_ROLLING_WINDOW_RECOVERY_MS,
        requiredNewMeasuredFrames: FINAL_ROLLING_WINDOW_FRAMES,
        elapsedMs: round(elapsedMs),
        baselineMeasuredFrameCount,
        finalMeasuredFrameCount: state.performance.measuredFrameCount,
        newMeasuredFrames,
        sampleCount: state.performance.sampleCount,
        warmupFramesRemaining: state.performance.warmupFramesRemaining,
        quiescent,
      };
    }
    await page.waitForTimeout(50);
  }
  throw new Error(
    `Timed out replacing the final rolling frame window after diagnostic receipt serialization`,
  );
}

async function readState() {
  return page.evaluate(() => window.__ARDENT__.getState());
}

async function readObservedState(label) {
  const observation = await page.evaluate(() => {
    const state = window.__ARDENT__.getState();
    const perfText = document.querySelector('.perf-panel')?.textContent ?? '';
    const enemyMatch = perfText.match(/^enemy\s+(\d+)\b/m);
    return {
      state,
      documentVisibility: document.visibilityState,
      documentHasFocus: document.hasFocus(),
      activeElement: document.activeElement?.tagName ?? null,
      enemyInstances: enemyMatch ? Number(enemyMatch[1]) : null,
    };
  });
  observe(observation, label);
  return observation.state;
}

async function readInstrumentation() {
  return page.evaluate(() => window.__ARDENT__.getInstrumentation());
}

async function assertTextStateParity(label) {
  const parity = await page.evaluate(() => {
    const direct = window.__ARDENT__.getState();
    const rendered = JSON.parse(window.render_game_to_text());
    return { equal: JSON.stringify(direct) === JSON.stringify(rendered) };
  });
  report.parityChecks.push({ label, ...parity });
  requireCondition(parity.equal, `render_game_to_text diverged at ${label}`);
}

function observe(observation, label) {
  const state = observation.state;
  report.observations.count += 1;
  const activeCount = state.world.activeChunks.length;
  report.observations.minActiveChunks = report.observations.minActiveChunks === null
    ? activeCount
    : Math.min(report.observations.minActiveChunks, activeCount);
  report.observations.maxActiveChunks = report.observations.maxActiveChunks === null
    ? activeCount
    : Math.max(report.observations.maxActiveChunks, activeCount);
  report.observations.maxQueuedChunks = Math.max(
    report.observations.maxQueuedChunks,
    state.world.queuedChunks.length,
  );
  if (Number.isInteger(observation.enemyInstances)) {
    report.observations.maxEnemyInstances = Math.max(
      report.observations.maxEnemyInstances,
      observation.enemyInstances,
    );
  }
  const chunk = `${state.player.chunkX}:${state.player.chunkZ}`;
  uniqueChunks.add(chunk);
  const terrainProblems = [];
  if (activeCount !== EXPECTED_VISIBLE_CHUNKS) {
    terrainProblems.push(`active-visible-count:${activeCount}`);
  }
  if (!state.world.activeChunks.includes(chunk)) {
    terrainProblems.push(`player-chunk-not-active:${chunk}`);
  }
  if (!Number.isFinite(state.player.worldY)) {
    terrainProblems.push(`invalid-player-ground:${state.player.worldY}`);
  }
  if (terrainProblems.length > 0) {
    report.observations.missingVisibleTerrain.push({
      atMs: elapsed(),
      label,
      chunk,
      problems: terrainProblems,
      activeChunks: [...state.world.activeChunks],
      queuedChunks: [...state.world.queuedChunks],
    });
  }
  for (const failure of state.world.continuityFailures) {
    if (continuityFailures.has(failure)) continue;
    continuityFailures.add(failure);
    report.observations.continuityFailures.push({ atMs: elapsed(), label, failure });
  }
  if (observation.documentVisibility !== 'visible' || observation.documentHasFocus !== true) {
    report.observations.focusFailures.push({
      atMs: elapsed(),
      label,
      visibility: observation.documentVisibility,
      hasFocus: observation.documentHasFocus,
      activeElement: observation.activeElement,
    });
  }
  lastObservation = state;
}

async function pressProductionKey(key, label) {
  await keyDown(key, label);
  await page.waitForTimeout(34);
  await keyUp(key, label);
}

async function holdProductionKeys(keys, milliseconds, label) {
  for (const key of keys) await keyDown(key, label);
  try {
    await page.waitForTimeout(milliseconds);
  } finally {
    for (const key of [...keys].reverse()) await keyUp(key, label);
  }
}

async function keyDown(key, label) {
  if (heldKeys.has(key)) return;
  await page.keyboard.down(key);
  heldKeys.add(key);
  report.input.keyboardEventCount += 1;
}

async function keyUp(key, label) {
  if (!heldKeys.has(key)) return;
  await page.keyboard.up(key);
  heldKeys.delete(key);
  report.input.keyboardEventCount += 1;
}

async function releaseAllKeys() {
  if (!page || page.isClosed()) return;
  for (const key of [...heldKeys].reverse()) {
    try {
      await page.keyboard.up(key);
      report.input.keyboardEventCount += 1;
    } catch {
      // Preserve the first browser failure.
    }
    heldKeys.delete(key);
  }
}

function chooseProductionDirection(dx, dz) {
  const length = Math.hypot(dx, dz);
  if (length <= 0) return PRODUCTION_DIRECTIONS[0];
  const normalizedX = dx / length;
  const normalizedZ = dz / length;
  return PRODUCTION_DIRECTIONS.reduce((best, candidate) => (
    candidate.worldX * normalizedX + candidate.worldZ * normalizedZ
      > best.worldX * normalizedX + best.worldZ * normalizedZ
      ? candidate
      : best
  ));
}

function summarizeCombatReceipt(receipt) {
  // Enemy sequence IDs intentionally restart after each player-zero-health
  // encounter reset, so the authoritative count is the ordered start-event
  // count. Fixed update + sequence remains the unique per-run identity.
  const attackSequenceEvents = receipt.events
    .filter((event) => event.kind === 'enemy-attack-started');
  const attackSequenceKeys = attackSequenceEvents
    .map((event) => `${event.fixedUpdate}:${event.sequenceId}`);
  const damageBySequence = new Map();
  for (const hit of receipt.hits) {
    if (hit.result !== 'damage' || hit.targetId !== ENEMY_ID || hit.stepIndex === null) continue;
    const steps = damageBySequence.get(hit.sequenceId) ?? new Set();
    steps.add(hit.stepIndex);
    damageBySequence.set(hit.sequenceId, steps);
  }
  const chains = [...damageBySequence.entries()]
    .filter(([, steps]) => steps.has(1) && steps.has(2))
    .map(([sequenceId]) => sequenceId);
  const dodgeEdges = receipt.inputSamples.filter((sample) => sample.edges.dodge.pressed);
  const primaryEdges = receipt.inputSamples.filter((sample) => sample.edges.primary.pressed);
  const grappleEdges = receipt.inputSamples.filter((sample) => sample.edges.grapple.pressed);
  const interrupts = receipt.events.filter((event) => event.kind === 'grapple-interrupt');
  const resets = receipt.events.filter((event) => event.kind === 'encounter-reset');
  const invulnerableContacts = receipt.hits.filter((hit) => (
    hit.sourceId === ENEMY_ID
      && hit.targetId === 'player'
      && hit.result === 'invulnerable'
      && hit.dodgeInvulnerable
  ));
  const damagingEnemyContacts = receipt.hits.filter((hit) => (
    hit.sourceId === ENEMY_ID
      && hit.targetId === 'player'
      && hit.result === 'damage'
  ));
  return {
    receiptId: receipt.id,
    status: receipt.status,
    outcome: { ...receipt.outcome },
    enemyAttackSequenceCount: attackSequenceEvents.length,
    enemyAttackSequenceKeys: attackSequenceKeys,
    directionalDodgeEdges: dodgeEdges.length,
    primaryEdges: primaryEdges.length,
    primaryChainCount: chains.length,
    primaryChainSequenceIds: chains,
    grappleEdges: grappleEdges.length,
    wardInterruptCount: interrupts.length,
    playerZeroHealthResetCount: resets.filter((event) => event.reason === 'player-zero-health').length,
    debugResetCount: resets.filter((event) => event.reason === 'debug').length,
    invulnerableContactCount: invulnerableContacts.length,
    damagingEnemyContactCount: damagingEnemyContacts.length,
    grappleCrossReferenceCount: receipt.grappleAttempts.length,
    settledFrames: receipt.settledFrames,
    frameWindow: {
      status: receipt.frameWindow.status,
      intervalMs: { ...receipt.frameWindow.intervalMs },
      framesOver25Ms: receipt.frameWindow.framesOver25Ms,
    },
    reload: receipt.stateDigests.reload,
  };
}

function validateCombatSchedule(receipt) {
  const evidence = summarizeCombatReceipt(receipt);
  const expectedAttackSequences = Math.min(MINIMUM_ENEMY_ATTACK_SEQUENCES, config.resetCount);
  const expectedDirectionalDodges = Math.min(MINIMUM_DIRECTIONAL_DODGES, config.resetCount);
  const expectedPrimaryChains = Math.min(MINIMUM_PRIMARY_CHAINS, config.resetCount);
  const expectedWardInterrupts = Math.min(MINIMUM_WARD_INTERRUPTS, config.resetCount);
  const expectedPlayerZeroHealthResets = config.resetCount;
  const expectedDamagingEnemyContacts = config.resetCount * 3;
  requireCondition(receipt.classification === 'production-combat-encounter'
      && receipt.encounter.id === ENCOUNTER_ID
      && receipt.encounter.digest === ENCOUNTER_DIGEST
      && receipt.encounter.enemyId === ENEMY_ID
      && receipt.inputSource === 'keyboard',
  'Combat receipt identity/input authority is invalid');
  requireCondition(evidence.enemyAttackSequenceCount >= expectedAttackSequences,
    `Only ${evidence.enemyAttackSequenceCount} enemy attack sequences were recorded`);
  requireCondition(evidence.directionalDodgeEdges >= expectedDirectionalDodges,
    `Only ${evidence.directionalDodgeEdges} directional dodge edges were recorded`);
  requireCondition(evidence.primaryChainCount >= expectedPrimaryChains,
    `Only ${evidence.primaryChainCount} legal two-step chains were recorded`);
  requireCondition(evidence.wardInterruptCount >= expectedWardInterrupts,
    `Only ${evidence.wardInterruptCount} legal ward interrupts were recorded`);
  requireCondition(evidence.playerZeroHealthResetCount >= expectedPlayerZeroHealthResets,
    `Only ${evidence.playerZeroHealthResetCount} player-zero-health resets were recorded`);
  requireCondition(evidence.debugResetCount === 0,
    'A debug encounter reset contaminated the benchmark');
  requireCondition(evidence.invulnerableContactCount >= expectedDirectionalDodges,
    'Directional dodge edges did not produce matching invulnerable contacts');
  requireCondition(evidence.damagingEnemyContactCount >= expectedDamagingEnemyContacts,
    'Reset soak lacks three sourced enemy hits per production reset');
  requireCondition(evidence.grappleCrossReferenceCount >= expectedWardInterrupts,
    'Combat receipt lacks grapple/socket cross-references');
  requireCondition(receipt.outcome.kind === 'defeated'
      && receipt.status === 'completed'
      && receipt.prehistory.status === 'complete'
      && receipt.prehistory.coveredMs >= 250
      && receipt.requiredSettledFrames === 30
      && receipt.settledFrames === 30
      && receipt.frameWindow.status === 'completed',
  'Combat receipt did not finalize persistent defeat with exact settlement truth');
  requireCondition(receipt.frameWindow.intervalMs.p95 <= GATES.combatActionP95MsMaximum
      && receipt.frameWindow.framesOver25Ms === GATES.combatActionFramesOver25MsMaximum,
  `Combat action frame window failed: ${JSON.stringify(receipt.frameWindow.intervalMs)}`);
  requireCondition(zeroResidentIntegrityFailures(receipt.residentIntegrity.aggro)
      && zeroResidentIntegrityFailures(receipt.residentIntegrity.defeat),
  'Aggro/defeat resident integrity failed');
  requireCondition(receipt.continuityFailures.length === 0 && receipt.errors.length === 0,
    'Combat receipt recorded continuity/runtime errors');
}

function validateInstrumentationBeforeReload(instrumentation, receipt) {
  const perf = instrumentation.performance;
  const combatPerformance = instrumentation.combatPerformance;
  const gates = instrumentation.combat.gates;
  const expectedWardInterrupts = Math.min(MINIMUM_WARD_INTERRUPTS, config.resetCount);
  requireCondition(combatPerformance.status === 'measured'
      && combatPerformance.targetQuery !== null
      && combatPerformance.grappleUpdate !== null
      && combatPerformance.actionUpdate !== null
      && combatPerformance.encounterUpdate !== null,
  'Combat performance timings remained pending');
  requireCondition(perf.fps >= GATES.finalRollingFpsMinimum
      && perf.frameMs.p95 <= GATES.globalFrameP95MsMaximum,
  `Final rolling frame gate failed at ${perf.fps} fps / ${perf.frameMs.p95} ms p95`);
  requireCondition(combatPerformance.targetQuery.p95 <= GATES.targetQueryP95MsMaximum,
    `Target query p95 ${combatPerformance.targetQuery.p95} exceeded ${GATES.targetQueryP95MsMaximum}`);
  requireCondition(combatPerformance.grappleUpdate.p95 <= GATES.grappleUpdateP95MsMaximum,
    `Grapple/action p95 ${combatPerformance.grappleUpdate.p95} exceeded ${GATES.grappleUpdateP95MsMaximum}`);
  requireCondition(combatPerformance.encounterUpdate.p95 <= GATES.encounterUpdateP95MsMaximum,
    `Encounter p95 ${combatPerformance.encounterUpdate.p95} exceeded ${GATES.encounterUpdateP95MsMaximum}`);
  requireCondition(perf.renderer.calls <= GATES.rendererCallsMaximum
      && perf.renderer.triangles <= GATES.preferredTrianglesMaximum
      && perf.renderer.triangles <= GATES.absoluteTrianglesMaximum
      && perf.scene.objects <= GATES.preferredSceneObjectsMaximum
      && perf.scene.objects <= GATES.absoluteSceneObjectsMaximum
      && perf.scene.uniqueMaterials <= GATES.preferredLiveMaterialsMaximum
      && perf.scene.uniqueMaterials <= GATES.absoluteLiveMaterialsMaximum,
  `Preferred combat resource budget failed: ${JSON.stringify({ renderer: perf.renderer, scene: perf.scene })}`);
  requireCondition(instrumentation.streaming.activeChunks === EXPECTED_VISIBLE_CHUNKS
      && instrumentation.streaming.desiredChunks === EXPECTED_RESIDENT_CHUNKS
      && instrumentation.streaming.residentChunks === EXPECTED_RESIDENT_CHUNKS
      && instrumentation.streaming.queuedChunks === 0
      && instrumentation.streaming.buildingChunks === 0
      && instrumentation.streaming.completedChunks === 0
      && instrumentation.streaming.missingVisibleChunks === 0,
  `Streaming was not quiescent: ${JSON.stringify(instrumentation.streaming)}`);
  const terminalTransitionsAreClean = instrumentation.transitions.receipts.every((entry) => {
    const terminal = entry.status === 'completed' || entry.status === 'superseded';
    const hasCompletionFrame = !('completedAtRenderedFrame' in entry)
      || Number.isInteger(entry.completedAtRenderedFrame);
    const hasFinalSnapshot = !('after' in entry) || entry.after !== null;
    const hasFinalFrameWindow = !('frameWindow' in entry) || (
      entry.frameWindow.status === entry.status
        && (!('completedAtMs' in entry.frameWindow)
          || Number.isFinite(entry.frameWindow.completedAtMs))
    );
    const supersessionIsLinked = entry.status !== 'superseded' || (
      typeof entry.supersededBy === 'string' && entry.supersededBy.length > 0
    );
    return terminal
      && supersessionIsLinked
      && hasCompletionFrame
      && hasFinalSnapshot
      && hasFinalFrameWindow
      && (entry.issues?.length ?? 0) === 0;
  });
  requireCondition(instrumentation.transitions.activeReceiptId === null
      && instrumentation.transitions.cancelledCount === 0
      && terminalTransitionsAreClean,
  'Transition receipts were active, cancelled, non-terminal, unlinked, missing final evidence, or reported issues');
  const interruptReceipts = instrumentation.grapple.receipts.filter((entry) => (
    entry.status === 'completed'
      && entry.outcome.completionKind === 'combat-interrupt'
  ));
  requireCondition(interruptReceipts.length >= expectedWardInterrupts,
    `Only ${interruptReceipts.length} completed combat-interrupt grapple receipts survived`);
  requireCondition(interruptReceipts.every((entry) => (
    entry.selection?.targetKind === 'fixed-combat-socket'
      && entry.phases.pull === null
      && entry.phases.landing === null
      && entry.outcome.failureReason === 'none'
  )), 'A combat interrupt receipt pulled, landed, or failed');
  requireCondition(receipt.stateDigests.reload?.equal === true
      && zeroResidentIntegrityFailures(receipt.residentIntegrity.beforeUnload)
      && zeroResidentIntegrityFailures(receipt.residentIntegrity.afterReload),
  'Defeat unload/reload receipt evidence is incomplete or unequal');
  for (const timing of [
    'targetQuery',
    'grappleUpdate',
    'actionUpdate',
    'encounterUpdate',
    'renderSubmit',
    'workerBuild',
    'mainThreadCommit',
    'collision',
  ]) {
    requireCondition(receipt.timings[timing].sampleCount > 0,
      `Combat receipt lacks receipt-local ${timing} timing evidence`);
  }
  requireCondition(gates.rendererCalls === GATES.rendererCallsMaximum
      && gates.preferredTriangles === GATES.preferredTrianglesMaximum
      && gates.absoluteTriangles === GATES.absoluteTrianglesMaximum,
  'Runtime combat gate constants drifted from the Slice 2B contract');
}

function validateRun() {
  requireOrRecord(config.durationMs >= DEFAULT_DURATION_MS,
    'non-authoritative-duration',
    `Configured duration ${config.durationMs} ms is below ${DEFAULT_DURATION_MS} ms`);
  requireOrRecord(config.resetCount >= DEFAULT_RESET_COUNT,
    'non-authoritative-reset-count',
    `Configured reset count ${config.resetCount} is below ${DEFAULT_RESET_COUNT}`);
  requireOrRecord(report.runtime.preReloadMeasuredDurationMs >= config.durationMs,
    'measured-duration',
    `Pre-reload measured duration was ${report.runtime.preReloadMeasuredDurationMs} ms`);
  requireOrRecord(report.schedule.cycles.length >= DEFAULT_RESET_COUNT,
    'reset-cycle-count',
    `Only ${report.schedule.cycles.length} production reset cycles completed`);
  requireOrRecord(report.schedule.cycles.every((cycle) => (
    cycle.dodge?.outcome === 'invulnerable'
      && cycle.chain?.enemyHealthAfter === 1
      && cycle.interrupt?.targetKind === 'fixed-combat-socket'
      && cycle.damage?.hits?.length === 3
      && cycle.damage?.resetEvent?.reason === 'player-zero-health'
  )), 'reset-cycle-truth', 'At least one production reset cycle lacks complete action truth');
  requireOrRecord(report.schedule.finalDefeat?.path === 'normal-no-interrupt'
      && report.schedule.finalDefeat?.interrupt === null
      && report.schedule.finalDefeat?.dodge?.outcome === 'invulnerable'
      && report.schedule.finalDefeat?.chain?.enemyHealthAfter === 1
      && report.schedule.finalDefeat?.chain?.outsideVolumeContact?.result === 'outside-volume'
      && Number.isInteger(report.schedule.finalDefeat?.finishingStrike?.openingSequence)
      && report.schedule.finalDefeat?.finishingStrike?.interruptCountAfter
        === report.schedule.finalDefeat?.finishingStrike?.interruptCountBefore,
  'normal-defeat-path', 'Final persistent defeat did not use the separate no-interrupt dodge/primary path');
  requireOrRecord(report.traversal.freshRouteCrossingDelta >= 2,
    'fresh-route-crossings',
    `Fresh route crossed ${report.traversal.freshRouteCrossingDelta} boundaries`);
  requireOrRecord(report.traversal.outboundReturnRegression?.return?.anchorId === RETURN_ANCHOR
      && report.traversal.outboundReturnRegression?.outbound?.anchorId === FAR_ANCHOR,
  'outbound-return-regression', 'The defeated traversal did not prove return and outbound anchors');
  requireOrRecord(report.traversal.ownerUnload?.resident === false
      && report.traversal.ownerReload?.resident === true,
  'owner-residency-cycle', 'Owner chunk unload/reload was not observed');
  requireOrRecord(report.persistence.ownerSemanticEquality === true
      && report.persistence.pageSemanticEquality === true,
  'persistent-defeat-equality', 'Defeated truth drifted on owner or page reload');
  requireOrRecord(report.persistence.combatReloadEvidence?.equal === true,
    'combat-reload-receipt', 'Combat receipt lacks unload/reload digest equality');
  requireOrRecord(report.persistence.postReloadCombatReceiptCount === 0,
    'reload-aggro-replay', 'Page reload replayed combat aggro');
  requireOrRecord(report.input.uiEntryClicks === 2
      && report.input.accessibilityUiChanges === 1
      && report.input.debugGameplayCalls === 0
      && report.input.metricsResets === 1,
  'input-authority', 'UI entry/accessibility or debug/perf input authority drifted');
  requireOrRecord(report.parityChecks.length >= 5
      && report.parityChecks.every((entry) => entry.equal),
  'text-state-parity', 'render_game_to_text parity failed');
  requireOrRecord(report.observations.missingVisibleTerrain.length === 0,
    'missing-visible-terrain', 'Visible terrain sampling reported a gap');
  requireOrRecord(report.observations.continuityFailures.length === 0,
    'world-continuity', 'Runtime continuity failures were observed');
  requireOrRecord(report.observations.focusFailures.length === 0,
    'headed-focus', 'The headed page became hidden or lost focus');
  requireOrRecord(report.observations.maxEnemyInstances <= 20,
    'enemy-instance-capacity',
    `Enemy view exposed ${report.observations.maxEnemyInstances} instances`);
  for (const [kind, entries] of Object.entries(report.errors)) {
    requireOrRecord(entries.length === 0, `browser-${kind}`, `${entries.length} ${kind} browser errors occurred`);
  }
  const viewport = report.browser.viewport;
  requireOrRecord(viewport?.innerWidth === VIEWPORT.width
      && viewport?.innerHeight === VIEWPORT.height
      && viewport?.devicePixelRatio === 1
      && viewport?.canvasWidth === VIEWPORT.width
      && viewport?.canvasHeight === VIEWPORT.height,
  'viewport-contract', `Viewport/canvas was not exact 1600x900 DPR1: ${JSON.stringify(viewport)}`);
  const renderer = report.browser.gpu?.renderer ?? '';
  requireOrRecord(report.browser.gpu?.available
      && /apple/i.test(renderer)
      && /metal/i.test(renderer)
      && !/swiftshader|llvmpipe|software raster/i.test(renderer),
  'apple-metal-renderer', `Expected Apple Metal, observed ${renderer || 'unavailable'}`);
  requireOrRecord(report.architecture?.passed === true,
    'enemy-view-architecture', 'Enemy view architecture contract failed');
}

function compactPlayer(player) {
  return {
    worldX: player.worldX,
    worldY: player.worldY,
    worldZ: player.worldZ,
    chunkX: player.chunkX,
    chunkZ: player.chunkZ,
  };
}

function compactState(state) {
  return {
    mode: state.mode,
    player: compactPlayer(state.player),
    playerHealth: state.player.health,
    actionState: state.action.state,
    encounterId: state.combat.encounterId,
    enemyId: state.combat.enemyId,
    enemyPhase: state.combat.phase,
    enemyPosition: { ...state.combat.enemyPosition },
    enemyFacing: { ...state.combat.enemyFacing },
    enemyHealth: state.combat.enemyHealth,
    enemyDefeated: state.combat.enemyDefeated,
    persistenceStatus: state.combat.persistenceStatus,
    stateDigest: state.combat.stateDigest,
    crossedBoundaries: state.world.crossedBoundaries,
  };
}

function compactPersistence(state) {
  return {
    encounterId: state.combat.encounterId,
    enemyId: state.combat.enemyId,
    phase: state.combat.phase,
    enemyPosition: { ...state.combat.enemyPosition },
    enemyFacing: { ...state.combat.enemyFacing },
    enemyHealth: state.combat.enemyHealth,
    enemyMaxHealth: state.combat.enemyMaxHealth,
    enemyDefeated: state.combat.enemyDefeated,
    persistenceStatus: state.combat.persistenceStatus,
    stateDigest: state.combat.stateDigest,
  };
}

function requirePersistentDefeat(state, label) {
  requireCondition(state.combat.encounterId === ENCOUNTER_ID
      && state.combat.enemyId === ENEMY_ID
      && state.combat.phase === 'Defeated'
      && state.combat.enemyHealth === 0
      && state.combat.enemyMaxHealth === 3
      && state.combat.enemyDefeated
      && state.combat.persistenceStatus === 'matched',
  `${label} did not retain exact persistent Defeated truth: ${JSON.stringify(state.combat)}`);
}

function equalPersistentDefeat(before, after) {
  return before.encounterId === ENCOUNTER_ID
    && after.encounterId === ENCOUNTER_ID
    && before.enemyId === ENEMY_ID
    && after.enemyId === ENEMY_ID
    && before.phase === 'Defeated'
    && after.phase === 'Defeated'
    && before.enemyHealth === 0
    && after.enemyHealth === 0
    && before.enemyMaxHealth === 3
    && after.enemyMaxHealth === 3
    && before.enemyDefeated === true
    && after.enemyDefeated === true
    && after.persistenceStatus === 'matched'
    && before.stateDigest === after.stateDigest
    && JSON.stringify(before.enemyPosition) === JSON.stringify(after.enemyPosition)
    && JSON.stringify(before.enemyFacing) === JSON.stringify(after.enemyFacing);
}

function findCombatReceipt(ledger, receiptId) {
  const receipt = ledger.receipts.find((candidate) => candidate.id === receiptId);
  requireCondition(receipt !== undefined, `Combat receipt ${receiptId} was pruned or lost`);
  return receipt;
}

function zeroResidentIntegrityFailures(snapshot) {
  return snapshot !== null
    && snapshot.ownerResident
    && snapshot.ownerChunkKey === OWNER_CHUNK_KEY
    && snapshot.definitionDigest === ENCOUNTER_DIGEST
    && snapshot.duplicateCount === 0
    && snapshot.missingCount === 0
    && snapshot.sourceOwnershipMismatchCount === 0
    && snapshot.definitionMismatchCount === 0
    && snapshot.metadataDigestMismatchCount === 0
    && snapshot.geometryDigestMismatchCount === 0
    && snapshot.residencyMismatchCount === 0
    && snapshot.transformMismatchCount === 0;
}

function distanceXZ(left, right) {
  if (left === null || right === null) return Number.POSITIVE_INFINITY;
  const leftX = left.worldX ?? left.x;
  const leftZ = left.worldZ ?? left.z;
  const rightX = right.worldX ?? right.x;
  const rightZ = right.worldZ ?? right.z;
  return Math.hypot(leftX - rightX, leftZ - rightZ);
}

function compareChunkKeys(left, right) {
  const [leftX = 0, leftZ = 0] = left.split(':').map(Number);
  const [rightX = 0, rightZ = 0] = right.split(':').map(Number);
  return leftX - rightX || leftZ - rightZ;
}

async function readGpuInfo() {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl');
    if (!gl) return { available: false, vendor: null, renderer: null, version: null };
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      available: true,
      vendor: extension ? gl.getParameter(extension.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      version: gl.getParameter(gl.VERSION),
    };
  });
}

async function readViewport() {
  return page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio,
    canvasWidth: document.querySelector('canvas')?.width ?? null,
    canvasHeight: document.querySelector('canvas')?.height ?? null,
  }));
}

function validateViewportAndGpu() {
  const viewport = report.browser.viewport;
  requireCondition(viewport.innerWidth === VIEWPORT.width
      && viewport.innerHeight === VIEWPORT.height
      && viewport.devicePixelRatio === 1
      && viewport.canvasWidth === VIEWPORT.width
      && viewport.canvasHeight === VIEWPORT.height,
  `Expected exact 1600x900 CSS/canvas at DPR1: ${JSON.stringify(viewport)}`);
  const renderer = String(report.browser.gpu?.renderer ?? '');
  requireCondition(report.browser.gpu?.available
      && /apple/i.test(renderer)
      && /metal/i.test(renderer)
      && !/swiftshader|llvmpipe|software raster/i.test(renderer),
  `Expected Apple Metal WebGL renderer: ${JSON.stringify(report.browser.gpu)}`);
}

async function inspectCombatArchitectureContract() {
  const sourcePath = path.resolve(process.cwd(), 'src', 'style', 'GroundedEnemyView.ts');
  const source = await readFile(sourcePath, 'utf8');
  const failures = [];
  const instancedMeshConstructionCount = (source.match(/new InstancedMesh\s*\(/g) ?? []).length;
  const object3dConstructionCount = (source.match(/new (?:Object3D|Mesh|Group)\s*\(/g) ?? []).length;
  const materialConstructionCount = (source.match(/new [A-Za-z]*Material\s*\(/g) ?? []).length;
  const geometryConstructionCount = (source.match(/new (?:BoxGeometry|BufferGeometry)\s*\(/g) ?? []).length;
  if (!source.includes('export const GROUNDED_ENEMY_INSTANCE_CAPACITY = 20')) {
    failures.push('enemy instance capacity is not exactly 20');
  }
  if (instancedMeshConstructionCount !== 1) {
    failures.push(`expected one InstancedMesh construction, found ${instancedMeshConstructionCount}`);
  }
  if (object3dConstructionCount !== 0) {
    failures.push(`found ${object3dConstructionCount} per-part Object3D/Mesh/Group constructions`);
  }
  if (materialConstructionCount !== 0) {
    failures.push(`found ${materialConstructionCount} local material constructions`);
  }
  if (geometryConstructionCount !== 0) {
    failures.push(`found ${geometryConstructionCount} local smooth/general geometry constructions`);
  }
  if (!/createUnitCuboidGeometry\s*\(\s*0xffffff\s*,\s*\{\s*lowerContact:\s*true\s*\}\s*\)/.test(source)) {
    failures.push('enemy view no longer uses the shared unit cuboid primitive');
  }
  return {
    status: 'static-source-contract',
    sourcePath: path.relative(process.cwd(), sourcePath),
    capacity: 20,
    instancedMeshConstructionCount,
    object3dConstructionCount,
    materialConstructionCount,
    geometryConstructionCount,
    passed: failures.length === 0,
    failures,
  };
}

function installRuntimeListeners(targetPage) {
  const expectedOrigin = new URL(config.url).origin;
  targetPage.on('console', (message) => {
    if (message.type() === 'error') {
      report.errors.console.push({ atMs: elapsed(), text: message.text(), location: message.location() });
    }
  });
  targetPage.on('pageerror', (error) => {
    report.errors.page.push({ atMs: elapsed(), message: error.message, stack: error.stack ?? null });
  });
  targetPage.on('crash', () => {
    report.errors.crash.push({ atMs: elapsed(), message: 'Page crashed' });
  });
  targetPage.on('requestfailed', (request) => {
    report.errors.request.push({ atMs: elapsed(), url: request.url(), failure: request.failure() });
  });
  targetPage.on('response', (response) => {
    if (response.status() >= 400) {
      report.errors.http.push({ atMs: elapsed(), url: response.url(), status: response.status() });
    }
  });
  targetPage.on('request', (request) => {
    if (!isAllowedLocalUrl(request.url(), expectedOrigin)) {
      report.errors.externalOrigin.push({ atMs: elapsed(), url: request.url(), method: request.method() });
    }
  });
  targetPage.on('websocket', (socket) => {
    const normalized = socket.url().replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
    if (!isAllowedLocalUrl(normalized, expectedOrigin)) {
      report.errors.websocket.push({ atMs: elapsed(), url: socket.url() });
    }
  });
}

async function findSystemChrome() {
  const candidates = [
    process.env.ARDENT_CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/opt/google/chrome/chrome',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await access(candidate, fsConstants.X_OK);
      return candidate;
    } catch {
      // Try the next installed system Chrome.
    }
  }
  throw new Error('Installed system Chrome was not found. Set ARDENT_CHROME_PATH.');
}

function isAllowedLocalUrl(value, expectedOrigin) {
  if (/^(?:data|blob|about):/.test(value)) return true;
  try {
    return new URL(value).origin === expectedOrigin;
  } catch {
    return false;
  }
}

function requireArdentUrl() {
  const value = process.env.ARDENT_URL;
  if (!value) throw new Error('ARDENT_URL is required for the Slice 2B benchmark');
  const parsed = new URL(value);
  if (!['127.0.0.1', 'localhost'].includes(parsed.hostname)) {
    throw new Error(`ARDENT_URL must point to the local Vite entry, received ${parsed.origin}`);
  }
  return parsed.href;
}

function readPositiveInteger(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${name} must be a positive integer`);
  return value;
}

function measuredElapsed() {
  return benchmarkStartedAt === null ? 0 : round(performance.now() - benchmarkStartedAt);
}

function elapsed() {
  return round(performance.now() - harnessStartedAt);
}

function round(value) {
  return Math.round(value * 1_000) / 1_000;
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function requireOrRecord(condition, code, message) {
  if (!condition) addFailure(code, message);
}

function addFailure(code, message, evidence = null) {
  if (report.failures.some((failure) => failure.code === code && failure.message === message)) return;
  report.failures.push({ code, message, evidence });
}
