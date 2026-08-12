import { constants as fsConstants } from 'node:fs';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { performance } from 'node:perf_hooks';

import { chromium } from 'playwright';

const VIEWPORT = Object.freeze({ width: 1600, height: 900 });
const DEFAULT_URL = 'http://127.0.0.1:5175/?debug=1';
const DEFAULT_DURATION_MS = 120_000;
const DEFAULT_WARMUP_MS = 10_000;
const DEFAULT_SUCCESSFUL_PAIRS = 10;
const EXPECTED_VISIBLE_CHUNKS = 25;
const EXPECTED_RESIDENT_CHUNKS = 49;
const RECEIPT_PREHISTORY_MS = 250;
const RECEIPT_SETTLED_FRAMES = 30;
const EXPECTED_TETHER_CAPACITY = 24;
const NEAR_PAD = Object.freeze({ x: -20, y: 6, z: -15 });
const FAR_PAD = Object.freeze({ x: -26, y: 7, z: -19 });
const FAR_ANCHOR = 'retrieval-span:far';
const RETURN_ANCHOR = 'retrieval-span:return';
const ROUTE_WAYPOINTS = Object.freeze([
  Object.freeze({ x: -9.15, z: -9.15 }),
  Object.freeze({ x: -10.15, z: -9.45 }),
  Object.freeze({ x: -13.15, z: -12.15 }),
  Object.freeze({ x: -14.15, z: -12.25 }),
  Object.freeze({ x: -16.15, z: -14.15 }),
  Object.freeze({ x: -17.15, z: -14.45 }),
  Object.freeze({ x: -18.15, z: -15.15 }),
  Object.freeze({ x: -19.7, z: -15.5 }),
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
  grappleFrameP95MsMaximum: 20,
  grappleFramesOver25MsMaximum: 0,
  targetQueryP95MsMaximum: 0.25,
  grappleUpdateP95MsMaximum: 0.5,
  drawCallsMaximum: 47,
  trianglesMaximum: 16_500,
  liveObjectsMaximum: 100,
  uniqueMaterialsMaximum: 5,
  tetherInstancesMaximum: EXPECTED_TETHER_CAPACITY,
});

const config = Object.freeze({
  url: process.env.ARDENT_URL ?? DEFAULT_URL,
  durationMs: readPositiveInteger('ARDENT_DURATION_MS', DEFAULT_DURATION_MS),
  warmupMs: readNonNegativeInteger('ARDENT_WARMUP_MS', DEFAULT_WARMUP_MS),
  successfulPairs: readPositiveInteger('ARDENT_GRAPPLE_PAIRS', DEFAULT_SUCCESSFUL_PAIRS),
  pollMs: readPositiveInteger('ARDENT_POLL_MS', 500),
  routePulseMs: readPositiveInteger('ARDENT_ROUTE_PULSE_MS', 100),
  routeSettleMs: readPositiveInteger('ARDENT_ROUTE_SETTLE_MS', 120),
  routeTimeoutMs: readPositiveInteger('ARDENT_ROUTE_TIMEOUT_MS', 90_000),
  readyTimeoutMs: readPositiveInteger('ARDENT_READY_TIMEOUT_MS', 60_000),
  actionTimeoutMs: readPositiveInteger('ARDENT_ACTION_TIMEOUT_MS', 5_000),
  finalTimeoutMs: readPositiveInteger('ARDENT_FINAL_TIMEOUT_MS', 60_000),
  label: sanitizeLabel(process.env.ARDENT_RUN_LABEL ?? 'grapple-slice-2a'),
  outputDirectory: path.resolve(process.cwd(), 'output', 'grapple-benchmark'),
});

const artifacts = Object.freeze({
  report: path.join(config.outputDirectory, `${config.label}.json`),
  nearPadScreenshot: path.join(config.outputDirectory, `${config.label}-near-pad.png`),
  recoveryScreenshot: path.join(config.outputDirectory, `${config.label}-recovery.png`),
  farPadScreenshot: path.join(config.outputDirectory, `${config.label}-far-pad.png`),
  finalScreenshot: path.join(config.outputDirectory, `${config.label}-final.png`),
});

await mkdir(config.outputDirectory, { recursive: true });

const report = {
  schemaVersion: 1,
  status: 'running',
  startedAt: new Date().toISOString(),
  completedAt: null,
  config: {
    ...config,
    outputDirectory: relativeToRepository(config.outputDirectory),
    viewport: { ...VIEWPORT },
    deviceScaleFactor: 1,
    browserMode: 'headed-system-chrome',
    expectedReceiptCount: 1 + config.successfulPairs * 2,
    routeWaypoints: ROUTE_WAYPOINTS.map((point) => ({ ...point })),
    gates: { ...GATES },
  },
  productionInput: {
    status: 'playwright-keyboard-only',
    detail: 'Movement and grapple actions use Playwright keyboard down/up events through the production Input path. The debug API is read-only except for PerfMonitor reset after warmup.',
    uiEntryClick: false,
    keyboardEvents: 0,
    debugActionCalls: 0,
  },
  browser: {
    executablePath: null,
    version: null,
    gpu: null,
    viewport: null,
    freshContext: true,
  },
  architecture: null,
  artifacts: Object.fromEntries(
    Object.entries(artifacts).map(([key, value]) => [key, relativeToRepository(value)]),
  ),
  navigation: {
    responseStatus: null,
    finalUrl: null,
    title: null,
  },
  runtime: {
    readyAfterMs: null,
    routeCompletedAfterMs: null,
    warmupMs: config.warmupMs,
    requestedMeasuredDurationMs: config.durationMs,
    actualMeasuredDurationMs: 0,
    baselineReceiptIds: [],
    expectedNewReceiptCount: 1 + config.successfulPairs * 2,
    startState: null,
    resetState: null,
    finalState: null,
  },
  route: {
    start: null,
    end: null,
    pulseCount: 0,
    waypoints: [],
    startCrossings: null,
    endCrossings: null,
    crossingDelta: 0,
    chunkChanges: [],
    uniqueChunks: [],
    observedPathDistance: 0,
  },
  schedule: {
    earlyRelease: null,
    successfulPairs: [],
    attempts: [],
  },
  observations: {
    pollCount: 0,
    minActiveChunks: null,
    maxActiveChunks: null,
    maxQueuedChunks: 0,
    missingVisibleTerrain: [],
    continuityErrors: [],
    visibilityOrFocusFailures: [],
    maxObservedTetherInstances: 0,
  },
  receipts: {
    expectedIds: [],
    newIds: [],
    unexpectedIds: [],
    records: [],
    literalPrehistory: null,
    actionToSettlementWindow: null,
  },
  transitions: null,
  streaming: null,
  performance: {
    finalRollingWindow: null,
    fullMeasuredRun: null,
    resourceSnapshot: null,
  },
  instrumentation: null,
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
};

let browser;
let context;
let page;
const harnessStartedAt = performance.now();
let benchmarkStartedAt = null;
let lastObservation = null;
let currentAttemptTrace = null;
const heldKeys = new Set();
const uniqueChunks = new Set();
const continuityErrors = new Set();
const scheduledReceiptIds = [];

try {
  report.architecture = await inspectArchitectureContract();
  if (!report.architecture.passed) {
    throw new Error(`Static tether architecture contract failed: ${report.architecture.failures.join('; ')}`);
  }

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
  page = await context.newPage();
  installRuntimeListeners(page);

  const navigationStartedAt = performance.now();
  const response = await page.goto(config.url, {
    waitUntil: 'domcontentloaded',
    timeout: config.readyTimeoutMs,
  });
  report.navigation.responseStatus = response?.status() ?? null;
  report.navigation.finalUrl = page.url();
  report.navigation.title = await page.title();

  await page.waitForFunction(
    ({ expectedVisibleChunks }) => {
      if (!window.__ARDENT__ || typeof window.render_game_to_text !== 'function') return false;
      const state = window.__ARDENT__.getState();
      const button = document.querySelector('#enter-btn');
      return state.world.activeChunks.length === expectedVisibleChunks
        && state.world.queuedChunks.length === 0
        && state.world.continuityFailures.length === 0
        && button instanceof HTMLButtonElement
        && !button.disabled;
    },
    { expectedVisibleChunks: EXPECTED_VISIBLE_CHUNKS },
    { timeout: config.readyTimeoutMs, polling: 200 },
  );
  report.runtime.readyAfterMs = round(performance.now() - navigationStartedAt);
  await page.bringToFront();

  const modeBeforeEntry = await page.evaluate(() => window.__ARDENT__.getState().mode);
  if (modeBeforeEntry !== 'exploring') {
    await page.locator('#enter-btn').click();
    report.productionInput.uiEntryClick = true;
  }
  await page.waitForFunction(
    () => window.__ARDENT__.getState().mode === 'exploring',
    null,
    { timeout: config.readyTimeoutMs, polling: 100 },
  );
  await page.bringToFront();

  report.browser.gpu = await readGpuInfo(page);
  report.browser.viewport = await readViewport(page);
  const firstObservation = await readLightObservation();
  observe(firstObservation, 'fresh-start');
  report.runtime.startState = firstObservation;
  report.route.start = compactPlayer(firstObservation.player);
  report.route.startCrossings = firstObservation.world.crossedBoundaries;

  const freshInstrumentation = await readInstrumentation();
  report.runtime.baselineReceiptIds = freshInstrumentation.grapple.receipts.map((receipt) => receipt.id);

  const routeStartedAt = performance.now();
  await followProductionRoute();
  report.runtime.routeCompletedAfterMs = round(performance.now() - routeStartedAt);
  const routed = await readLightObservation();
  observe(routed, 'route-complete');
  report.route.end = compactPlayer(routed.player);
  report.route.endCrossings = routed.world.crossedBoundaries;
  report.route.crossingDelta = routed.world.crossedBoundaries - report.route.startCrossings;
  await page.screenshot({ path: artifacts.nearPadScreenshot, type: 'png', fullPage: false });

  await pollForDuration(config.warmupMs, 'warmup');
  const afterWarmup = await readInstrumentation();
  const afterWarmupIds = afterWarmup.grapple.receipts.map((receipt) => receipt.id);
  if (!sameStringSet(afterWarmupIds, report.runtime.baselineReceiptIds)) {
    throw new Error(`Production route created an unexpected grapple receipt: ${afterWarmupIds.join(', ')}`);
  }

  await page.evaluate(() => window.__ARDENT__.resetMetrics());
  const resetObservation = await readLightObservation();
  observe(resetObservation, 'metrics-reset');
  report.runtime.resetState = resetObservation;
  benchmarkStartedAt = performance.now();

  const earlyRelease = await performAttempt({
    label: 'deliberate-early-release',
    expectedAnchorId: FAR_ANCHOR,
    facingKey: 'KeyW',
    expectedOutcome: 'recovery',
    expectedStart: NEAR_PAD,
    expectedEnd: NEAR_PAD,
  });
  report.schedule.earlyRelease = earlyRelease;
  await page.screenshot({ path: artifacts.recoveryScreenshot, type: 'png', fullPage: false });

  for (let pairIndex = 0; pairIndex < config.successfulPairs; pairIndex += 1) {
    const scheduledAtMs = config.durationMs * ((pairIndex + 1) / (config.successfulPairs + 1));
    await waitUntilMeasuredOffset(scheduledAtMs, `pair-${pairIndex + 1}-slot`);
    const outbound = await performAttempt({
      label: `pair-${pairIndex + 1}-outbound`,
      expectedAnchorId: FAR_ANCHOR,
      facingKey: 'KeyW',
      expectedOutcome: 'success',
      expectedStart: NEAR_PAD,
      expectedEnd: FAR_PAD,
    });
    if (pairIndex === 0) {
      await page.screenshot({ path: artifacts.farPadScreenshot, type: 'png', fullPage: false });
    }
    const returning = await performAttempt({
      label: `pair-${pairIndex + 1}-return`,
      expectedAnchorId: RETURN_ANCHOR,
      facingKey: 'KeyS',
      expectedOutcome: 'success',
      expectedStart: FAR_PAD,
      expectedEnd: NEAR_PAD,
    });
    report.schedule.successfulPairs.push({
      pair: pairIndex + 1,
      scheduledAtMs: round(scheduledAtMs),
      outbound,
      return: returning,
    });
  }

  await waitUntilMeasuredOffset(config.durationMs, 'measured-tail');
  await waitForFinalQuiescence();

  const finalObservation = await readLightObservation();
  observe(finalObservation, 'final');
  report.runtime.finalState = finalObservation;
  report.runtime.actualMeasuredDurationMs = measuredElapsed();
  report.instrumentation = await readInstrumentation();
  report.streaming = report.instrumentation.streaming;
  report.transitions = report.instrumentation.transitions;
  compileReceiptEvidence();
  compilePerformanceEvidence();
  await page.screenshot({ path: artifacts.finalScreenshot, type: 'png', fullPage: false });
} catch (error) {
  addFailure('harness-fatal', error instanceof Error ? error.message : String(error), {
    stack: error instanceof Error ? error.stack : null,
  });
} finally {
  await releaseAllKeys();
  if (page && !page.isClosed()) {
    try {
      if (!report.runtime.finalState) {
        const finalObservation = await readLightObservation();
        observe(finalObservation, 'failure-final');
        report.runtime.finalState = finalObservation;
      }
      if (report.route.end === null && report.runtime.finalState) {
        report.route.end = compactPlayer(report.runtime.finalState.player);
        report.route.endCrossings = report.runtime.finalState.world.crossedBoundaries;
        report.route.crossingDelta = report.route.endCrossings - (report.route.startCrossings ?? 0);
      }
      if (benchmarkStartedAt !== null && report.runtime.actualMeasuredDurationMs === 0) {
        report.runtime.actualMeasuredDurationMs = measuredElapsed();
      }
      if (!report.instrumentation) report.instrumentation = await readInstrumentation();
      if (!report.streaming) report.streaming = report.instrumentation?.streaming ?? null;
      if (!report.transitions) report.transitions = report.instrumentation?.transitions ?? null;
      compileReceiptEvidence();
      compilePerformanceEvidence();
      await page.screenshot({ path: artifacts.finalScreenshot, type: 'png', fullPage: false });
    } catch {
      // The page/crash evidence already explains why final runtime data is unavailable.
    }
  }

  report.route.uniqueChunks = [...uniqueChunks].sort(compareChunkKeys);
  report.route.observedPathDistance = round(report.route.observedPathDistance);
  try {
    validateRun();
  } catch (error) {
    addFailure('harness-validation-fatal', error instanceof Error ? error.message : String(error), {
      stack: error instanceof Error ? error.stack : null,
    });
  }
  if (browser) await browser.close();
  report.status = report.failures.length === 0 ? 'passed' : 'failed';
  report.completedAt = new Date().toISOString();
  await writeFile(artifacts.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  process.stdout.write(`${JSON.stringify({
    status: report.status,
    report: report.artifacts.report,
    screenshots: [
      report.artifacts.nearPadScreenshot,
      report.artifacts.recoveryScreenshot,
      report.artifacts.farPadScreenshot,
      report.artifacts.finalScreenshot,
    ],
    browserRenderer: report.browser.gpu?.renderer ?? null,
    actualMeasuredDurationMs: report.runtime.actualMeasuredDurationMs,
    productionRouteCrossings: report.route.crossingDelta,
    completedGrappleReceipts: report.receipts.records.filter((receipt) => receipt.status === 'completed').length,
    finalRollingFps: report.performance.finalRollingWindow?.fps ?? null,
    finalRollingFrameP95Ms: report.performance.finalRollingWindow?.frameMs?.p95 ?? null,
    fullRunMeasuredFrames: report.performance.fullMeasuredRun?.measuredFrameCount ?? null,
    grappleActionWindowP95Ms: report.receipts.actionToSettlementWindow?.intervalMs?.p95 ?? null,
    failures: report.failures.map(({ code, message }) => ({ code, message })),
  }, null, 2)}\n`);
  if (report.status !== 'passed') process.exitCode = 1;
}

async function followProductionRoute() {
  const routeDeadline = performance.now() + config.routeTimeoutMs;
  for (const [waypointIndex, target] of ROUTE_WAYPOINTS.entries()) {
    const waypointRecord = {
      index: waypointIndex + 1,
      target: { ...target },
      startedAtMs: elapsedSinceStart(),
      completedAtMs: null,
      pulses: 0,
      bestDistance: null,
      finalDistance: null,
    };
    report.route.waypoints.push(waypointRecord);
    let noProgressPulses = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    while (performance.now() < routeDeadline) {
      const before = await readLightObservation();
      observe(before, `route-waypoint-${waypointIndex + 1}`);
      requireGroundedRouteState(before, waypointIndex + 1);
      const dx = target.x - before.player.worldX;
      const dz = target.z - before.player.worldZ;
      const distance = Math.hypot(dx, dz);
      if (distance <= 0.42) {
        waypointRecord.completedAtMs = elapsedSinceStart();
        waypointRecord.bestDistance = round(Math.min(bestDistance, distance));
        waypointRecord.finalDistance = round(distance);
        break;
      }

      if (distance < bestDistance - 0.035) {
        bestDistance = distance;
        noProgressPulses = 0;
      } else {
        noProgressPulses += 1;
      }
      if (noProgressPulses >= 30) {
        throw new Error(`Production route stalled ${distance.toFixed(3)} units from waypoint ${waypointIndex + 1}`);
      }

      const direction = chooseProductionDirection(dx, dz);
      await holdKeys(direction.keys, config.routePulseMs);
      await page.waitForTimeout(config.routeSettleMs);
      waypointRecord.pulses += 1;
      report.route.pulseCount += 1;
    }

    if (waypointRecord.completedAtMs === null) {
      throw new Error(`Production route timed out before waypoint ${waypointIndex + 1}`);
    }
  }

  const final = await readLightObservation();
  if (distanceXZ(final.player, NEAR_PAD) > 1.15 || Math.abs(final.player.worldY - NEAR_PAD.y) > 0.2) {
    throw new Error(`Production route ended away from the near pad: ${JSON.stringify(compactPlayer(final.player))}`);
  }
}

async function performAttempt(plan) {
  const entry = {
    label: plan.label,
    expectedAnchorId: plan.expectedAnchorId,
    expectedOutcome: plan.expectedOutcome,
    expectedStart: { ...plan.expectedStart },
    expectedEnd: { ...plan.expectedEnd },
    startedAtMs: measuredElapsed(),
    completedAtMs: null,
    receiptId: null,
    stateTrace: [],
    start: null,
    end: null,
  };
  report.schedule.attempts.push(entry);
  currentAttemptTrace = entry.stateTrace;

  const beforeFacing = await readLightObservation();
  observe(beforeFacing, `${plan.label}-before-facing`);
  if (beforeFacing.action.state !== 'Grounded') {
    throw new Error(`${plan.label} started in ${beforeFacing.action.state}, expected Grounded`);
  }
  if (distanceXZ(beforeFacing.player, plan.expectedStart) > 1.2) {
    throw new Error(`${plan.label} started away from its pad: ${JSON.stringify(compactPlayer(beforeFacing.player))}`);
  }

  await holdKeys([plan.facingKey], 30);
  await page.waitForTimeout(90);
  const aimed = await waitForState(
    (sample) => sample.action.state === 'Grounded'
      && sample.action.selectedAnchorId === plan.expectedAnchorId
      && sample.action.eligible === true,
    `${plan.label} target ${plan.expectedAnchorId}`,
    config.actionTimeoutMs,
    75,
  );
  entry.start = compactPlayer(aimed.player);
  const beforeLedger = await readGrappleLedger();
  const beforeIds = new Set(beforeLedger.receipts.map((receipt) => receipt.id));

  await keyDown('Space');
  await waitForState(
    (sample) => sample.action.state === 'Pulling'
      && sample.action.lockedTargetId === plan.expectedAnchorId,
    `${plan.label} locked Pulling`,
    config.actionTimeoutMs,
    50,
  );

  if (plan.expectedOutcome === 'recovery') {
    await waitForState(
      (sample) => sample.action.state === 'Pulling' && sample.action.pullProgress >= 0.1,
      `${plan.label} pull progress 0.10`,
      config.actionTimeoutMs,
      10,
    );
    await keyUp('Space');
    await waitForState(
      (sample) => sample.action.state === 'Recovering',
      `${plan.label} Recovering`,
      config.actionTimeoutMs,
      20,
      (sample) => sample.action.state === 'Grounded',
    );
  } else {
    await waitForState(
      (sample) => sample.action.state === 'Landing'
        || (
          sample.action.state === 'Grounded'
          && distanceXZ(sample.player, plan.expectedEnd) <= 0.5
        ),
      `${plan.label} Landing`,
      config.actionTimeoutMs,
      60,
      (sample) => sample.action.state === 'Grounded'
        && distanceXZ(sample.player, plan.expectedEnd) > 0.5,
    );
    await keyUp('Space');
  }

  const grounded = await waitForState(
    (sample) => sample.action.state === 'Grounded',
    `${plan.label} grounded completion`,
    config.actionTimeoutMs,
    40,
  );
  entry.end = compactPlayer(grounded.player);
  const completed = await waitForNewCompletedReceipt(beforeIds, plan.label);
  entry.receiptId = completed.id;
  scheduledReceiptIds.push(completed.id);
  entry.completedAtMs = measuredElapsed();
  currentAttemptTrace = null;
  return entry;
}

async function waitForNewCompletedReceipt(beforeIds, label) {
  const deadline = performance.now() + config.actionTimeoutMs;
  await page.waitForTimeout(650);
  while (performance.now() < deadline) {
    const ledger = await readGrappleLedger();
    const additions = ledger.receipts.filter((receipt) => !beforeIds.has(receipt.id));
    if (additions.length > 1) {
      throw new Error(`${label} created ${additions.length} receipts; expected exactly one`);
    }
    if (additions.length === 1 && additions[0].status === 'completed') return additions[0];
    if (additions.length === 1 && additions[0].status === 'tracking') {
      throw new Error(`${label} remained an active tracking receipt after returning Grounded`);
    }
    await page.waitForTimeout(250);
  }
  throw new Error(`${label} did not produce one completed 30-frame-settled receipt`);
}

async function waitForState(predicate, label, timeoutMs, pollMs, abortPredicate = null) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const sample = await readLightObservation();
    observe(sample, label);
    if (predicate(sample)) return sample;
    if (abortPredicate?.(sample)) {
      throw new Error(`${label} aborted in ${sample.action.state} with ${sample.action.latestFailure}`);
    }
    await page.waitForTimeout(pollMs);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function waitForFinalQuiescence() {
  const deadline = performance.now() + config.finalTimeoutMs;
  while (performance.now() < deadline) {
    const instrumentation = await readInstrumentation();
    const state = await readLightObservation();
    observe(state, 'final-settle');
    if (
      state.action.state === 'Grounded'
      && instrumentation.grapple.activeAttemptId === null
      && instrumentation.grapple.trackingCount === 0
      && instrumentation.grapple.settlingCount === 0
      && instrumentation.transitions.activeReceiptId === null
      && instrumentation.streaming.queuedChunks === 0
      && instrumentation.streaming.buildingChunks === 0
      && instrumentation.streaming.completedChunks === 0
      && instrumentation.streaming.missingVisibleChunks === 0
    ) return;
    await page.waitForTimeout(250);
  }
  throw new Error('Runtime did not reach a grounded, receipt-settled, streaming-quiescent final state');
}

async function waitUntilMeasuredOffset(offsetMs, phase) {
  if (benchmarkStartedAt === null) throw new Error('Measured benchmark clock has not started');
  const deadline = benchmarkStartedAt + offsetMs;
  while (performance.now() < deadline) {
    const remaining = deadline - performance.now();
    await page.waitForTimeout(Math.max(1, Math.min(config.pollMs, remaining)));
    const sample = await readLightObservation();
    observe(sample, phase);
  }
}

async function pollForDuration(durationMs, phase) {
  const deadline = performance.now() + durationMs;
  while (performance.now() < deadline) {
    const remaining = deadline - performance.now();
    await page.waitForTimeout(Math.max(1, Math.min(config.pollMs, remaining)));
    const sample = await readLightObservation();
    observe(sample, phase);
  }
}

async function holdKeys(keys, milliseconds) {
  for (const key of keys) await keyDown(key);
  try {
    await page.waitForTimeout(milliseconds);
  } finally {
    for (const key of [...keys].reverse()) await keyUp(key);
  }
}

async function keyDown(key) {
  if (heldKeys.has(key)) return;
  await page.keyboard.down(key);
  heldKeys.add(key);
  report.productionInput.keyboardEvents += 1;
}

async function keyUp(key) {
  if (!heldKeys.has(key)) return;
  await page.keyboard.up(key);
  heldKeys.delete(key);
  report.productionInput.keyboardEvents += 1;
}

async function releaseAllKeys() {
  if (!page || page.isClosed()) return;
  for (const key of [...heldKeys].reverse()) {
    try {
      await page.keyboard.up(key);
      report.productionInput.keyboardEvents += 1;
    } catch {
      // Preserve the original page/browser failure.
    }
    heldKeys.delete(key);
  }
}

async function readLightObservation() {
  return page.evaluate(() => {
    const state = window.__ARDENT__.getState();
    const perfText = document.querySelector('.perf-panel')?.textContent ?? '';
    const tetherMatch = perfText.match(/^tether\s+(\d+)$/m);
    return {
      sampledAtMs: performance.now(),
      mode: state.mode,
      player: state.player,
      action: state.action,
      world: state.world,
      renderer: state.performance.renderer,
      scene: state.performance.scene,
      documentVisibility: document.visibilityState,
      documentHasFocus: document.hasFocus(),
      activeElement: document.activeElement?.tagName ?? null,
      observedTetherInstances: tetherMatch ? Number(tetherMatch[1]) : null,
    };
  });
}

async function readInstrumentation() {
  return page.evaluate(() => window.__ARDENT__.getInstrumentation());
}

async function readGrappleLedger() {
  return page.evaluate(() => window.__ARDENT__.getInstrumentation().grapple);
}

function observe(sample, phase) {
  report.observations.pollCount += 1;
  const activeCount = sample.world.activeChunks.length;
  report.observations.minActiveChunks = report.observations.minActiveChunks === null
    ? activeCount
    : Math.min(report.observations.minActiveChunks, activeCount);
  report.observations.maxActiveChunks = report.observations.maxActiveChunks === null
    ? activeCount
    : Math.max(report.observations.maxActiveChunks, activeCount);
  report.observations.maxQueuedChunks = Math.max(
    report.observations.maxQueuedChunks,
    sample.world.queuedChunks.length,
  );
  if (Number.isInteger(sample.observedTetherInstances)) {
    report.observations.maxObservedTetherInstances = Math.max(
      report.observations.maxObservedTetherInstances,
      sample.observedTetherInstances,
    );
  }

  const chunk = `${sample.player.chunkX}:${sample.player.chunkZ}`;
  uniqueChunks.add(chunk);
  if (lastObservation) {
    report.route.observedPathDistance += Math.hypot(
      sample.player.worldX - lastObservation.player.worldX,
      sample.player.worldZ - lastObservation.player.worldZ,
    );
    const previousChunk = `${lastObservation.player.chunkX}:${lastObservation.player.chunkZ}`;
    if (previousChunk !== chunk) {
      report.route.chunkChanges.push({
        atMs: elapsedSinceStart(),
        phase,
        from: previousChunk,
        to: chunk,
        player: compactPlayer(sample.player),
        crossedBoundaries: sample.world.crossedBoundaries,
      });
    }
  }

  const terrainProblems = [];
  if (activeCount !== EXPECTED_VISIBLE_CHUNKS) {
    terrainProblems.push(`active-visible-count:${activeCount}`);
  }
  if (!sample.world.activeChunks.includes(chunk)) terrainProblems.push(`player-chunk-not-active:${chunk}`);
  if (!isFiniteGround(sample.player)) terrainProblems.push(`invalid-player-ground:${sample.player.worldY}`);
  if (terrainProblems.length > 0) {
    report.observations.missingVisibleTerrain.push({
      atMs: elapsedSinceStart(),
      phase,
      chunk,
      problems: terrainProblems,
      activeChunks: [...sample.world.activeChunks],
      queuedChunks: [...sample.world.queuedChunks],
    });
  }

  for (const error of sample.world.continuityFailures) {
    if (continuityErrors.has(error)) continue;
    continuityErrors.add(error);
    report.observations.continuityErrors.push({ atMs: elapsedSinceStart(), phase, error });
  }
  if (sample.documentVisibility !== 'visible' || sample.documentHasFocus !== true) {
    report.observations.visibilityOrFocusFailures.push({
      atMs: elapsedSinceStart(),
      phase,
      visibility: sample.documentVisibility,
      hasFocus: sample.documentHasFocus,
      activeElement: sample.activeElement,
    });
  }

  if (currentAttemptTrace) {
    const previous = currentAttemptTrace.at(-1);
    if (!previous || previous.state !== sample.action.state) {
      currentAttemptTrace.push({
        atMs: measuredElapsed(),
        state: sample.action.state,
        failure: sample.action.latestFailure,
        lockedTargetId: sample.action.lockedTargetId,
        pullProgress: sample.action.pullProgress,
        player: compactPlayer(sample.player),
      });
    }
  }
  lastObservation = sample;
}

function compileReceiptEvidence() {
  const ledger = report.instrumentation?.grapple;
  if (!ledger) return;
  const baseline = new Set(report.runtime.baselineReceiptIds);
  const newReceipts = ledger.receipts.filter((receipt) => !baseline.has(receipt.id));
  const expected = new Set(scheduledReceiptIds);
  report.receipts.expectedIds = [...scheduledReceiptIds];
  report.receipts.newIds = newReceipts.map((receipt) => receipt.id);
  report.receipts.unexpectedIds = newReceipts
    .map((receipt) => receipt.id)
    .filter((id) => !expected.has(id));
  report.receipts.records = newReceipts;

  report.receipts.literalPrehistory = {
    requestedMsPerReceipt: RECEIPT_PREHISTORY_MS,
    receiptCount: newReceipts.length,
    completeCount: newReceipts.filter((receipt) => receipt.prehistory.status === 'complete').length,
    startupShortfallCount: newReceipts.filter((receipt) => receipt.prehistory.status === 'startup-shortfall').length,
    coveredMsMinimum: minimum(newReceipts.map((receipt) => receipt.prehistory.coveredMs)),
    retainedFrameCountSumWithOverlap: newReceipts.reduce(
      (total, receipt) => total + receipt.prehistory.frameCount,
      0,
    ),
    thresholdUse: 'reported-literally-but-excluded-from-action-threshold-aggregation',
  };

  const postPressSamples = [];
  const seenFrames = new Set();
  let duplicatePostPressFrames = 0;
  const perReceipt = [];
  for (const receipt of newReceipts) {
    const receiptPostPressSamples = receipt.frameWindow.samples
      .filter((sample) => sample.phase === 'post-press');
    const receiptIntervals = receiptPostPressSamples
      .map((sample) => sample.intervalMs)
      .filter((value) => Number.isFinite(value));
    perReceipt.push({
      id: receipt.id,
      frameSampleCount: receiptPostPressSamples.length,
      intervalSampleCount: receiptIntervals.length,
      intervalMs: summarize(receiptIntervals),
      framesOver25Ms: receiptIntervals.filter((value) => value > 25).length,
    });
    for (const sample of receipt.frameWindow.samples) {
      if (sample.phase !== 'post-press') continue;
      if (seenFrames.has(sample.renderedFrame)) {
        duplicatePostPressFrames += 1;
        continue;
      }
      seenFrames.add(sample.renderedFrame);
      postPressSamples.push(sample);
    }
  }
  const intervals = postPressSamples
    .map((sample) => sample.intervalMs)
    .filter((value) => Number.isFinite(value));
  report.receipts.actionToSettlementWindow = {
    detail: 'Only unique post-press rendered frames are aggregated, from production press through the 30-frame settled tail. Literal 250 ms prehistory is retained per receipt above and never double-counted here.',
    receiptCount: newReceipts.length,
    frameSampleCount: postPressSamples.length,
    intervalSampleCount: intervals.length,
    duplicatePostPressFrames,
    intervalMs: summarize(intervals),
    framesOver16_7Ms: intervals.filter((value) => value > 16.7).length,
    framesOver25Ms: intervals.filter((value) => value > 25).length,
    framesOver33Ms: intervals.filter((value) => value > 33.3).length,
    framesOver50Ms: intervals.filter((value) => value > 50).length,
    perReceipt,
  };
}

function compilePerformanceEvidence() {
  const metrics = report.instrumentation?.performance;
  if (!metrics) return;
  report.performance.finalRollingWindow = {
    detail: 'PerfMonitor final retained rolling frame window; this is not a full-run average.',
    sampleCount: metrics.sampleCount,
    fps: metrics.fps,
    frameMs: metrics.frameMs,
    onePercentLowFps: metrics.onePercentLowFps,
  };
  report.performance.fullMeasuredRun = {
    detail: 'Cumulative frame and long-task counters since reset after route warmup. Timing summaries retain PerfMonitor bounded samples and are labelled separately.',
    requestedDurationMs: config.durationMs,
    actualDurationMs: report.runtime.actualMeasuredDurationMs,
    measuredFrameCount: metrics.measuredFrameCount,
    warmupFramesRemaining: metrics.warmupFramesRemaining,
    framesOver16_7Ms: metrics.framesOver16_7Ms,
    framesOver25Ms: metrics.framesOver25Ms,
    framesOver33Ms: metrics.framesOver33Ms,
    framesOver50Ms: metrics.framesOver50Ms,
    longTasks: metrics.longTasks,
    retainedTimingSummaries: {
      targetQuery: metrics.timings.targetQuery ?? null,
      grappleUpdate: metrics.timings.grappleUpdate ?? null,
      collision: metrics.timings.collision ?? null,
      renderSubmit: metrics.timings.renderSubmit ?? null,
    },
    workerBuildSeparate: report.instrumentation?.streaming
      ? {
          lastMs: report.instrumentation.streaming.lastWorkerBuildMs,
          maxMs: report.instrumentation.streaming.maxWorkerBuildMs,
        }
      : null,
    mainThreadCommitSeparate: report.instrumentation?.streaming
      ? {
          lastMs: report.instrumentation.streaming.lastCommitMs,
          maxMs: report.instrumentation.streaming.maxCommitMs,
        }
      : null,
    grappleActionToSettlement: report.receipts.actionToSettlementWindow,
  };
  report.performance.resourceSnapshot = {
    renderer: metrics.renderer,
    scene: metrics.scene,
    collision: metrics.collision,
    observedTetherInstancesMaximum: report.observations.maxObservedTetherInstances,
    tetherCapacity: report.architecture?.capacity ?? null,
    tetherPoolCount: report.architecture?.instancedMeshConstructionCount ?? null,
  };
}

function validateRun() {
  const measuredRunStarted = benchmarkStartedAt !== null;
  if (report.navigation.responseStatus === null || report.navigation.responseStatus >= 400) {
    addFailure('navigation-http', `Navigation returned ${String(report.navigation.responseStatus)}`);
  }
  for (const [kind, errors] of Object.entries(report.errors)) {
    if (errors.length > 0) addFailure(`browser-${kind}`, `${errors.length} browser ${kind} error(s) occurred`, errors);
  }
  if (report.observations.missingVisibleTerrain.length > 0) {
    addFailure('missing-visible-terrain', `${report.observations.missingVisibleTerrain.length} sampled visible-terrain failure(s) occurred`);
  }
  if (report.observations.continuityErrors.length > 0) {
    addFailure('world-continuity', `${report.observations.continuityErrors.length} continuity failure(s) occurred`);
  }
  if (report.observations.visibilityOrFocusFailures.length > 0) {
    addFailure('headed-page-focus', 'The headed benchmark page became hidden or lost document focus');
  }
  if (measuredRunStarted && report.runtime.actualMeasuredDurationMs < config.durationMs) {
    addFailure('measured-duration', `Measured ${report.runtime.actualMeasuredDurationMs} ms; requested at least ${config.durationMs} ms`);
  }
  if (config.durationMs < DEFAULT_DURATION_MS || config.successfulPairs < DEFAULT_SUCCESSFUL_PAIRS) {
    addFailure(
      'non-authoritative-configuration',
      `Slice 2A proof requires at least ${DEFAULT_DURATION_MS} ms and ${DEFAULT_SUCCESSFUL_PAIRS} successful pairs; configured ${config.durationMs} ms and ${config.successfulPairs}`,
    );
  }
  if (report.route.crossingDelta < 2 || report.route.uniqueChunks.length < 3) {
    addFailure('production-route-crossings', `Production route crossed ${report.route.crossingDelta} boundaries across ${report.route.uniqueChunks.length} chunks`);
  }
  if (report.productionInput.debugActionCalls !== 0) {
    addFailure('debug-action-used', 'The run recorded a prohibited debug-side gameplay action');
  }

  const viewport = report.browser.viewport;
  if (!viewport
      || viewport.innerWidth !== VIEWPORT.width
      || viewport.innerHeight !== VIEWPORT.height
      || viewport.devicePixelRatio !== 1
      || viewport.canvasWidth !== VIEWPORT.width
      || viewport.canvasHeight !== VIEWPORT.height) {
    addFailure('viewport-contract', `Expected exact 1600x900 canvas and viewport at DPR1, observed ${JSON.stringify(viewport)}`);
  }
  const renderer = report.browser.gpu?.renderer ?? '';
  if (!report.browser.gpu?.available || !/apple/i.test(renderer) || !/metal/i.test(renderer)) {
    addFailure('apple-metal-renderer', `Expected Apple Metal hardware renderer, observed ${renderer || 'unavailable'}`);
  }
  if (/swiftshader|llvmpipe|software raster/i.test(renderer)) {
    addFailure('software-renderer', `Software renderer is not valid evidence: ${renderer}`);
  }
  if (!report.architecture?.passed) {
    addFailure('tether-architecture', 'The fixed-capacity one-pool tether source contract failed', report.architecture);
  }

  validateStreamingAndTransitions(measuredRunStarted);
  if (!measuredRunStarted) {
    addFailure('measured-run-not-started', 'The production route failed before reset/warmup completed and the measured grapple schedule never began');
    return;
  }
  validateGrappleReceipts();
  validatePerformance();

  if (report.runtime.finalState?.mode !== 'exploring') {
    addFailure('final-mode', `Final mode was ${String(report.runtime.finalState?.mode)}, expected exploring`);
  }
  if (report.runtime.finalState?.action?.state !== 'Grounded') {
    addFailure('final-action-state', `Final action state was ${String(report.runtime.finalState?.action?.state)}, expected Grounded`);
  }
}

function validateStreamingAndTransitions(requireMeasuredRevisit) {
  const streaming = report.streaming;
  if (!streaming) {
    addFailure('missing-streaming-evidence', 'Runtime streaming instrumentation is missing');
  } else {
    if (streaming.activeChunks !== EXPECTED_VISIBLE_CHUNKS
        || streaming.desiredChunks !== EXPECTED_RESIDENT_CHUNKS
        || streaming.residentChunks !== EXPECTED_RESIDENT_CHUNKS
        || streaming.queuedChunks !== 0
        || streaming.buildingChunks !== 0
        || streaming.completedChunks !== 0
        || streaming.missingVisibleChunks !== 0) {
      addFailure('streaming-final-state', 'Final chunk rings were not complete and quiescent', streaming);
    }
    if (streaming.desiredKeys.length !== EXPECTED_RESIDENT_CHUNKS
        || streaming.residentKeys.length !== EXPECTED_RESIDENT_CHUNKS) {
      addFailure('streaming-coordinate-ledger', 'Desired/resident coordinate ledgers are incomplete');
    }
  }

  const transitions = report.transitions;
  if (!transitions || transitions.status !== 'runtime-owned' || !Array.isArray(transitions.receipts)) {
    addFailure('transition-ledger', 'Runtime-owned transition receipts are missing');
    return;
  }
  if (transitions.activeReceiptId !== null || transitions.cancelledCount !== 0) {
    addFailure('transition-final-state', 'A transition remained active or was cancelled', transitions);
  }
  const completed = transitions.receipts.filter((receipt) => receipt.status === 'completed');
  if (completed.length < 2) {
    addFailure('transition-completed-count', `Only ${completed.length} transition receipts completed`);
  }
  const issues = transitions.receipts.filter((receipt) => receipt.issues?.length > 0);
  if (issues.length > 0) {
    addFailure('transition-integrity-issues', `${issues.length} transition receipt(s) reported issues`, issues);
  }
  for (const receipt of completed) {
    if (receipt.requiredStableFrames !== RECEIPT_SETTLED_FRAMES
        || receipt.stableFrames < RECEIPT_SETTLED_FRAMES
        || receipt.prehistory?.status !== 'complete'
        || receipt.prehistory.coveredMs < RECEIPT_PREHISTORY_MS
        || receipt.frameWindow?.status !== 'completed'
        || receipt.missing?.visibleFrames !== 0
        || receipt.digests?.mismatchCount !== 0
        || receipt.digests?.missingCount !== 0
        || receipt.landmarks?.status !== 'live-resident-owned-metadata'
        || receipt.landmarks?.duplicateCount !== 0
        || receipt.landmarks?.transformMismatchCount !== 0) {
      addFailure('transition-receipt-contract', `${receipt.id} lacks complete stable continuity evidence`, receipt);
      break;
    }
  }
  const revisitEqualities = completed.reduce(
    (total, receipt) => total + (receipt.digests?.revisitEqualityCount ?? 0),
    0,
  );
  if (requireMeasuredRevisit && revisitEqualities < 1) {
    addFailure('transition-revisit-equality', 'No completed transition receipt proved a resident digest revisit equality');
  }
}

function validateGrappleReceipts() {
  const ledger = report.instrumentation?.grapple;
  if (!ledger || ledger.status !== 'runtime-owned') {
    addFailure('grapple-ledger', 'Runtime-owned grapple receipt ledger is missing');
    return;
  }
  const expectedCount = 1 + config.successfulPairs * 2;
  const baseline = new Set(report.runtime.baselineReceiptIds);
  const newReceipts = ledger.receipts.filter((receipt) => !baseline.has(receipt.id));
  if (newReceipts.length !== expectedCount
      || scheduledReceiptIds.length !== expectedCount
      || report.receipts.unexpectedIds.length > 0
      || hasDuplicates(newReceipts.map((receipt) => receipt.id))
      || hasDuplicates(scheduledReceiptIds)
      || !sameStringSet(newReceipts.map((receipt) => receipt.id), scheduledReceiptIds)) {
    addFailure('grapple-receipt-identity', `Expected exactly ${expectedCount} scheduled receipts relative to the fresh-page baseline`, {
      baseline: [...baseline],
      newIds: newReceipts.map((receipt) => receipt.id),
      scheduledReceiptIds,
      unexpectedIds: report.receipts.unexpectedIds,
    });
  }
  if (ledger.capacity !== 32
      || ledger.requestedPrehistoryMs !== RECEIPT_PREHISTORY_MS
      || ledger.requiredSettledFrames !== RECEIPT_SETTLED_FRAMES
      || ledger.activeAttemptId !== null
      || ledger.trackingCount !== 0
      || ledger.settlingCount !== 0) {
    addFailure('grapple-ledger-final-state', 'Grapple ledger capacity/window/final-state contract failed', ledger);
  }

  const scheduleById = new Map(report.schedule.attempts.map((attempt) => [attempt.receiptId, attempt]));
  const descriptorByAnchor = new Map();
  for (const receipt of newReceipts) {
    const plan = scheduleById.get(receipt.id);
    const receiptFailures = validateReceipt(receipt, plan, descriptorByAnchor);
    if (receiptFailures.length > 0) {
      addFailure('grapple-receipt-contract', `${receipt.id} failed exact receipt semantics`, receiptFailures);
      break;
    }
  }
  const recoveryReceipts = newReceipts.filter((receipt) => receipt.outcome.failureReason === 'released-airborne');
  const successReceipts = newReceipts.filter((receipt) => receipt.outcome.failureReason === 'none');
  if (recoveryReceipts.length !== 1 || successReceipts.length !== config.successfulPairs * 2) {
    addFailure('grapple-outcome-counts', `Expected 1 recovery and ${config.successfulPairs * 2} successes`, {
      recovery: recoveryReceipts.map((receipt) => receipt.id),
      success: successReceipts.map((receipt) => receipt.id),
    });
  }
}

function validateReceipt(receipt, plan, descriptorByAnchor) {
  const failures = [];
  const success = plan?.expectedOutcome === 'success';
  if (!plan) failures.push('receipt has no scheduled attempt');
  if (receipt.status !== 'completed' || receipt.classification !== 'production-grapple-attempt') {
    failures.push(`status/classification ${receipt.status}/${receipt.classification}`);
  }
  if (receipt.inputSource !== 'keyboard') failures.push(`input source ${receipt.inputSource}`);
  if (receipt.prehistory.status !== 'complete'
      || receipt.prehistory.requestedMs !== RECEIPT_PREHISTORY_MS
      || receipt.prehistory.coveredMs < RECEIPT_PREHISTORY_MS) {
    failures.push('literal 250 ms prehistory incomplete');
  }
  if (receipt.requiredSettledFrames !== RECEIPT_SETTLED_FRAMES
      || receipt.settledFrames !== RECEIPT_SETTLED_FRAMES
      || receipt.frameWindow.status !== 'completed'
      || receipt.completedAtRenderedFrame === null
      || receipt.frameWindow.samples.length !== receipt.frameWindow.frameSampleCount
      || receipt.frameWindow.intervalSampleCount !== receipt.frameWindow.samples
        .filter((sample) => Number.isFinite(sample.intervalMs)).length) {
    failures.push('30-frame settlement incomplete');
  }
  if (receipt.inputSamples.some((sample) => sample.inputSource !== 'keyboard')
      || !receipt.inputSamples.some((sample) => sample.pressed && sample.held)
      || (!success && !receipt.inputSamples.some((sample) => sample.released && !sample.held))) {
    failures.push(success
      ? 'production press edge missing or input source changed'
      : 'production press/release edge missing');
  }
  if (receipt.fixedUpdates.finalized === null
      || receipt.fixedUpdates.started > receipt.fixedUpdates.lastUpdated
      || receipt.fixedUpdates.lastUpdated > receipt.fixedUpdates.finalized
      || !Number.isFinite(receipt.outcome.finalizedAtMs)) {
    failures.push('fixed-update or finalization ordering invalid');
  }
  if (!receipt.selection || receipt.selection.anchorId !== plan?.expectedAnchorId) {
    failures.push(`locked selection ${receipt.selection?.anchorId ?? 'null'} != ${plan?.expectedAnchorId ?? 'unscheduled'}`);
  }
  if (receipt.selection && receipt.selection.score?.[3] !== receipt.selection.anchorId) {
    failures.push('locked score identity mismatch');
  }
  if (!receipt.consideredAnchors.some((anchor) => anchor.id === receipt.selection?.anchorId)) {
    failures.push('selected anchor absent from considered set');
  }
  if (!nonEmptyString(receipt.descriptorDigests.target)
      || !nonEmptyString(receipt.descriptorDigests.landing)) {
    failures.push('target or landing digest missing');
  } else if (receipt.selection) {
    const pair = `${receipt.descriptorDigests.target}|${receipt.descriptorDigests.landing}`;
    const previous = descriptorByAnchor.get(receipt.selection.anchorId);
    if (previous !== undefined && previous !== pair) failures.push('descriptor digests changed across attempts');
    descriptorByAnchor.set(receipt.selection.anchorId, pair);
  }
  if (receipt.sweepSamples.cable <= 0 || receipt.sweepSamples.player <= 0) {
    failures.push('cable or player sweep samples missing');
  }
  const integrity = receipt.anchorIntegrity;
  if (integrity.inspectedRecordCount < 2
      || integrity.duplicateCount !== 0
      || integrity.sourceOwnershipMismatchCount !== 0
      || integrity.definitionMismatchCount !== 0
      || integrity.digestMismatchCount !== 0
      || integrity.residencyMismatchCount !== 0
      || integrity.transformMismatchCount !== 0) {
    failures.push(`live resident anchor integrity failed: ${JSON.stringify(integrity)}`);
  }
  const finalPosition = receipt.player.final;
  if (receipt.outcome.interruptionReason !== null || finalPosition === null) {
    failures.push('unexpected interruption or absent final position');
  }

  const requiredPhases = success
    ? ['seeking', 'fire', 'latch', 'pull', 'release', 'landing']
    : ['seeking', 'fire', 'latch', 'pull', 'release', 'fall', 'recovery'];
  const forbiddenPhases = success ? ['fall', 'recovery'] : ['landing'];
  for (const phase of requiredPhases) {
    if (receipt.phases[phase] === null) failures.push(`missing phase ${phase}`);
  }
  for (const phase of forbiddenPhases) {
    if (receipt.phases[phase] !== null) failures.push(`unexpected phase ${phase}`);
  }
  const phaseStamps = requiredPhases.map((phase) => receipt.phases[phase]).filter(Boolean);
  for (let index = 1; index < phaseStamps.length; index += 1) {
    if (phaseStamps[index].fixedUpdate < phaseStamps[index - 1].fixedUpdate
        || phaseStamps[index].timestampMs < phaseStamps[index - 1].timestampMs) {
      failures.push('phase stamps regress');
      break;
    }
  }
  if (receipt.chunks.latch === null) failures.push('latch chunk snapshot missing');
  if (success && receipt.chunks.landing === null) failures.push('landing chunk snapshot missing');
  if (!success && receipt.chunks.landing !== null) failures.push('recovery receipt has a landing snapshot');
  for (const [name, snapshot] of [['latch', receipt.chunks.latch], ['landing', receipt.chunks.landing]]) {
    if (snapshot === null) continue;
    if (snapshot.active.length !== EXPECTED_VISIBLE_CHUNKS
        || snapshot.desired.length !== EXPECTED_RESIDENT_CHUNKS
        || snapshot.resident.length < EXPECTED_VISIBLE_CHUNKS
        || snapshot.resident.length > EXPECTED_RESIDENT_CHUNKS
        || snapshot.active.some((key) => !snapshot.resident.includes(key))
        || !snapshot.active.includes('-2:-2')
        || !snapshot.active.includes('-3:-2')
        || !snapshot.desired.includes('-2:-2')
        || !snapshot.desired.includes('-3:-2')
        || !snapshot.resident.includes('-2:-2')
        || !snapshot.resident.includes('-3:-2')
        || hasDuplicates(snapshot.active)
        || hasDuplicates(snapshot.desired)
        || hasDuplicates(snapshot.resident)) {
      failures.push(`${name} chunk snapshot lacks exact active/desired/resident endpoint residency`);
    }
  }

  if (success) {
    if (receipt.outcome.failureReason !== 'none') failures.push(`success failureReason ${receipt.outcome.failureReason}`);
    if (plan && finalPosition && (
      distanceXZ(finalPosition, plan.expectedEnd) > 0.45
      || Math.abs(finalPosition.y - plan.expectedEnd.y) > 0.2
    )) {
      failures.push(`success final position ${JSON.stringify(finalPosition)}`);
    }
  } else {
    if (receipt.outcome.failureReason !== 'released-airborne') {
      failures.push(`recovery failureReason ${receipt.outcome.failureReason}`);
    }
    if (finalPosition && (
      distanceXZ(finalPosition, NEAR_PAD) > 1.25
      || Math.abs(finalPosition.y - NEAR_PAD.y) > 0.2
    )) {
      failures.push(`recovery final position ${JSON.stringify(finalPosition)}`);
    }
  }
  return failures;
}

function validatePerformance() {
  const metrics = report.instrumentation?.performance;
  const grapplePerformance = report.instrumentation?.grapplePerformance;
  const actionWindow = report.receipts.actionToSettlementWindow;
  if (!metrics || !grapplePerformance || !actionWindow) {
    addFailure('performance-evidence', 'Performance, grapple timing, or action-window evidence is missing');
    return;
  }
  if (metrics.sampleCount < 120 || metrics.measuredFrameCount <= metrics.sampleCount || metrics.warmupFramesRemaining !== 0) {
    addFailure('global-frame-ledger', 'PerfMonitor did not retain a warmed rolling window plus longer cumulative run', metrics);
  }
  if (metrics.fps < GATES.finalRollingFpsMinimum) {
    addFailure('final-rolling-fps', `Final rolling FPS ${metrics.fps} is below ${GATES.finalRollingFpsMinimum}`);
  }
  if (metrics.frameMs.p95 > GATES.globalFrameP95MsMaximum) {
    addFailure('global-frame-p95', `Final rolling frame p95 ${metrics.frameMs.p95} ms exceeds ${GATES.globalFrameP95MsMaximum} ms`);
  }
  if (actionWindow.intervalSampleCount <= 0
      || actionWindow.duplicatePostPressFrames !== 0
      || actionWindow.intervalMs.p95 > GATES.grappleFrameP95MsMaximum
      || actionWindow.framesOver25Ms > GATES.grappleFramesOver25MsMaximum
      || actionWindow.perReceipt.some((receipt) => (
        receipt.intervalSampleCount <= 0
        || receipt.intervalMs.p95 > GATES.grappleFrameP95MsMaximum
        || receipt.framesOver25Ms > GATES.grappleFramesOver25MsMaximum
      ))) {
    addFailure('grapple-frame-window', 'Unique action-to-settlement frame gate failed', actionWindow);
  }
  if (grapplePerformance.status !== 'measured'
      || !grapplePerformance.targetQuery
      || grapplePerformance.targetQuery.p95 > GATES.targetQueryP95MsMaximum) {
    addFailure('target-query-p95', `Target-query p95 was ${grapplePerformance.targetQuery?.p95 ?? 'missing'} ms`);
  }
  if (!grapplePerformance.grappleUpdate
      || grapplePerformance.grappleUpdate.p95 > GATES.grappleUpdateP95MsMaximum) {
    addFailure('grapple-update-p95', `Grapple-update p95 was ${grapplePerformance.grappleUpdate?.p95 ?? 'missing'} ms`);
  }
  if (metrics.renderer.calls > GATES.drawCallsMaximum
      || metrics.renderer.triangles > GATES.trianglesMaximum
      || metrics.renderer.points !== 0
      || metrics.renderer.lines !== 0) {
    addFailure('renderer-resource-gates', 'Renderer draw/triangle/primitive gate failed', metrics.renderer);
  }
  if (metrics.scene.objects > GATES.liveObjectsMaximum
      || metrics.scene.uniqueMaterials > GATES.uniqueMaterialsMaximum) {
    addFailure('scene-resource-gates', 'Scene object/material gate failed', metrics.scene);
  }
  if (report.observations.maxObservedTetherInstances <= 0
      || report.observations.maxObservedTetherInstances > GATES.tetherInstancesMaximum) {
    addFailure('runtime-tether-instances', `Observed tether maximum ${report.observations.maxObservedTetherInstances}; expected 1..${GATES.tetherInstancesMaximum}`);
  }
  if (!metrics.timings.renderSubmit || !metrics.timings.collision) {
    addFailure('main-thread-timing-separation', 'Render-submit or collision timing summary is missing');
  }
}

async function inspectArchitectureContract() {
  const sourceUrl = new URL('../src/style/GrappleTetherView.ts', import.meta.url);
  const appUrl = new URL('../src/app/ArdentIsleApp.ts', import.meta.url);
  const source = await readFile(sourceUrl, 'utf8');
  const appSource = await readFile(appUrl, 'utf8');
  const capacityMatch = source.match(/export const GRAPPLE_TETHER_CAPACITY\s*=\s*(\d+)/);
  const capacity = capacityMatch ? Number(capacityMatch[1]) : null;
  const instancedMeshConstructionCount = [...source.matchAll(/new InstancedMesh\s*\(/g)].length;
  const fixedPoolMetadataCount = [...source.matchAll(/userData\.pool\s*=\s*['"]grapple-tether['"]/g)].length;
  const viewConstructionCount = [...appSource.matchAll(/new GrappleTetherView\s*\(/g)].length;
  const updateBody = source.slice(source.indexOf('  update(state:'), source.indexOf('  clear():'));
  const runtimeAllocationCount = [...updateBody.matchAll(/new\s+(?:InstancedMesh|BufferGeometry|BoxGeometry|Mesh)\s*\(/g)].length;
  const failures = [];
  if (capacity !== EXPECTED_TETHER_CAPACITY) failures.push(`capacity ${String(capacity)} != ${EXPECTED_TETHER_CAPACITY}`);
  if (instancedMeshConstructionCount !== 1) failures.push(`${instancedMeshConstructionCount} InstancedMesh constructions != 1`);
  if (fixedPoolMetadataCount !== 1) failures.push(`${fixedPoolMetadataCount} grapple-tether pool tags != 1`);
  if (viewConstructionCount !== 1) failures.push(`${viewConstructionCount} live GrappleTetherView constructions != 1`);
  if (runtimeAllocationCount !== 0) failures.push(`${runtimeAllocationCount} render-object allocations inside update()`);
  return {
    source: relativeToRepository(new URL(sourceUrl).pathname),
    capacity,
    instancedMeshConstructionCount,
    fixedPoolMetadataCount,
    viewConstructionCount,
    runtimeAllocationCount,
    passed: failures.length === 0,
    failures,
  };
}

function installRuntimeListeners(targetPage) {
  const expectedOrigin = new URL(config.url).origin;
  targetPage.on('console', (message) => {
    if (message.type() !== 'error') return;
    report.errors.console.push({
      atMs: elapsedSinceStart(),
      text: message.text(),
      location: message.location(),
    });
  });
  targetPage.on('pageerror', (error) => {
    report.errors.page.push({ atMs: elapsedSinceStart(), message: error.message, stack: error.stack ?? null });
  });
  targetPage.on('crash', () => {
    report.errors.crash.push({ atMs: elapsedSinceStart(), message: 'Page crashed' });
  });
  targetPage.on('requestfailed', (request) => {
    report.errors.request.push({
      atMs: elapsedSinceStart(),
      url: request.url(),
      method: request.method(),
      failure: request.failure(),
    });
  });
  targetPage.on('response', (response) => {
    if (response.status() < 400) return;
    report.errors.http.push({
      atMs: elapsedSinceStart(),
      url: response.url(),
      status: response.status(),
      statusText: response.statusText(),
    });
  });
  targetPage.on('request', (request) => {
    const url = request.url();
    if (isAllowedLocalUrl(url, expectedOrigin)) return;
    report.errors.externalOrigin.push({
      atMs: elapsedSinceStart(),
      url,
      method: request.method(),
      resourceType: request.resourceType(),
    });
  });
  targetPage.on('websocket', (socket) => {
    const url = socket.url();
    const normalized = url.replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
    if (isAllowedLocalUrl(normalized, expectedOrigin)) return;
    report.errors.websocket.push({ atMs: elapsedSinceStart(), url });
  });
}

async function readGpuInfo(targetPage) {
  return targetPage.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const context = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl');
    if (!context) return { available: false, vendor: null, renderer: null, version: null };
    const extension = context.getExtension('WEBGL_debug_renderer_info');
    return {
      available: true,
      vendor: extension
        ? context.getParameter(extension.UNMASKED_VENDOR_WEBGL)
        : context.getParameter(context.VENDOR),
      renderer: extension
        ? context.getParameter(extension.UNMASKED_RENDERER_WEBGL)
        : context.getParameter(context.RENDERER),
      version: context.getParameter(context.VERSION),
    };
  });
}

async function readViewport(targetPage) {
  return targetPage.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio,
    canvasWidth: document.querySelector('canvas')?.width ?? null,
    canvasHeight: document.querySelector('canvas')?.height ?? null,
  }));
}

function chooseProductionDirection(dx, dz) {
  const length = Math.hypot(dx, dz);
  if (length <= 0) return PRODUCTION_DIRECTIONS[0];
  const x = dx / length;
  const z = dz / length;
  return PRODUCTION_DIRECTIONS.reduce((best, candidate) => (
    candidate.worldX * x + candidate.worldZ * z > best.worldX * x + best.worldZ * z
      ? candidate
      : best
  ));
}

function requireGroundedRouteState(sample, waypointIndex) {
  if (sample.mode !== 'exploring') throw new Error(`Route left exploring mode at waypoint ${waypointIndex}`);
  if (sample.action.state !== 'Grounded' || sample.action.grounded !== true) {
    throw new Error(`Route entered ${sample.action.state} at waypoint ${waypointIndex}`);
  }
  if (!isFiniteGround(sample.player)) {
    throw new Error(`Route lost valid terrain support at waypoint ${waypointIndex}`);
  }
}

function addFailure(code, message, details = null) {
  if (report.failures.some((failure) => failure.code === code)) return;
  report.failures.push({ code, message, details });
}

async function findSystemChrome() {
  const candidates = [
    process.env.ARDENT_CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/opt/google/chrome/chrome',
    process.env.PROGRAMFILES
      ? path.join(process.env.PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe')
      : null,
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await access(candidate, fsConstants.X_OK);
      return candidate;
    } catch {
      // Try the next installed Chrome candidate.
    }
  }
  throw new Error('Installed system Chrome was not found. Set ARDENT_CHROME_PATH to its executable.');
}

function isAllowedLocalUrl(value, expectedOrigin) {
  if (/^(?:data|blob|about):/.test(value)) return true;
  try {
    return new URL(value).origin === expectedOrigin;
  } catch {
    return false;
  }
}

function summarize(values) {
  if (values.length === 0) return { mean: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  const sorted = [...values].sort((left, right) => left - right);
  const percentile = (fraction) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
  return {
    mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: sorted.at(-1),
  };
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

function distanceXZ(left, right) {
  const leftX = left.worldX ?? left.x;
  const leftZ = left.worldZ ?? left.z;
  const rightX = right.worldX ?? right.x;
  const rightZ = right.worldZ ?? right.z;
  return Math.hypot(leftX - rightX, leftZ - rightZ);
}

function isFiniteGround(player) {
  return Number.isFinite(player.worldX)
    && Number.isFinite(player.worldY)
    && Number.isFinite(player.worldZ)
    && player.worldY > 0;
}

function hasDuplicates(values) {
  return new Set(values).size !== values.length;
}

function sameStringSet(left, right) {
  return left.length === right.length && left.every((value) => right.includes(value));
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.length > 0;
}

function minimum(values) {
  return values.length === 0 ? null : Math.min(...values);
}

function compareChunkKeys(left, right) {
  const [leftX, leftZ] = left.split(':').map(Number);
  const [rightX, rightZ] = right.split(':').map(Number);
  return leftX - rightX || leftZ - rightZ;
}

function readPositiveInteger(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new TypeError(`${name} must be a positive integer, received ${raw}`);
  }
  return parsed;
}

function readNonNegativeInteger(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new TypeError(`${name} must be a non-negative integer, received ${raw}`);
  }
  return parsed;
}

function sanitizeLabel(value) {
  const sanitized = value.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!sanitized) throw new TypeError('ARDENT_RUN_LABEL must contain at least one letter or number');
  return sanitized;
}

function measuredElapsed() {
  return benchmarkStartedAt === null ? 0 : round(performance.now() - benchmarkStartedAt);
}

function elapsedSinceStart() {
  return round(performance.now() - harnessStartedAt);
}

function relativeToRepository(filePath) {
  return path.relative(process.cwd(), filePath) || '.';
}

function round(value) {
  return Math.round(value * 1_000) / 1_000;
}
