import { constants as fsConstants } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { performance } from 'node:perf_hooks';

import { chromium } from 'playwright';

const VIEWPORT = Object.freeze({ width: 1600, height: 900 });
const STATE_STORAGE_KEY = 'ardent-isle.slice-1.world-state';
const FIXTURE_SESSION_MARKER = 'ardent-isle.slice3a-smoke-fixture-applied';
const CINDER_ID = 'cinder-court';
const CINDER_DIGEST = 'cinder-court-v1:a015d63f';
const FIRST_NIGHT_ID = 'archive-threshold:first-night';
const FIRST_NIGHT_DIGEST = 'first-night-v1:1df916ed';
const FAR_ANCHOR = 'retrieval-span:far';
const RETURN_ANCHOR = 'retrieval-span:return';
const NEAR_PAD = Object.freeze({ x: -20, y: 6, z: -15 });
const FAR_PAD = Object.freeze({ x: -26, y: 7, z: -19 });
const WARD_EMBER_POSITION = Object.freeze({ x: -30.5, z: -28.5 });
const EXPECTED_BEACON_CELL = Object.freeze({ x: 0, z: 3 });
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
const COURT_APPROACH = Object.freeze([
  Object.freeze({ x: -26.5, z: -20.5, tolerance: 0.34 }),
  Object.freeze({ x: -27.5, z: -21.5, tolerance: 0.34 }),
  Object.freeze({ x: -28.5, z: -22.5, tolerance: 0.34 }),
  Object.freeze({ x: -29.5, z: -23.5, tolerance: 0.34 }),
  Object.freeze({ x: -30.5, z: -24.5, tolerance: 0.34 }),
  Object.freeze({ x: -31.2, z: -25.6, tolerance: 0.2 }),
]);
const HOME_APPROACH = Object.freeze([
  Object.freeze({ x: -7.5, z: -7.5, tolerance: 0.46 }),
  Object.freeze({ x: -4.5, z: -4.5, tolerance: 0.46 }),
  Object.freeze({ x: -1.5, z: -1.5, tolerance: 0.46 }),
  Object.freeze({ x: 0.5, z: 0.5, tolerance: 0.28 }),
  Object.freeze({ x: 0.5, z: 2.5, tolerance: 0.18 }),
]);
const NIGHT_STAGING = Object.freeze({ x: 0.7, z: 4.6, tolerance: 0.18 });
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
const LEGACY_CINDER_DEFEAT_FIXTURE = Object.freeze({
  version: 1,
  cells: Object.freeze([]),
  stableEntities: Object.freeze([
    Object.freeze({
      id: `encounter:${CINDER_ID}`,
      state: Object.freeze({
        version: 2,
        encounterId: CINDER_ID,
        definitionDigest: CINDER_DIGEST,
        defeated: true,
        defeatPositionX: -31.5,
        defeatPositionY: 8,
        defeatPositionZ: -28.5,
        defeatFacingX: 0,
        defeatFacingZ: 1,
      }),
    }),
  ]),
});

const config = Object.freeze({
  url: requireLocalUrl(),
  readyTimeoutMs: readPositiveInteger('ARDENT_READY_TIMEOUT_MS', 60_000),
  routeTimeoutMs: readPositiveInteger('ARDENT_ROUTE_TIMEOUT_MS', 120_000),
  actionTimeoutMs: readPositiveInteger('ARDENT_ACTION_TIMEOUT_MS', 15_000),
  routePulseMs: readPositiveInteger('ARDENT_ROUTE_PULSE_MS', 45),
  routeSettleMs: readPositiveInteger('ARDENT_ROUTE_SETTLE_MS', 55),
  outputDirectory: path.resolve(process.cwd(), 'output', 'playwright', 'slice3a-live-smoke'),
});

const artifacts = Object.freeze({
  report: path.join(config.outputDirectory, 'report.json'),
  intro: path.join(config.outputDirectory, '00-fixture-intro-1600x900.png'),
  carried: path.join(config.outputDirectory, '01-ward-ember-carried-1600x900.png'),
  placed: path.join(config.outputDirectory, '02-beacon-placed-1600x900.png'),
  pulse: path.join(config.outputDirectory, '03-grounding-pulse-1600x900.png'),
  firstDawn: path.join(config.outputDirectory, '04-first-dawn-1600x900.png'),
});

await mkdir(config.outputDirectory, { recursive: true });
await Promise.all(Object.values(artifacts).map((artifact) => rm(artifact, { force: true })));

const report = {
  schemaVersion: 1,
  scope: 'fixture-production-path-smoke-not-complete-slice-acceptance',
  status: 'running',
  startedAt: new Date().toISOString(),
  completedAt: null,
  config: {
    url: config.url,
    viewport: { ...VIEWPORT },
    deviceScaleFactor: 1,
    browserMode: 'headed-system-chrome-apple-metal',
    inputAuthority: 'post-load production keyboard only',
  },
  fixture: {
    classification: 'disclosed-legacy-cinder-defeat-preload',
    authority: 'context.addInitScript localStorage preload before first document only',
    storageKey: STATE_STORAGE_KEY,
    snapshot: LEGACY_CINDER_DEFEAT_FIXTURE,
    expectedMigration: 'one available Ward Ember in day; Watcher remains defeated',
    afterLoadDebugGameplayCalls: 0,
    observed: null,
    finalPersisted: null,
  },
  browser: {
    executablePath: null,
    version: null,
    initialStorageState: null,
    viewport: null,
    gpu: null,
  },
  input: {
    uiEntryClicks: 0,
    keyboardEvents: [],
    prohibitedCalls: {
      directStateMutationAfterLoad: 0,
      syntheticDomEvents: 0,
      syntheticTime: 0,
      debugGameplayCallsAfterLoad: 0,
    },
  },
  route: {
    startCrossings: null,
    endCrossings: null,
    crossingDelta: null,
    outboundReceiptId: null,
    returnReceiptId: null,
    waypoints: [],
  },
  archive: {
    initial: null,
    collected: null,
    returned: null,
    placed: null,
    night: null,
    pulse: null,
    firstDawn: null,
    receipt: null,
    receiptObservation: null,
    orderedReceiptEvidence: null,
  },
  combat: {
    pulseOpening: null,
    pulseStrike: null,
    followupStrikes: [],
    defeated: null,
    pulseReceiptEvidence: null,
    firstNightReceiptEvidence: null,
  },
  performance: null,
  peakEvidence: null,
  streaming: null,
  parityChecks: [],
  gates: [],
  errors: {
    console: [],
    page: [],
    crash: [],
    request: [],
    http: [],
    externalOrigin: [],
  },
  failures: [],
  openGates: [
    {
      id: 'clean-uninterrupted-full-loop',
      reason: 'This bounded route discloses and uses a matching legacy Cinder-defeat preload.',
    },
    {
      id: 'reload-matrix',
      reason: 'Separate carried-owner, dusk-arming, unfinished-night, terminal, and idempotent second-load scenarios are not exercised here.',
    },
    {
      id: 'physical-controller',
      reason: 'This headed smoke is intentionally production-keyboard only.',
    },
    {
      id: 'exact-archive-action-window-frames-over-25',
      reason: 'Archive boundary resource records expose rolling/cumulative counters, not a separately reset exact action window.',
    },
    {
      id: 'archive-receipt-global-browser-long-task-observers',
      reason: 'The in-memory Archive receipt has no global browser-error or PerformanceObserver long-task source; Playwright listener arrays and the global performance snapshot are disclosed separately and are not equivalent receipt evidence.',
    },
  ],
  artifacts: Object.fromEntries(
    Object.entries(artifacts).map(([key, value]) => [key, path.relative(process.cwd(), value)]),
  ),
};

let browser;
let context;
let page;
const heldKeys = new Set();
const harnessStartedAt = performance.now();

try {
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
  context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  report.browser.initialStorageState = await context.storageState();
  requireCondition(
    report.browser.initialStorageState.cookies.length === 0
      && report.browser.initialStorageState.origins.length === 0,
    'Slice 3A fixture context was not fresh before preload',
  );
  await context.addInitScript(({ storageKey, marker, snapshot }) => {
    if ((location.protocol === 'http:' || location.protocol === 'https:')
        && sessionStorage.getItem(marker) === null) {
      localStorage.setItem(storageKey, JSON.stringify(snapshot));
      sessionStorage.setItem(marker, '1');
    }
  }, {
    storageKey: STATE_STORAGE_KEY,
    marker: FIXTURE_SESSION_MARKER,
    snapshot: LEGACY_CINDER_DEFEAT_FIXTURE,
  });
  page = await context.newPage();
  installRuntimeListeners();
  await page.bringToFront();
  const response = await page.goto(config.url, { waitUntil: 'domcontentloaded', timeout: config.readyTimeoutMs });
  requireCondition(response !== null && response.status() < 400,
    `Slice 3A navigation returned ${response?.status()}`);
  await waitForIntroReady();
  report.browser.viewport = await readViewport();
  report.browser.gpu = await readGpuInfo();
  validateViewportAndGpu();
  await assertTextStateParity('fixture-intro');

  const intro = await readState();
  requireCondition(intro.mode === 'intro'
      && intro.combat.encounterId === CINDER_ID
      && intro.combat.phase === 'Defeated'
      && intro.combat.enemyDefeated
      && intro.archive.resourceState === 'available'
      && intro.archive.cyclePhase === 'day'
      && !intro.archive.beaconPlaced,
  `Legacy fixture did not migrate to one available Ember: ${JSON.stringify(compactState(intro))}`);
  report.archive.initial = compactState(intro);
  report.fixture.observed = await readPassiveStorageTruth();
  requireCondition(report.fixture.observed.cinderDefeated
      && report.fixture.observed.archiveResourceState === 'available',
  `Persisted migration truth was invalid: ${JSON.stringify(report.fixture.observed)}`);
  await capture(artifacts.intro);

  await page.locator('#enter-btn').click();
  report.input.uiEntryClicks += 1;
  const entered = await waitForState(
    (state) => state.mode === 'exploring' && state.action.state === 'Grounded',
    'production UI entry',
    config.readyTimeoutMs,
  );
  report.route.startCrossings = entered.world.crossedBoundaries;
  await page.waitForTimeout(300);

  await navigateProductionPoints(ROUTE_WAYPOINTS, 'outbound-gate-road');
  await performOutboundTraversal();
  await navigateProductionPoints([
    ...COURT_APPROACH,
    Object.freeze({ ...WARD_EMBER_POSITION, tolerance: 0.42 }),
  ], 'outbound-court-to-ember');
  const available = await waitForState(
    (state) => state.archive.interactionTarget?.kind === 'ward-ember'
      && state.archive.interactionTarget.eligible,
    'eligible Ward Ember interaction',
  );
  requireCondition(available.archive.resourceState === 'available'
      && available.archive.carriedCount === 0,
  'Ward Ember interaction began from invalid conservation truth');
  await pressProductionKey('KeyE', 'collect-ward-ember');
  const collected = await waitForState(
    (state) => state.archive.resourceState === 'carried'
      && state.archive.carriedCount === 1
      && state.archive.cyclePhase === 'dusk-return',
    'production Ward Ember collection',
  );
  report.archive.collected = compactState(collected);
  await assertTextStateParity('ward-ember-collected');
  await capture(artifacts.carried);

  await navigateProductionPoints([
    ...[...COURT_APPROACH].reverse(),
    Object.freeze({ x: FAR_PAD.x, z: FAR_PAD.z, tolerance: 0.38 }),
  ], 'return-court-to-far-pad');
  await performReturnTraversal();
  await navigateProductionPoints([...ROUTE_WAYPOINTS].reverse(), 'return-near-pad-to-gate');
  await navigateProductionPoints(HOME_APPROACH, 'return-gate-to-threshold');
  const returned = await waitForState(
    (state) => state.archive.resourceState === 'carried'
      && state.archive.interactionTarget?.kind === 'beacon-cell'
      && state.archive.interactionTarget.eligible,
    'eligible Grounding Beacon placement',
  );
  requireCondition(equalCell(returned.archive.interactionTarget.cell, EXPECTED_BEACON_CELL),
    `Production positioning selected unexpected Beacon cell ${JSON.stringify(returned.archive.interactionTarget.cell)}`);
  report.archive.returned = compactState(returned);
  await pressProductionKey('KeyE', 'place-grounding-beacon');
  const placed = await waitForState(
    (state) => state.archive.resourceState === 'spent'
      && state.archive.carriedCount === 0
      && state.archive.beaconPlaced
      && equalCell(state.archive.beaconCell, EXPECTED_BEACON_CELL)
      && state.archive.cyclePhase === 'dusk-arming',
    'production Grounding Beacon placement',
  );
  report.archive.placed = compactState(placed);
  await assertTextStateParity('grounding-beacon-placed');
  await capture(artifacts.placed);

  await navigateProductionPoints([NIGHT_STAGING], 'threshold-night-staging');
  const night = await waitForState(
    (state) => state.archive.cyclePhase === 'night'
      && state.archive.encounterLifecycle === 'first-night'
      && state.archive.nightEnemy?.id === 'archive-threshold:ash-prowler',
    'eight-second dusk arming and First Night activation',
    20_000,
  );
  report.archive.night = compactState(night);
  const pulse = await waitForState(
    (state) => state.archive.cyclePhase === 'night'
      && state.archive.pulse.active
      && state.combat.encounterId === FIRST_NIGHT_ID
      && state.combat.phase === 'Staggered'
      && state.combat.enemyHealth === 3,
    'one zero-damage Grounding Beacon pulse',
    20_000,
    2,
  );
  report.archive.pulse = compactState(pulse);
  report.combat.pulseOpening = compactCombat(pulse);
  const pulseCapture = capture(artifacts.pulse);

  let chainReady = await moveNearEnemy(1.0, 'pulse-stagger-range');
  if (facingDotToPoint(chainReady, chainReady.combat.enemyPosition) < 0.86) {
    const direction = chooseProductionDirection(
      chainReady.combat.enemyPosition.x - chainReady.player.worldX,
      chainReady.combat.enemyPosition.z - chainReady.player.worldZ,
    );
    await holdProductionKeys(direction.keys, 18, 'pulse-stagger-facing');
    chainReady = await readState();
  }
  requireCondition(chainReady.combat.phase === 'Staggered'
      && chainReady.combat.phaseUpdate <= 32
      && distanceXZ(chainReady.player, chainReady.combat.enemyPosition) <= 1.08
      && facingDotToPoint(chainReady, chainReady.combat.enemyPosition) >= 0.86,
  `Pulse opening was not a legal two-step stance: ${JSON.stringify(compactCombat(chainReady))}`);
  await pressProductionKey('KeyJ', 'first-night-pulse-opening-primary');
  const pulseStrike = await waitForState(
    (state) => state.combat.phase === 'Staggered'
      && state.combat.enemyHealth === 2,
    'First Night pulse-opening damage',
    config.actionTimeoutMs,
    2,
  );
  await pulseCapture;
  report.combat.pulseStrike = compactCombat(pulseStrike);
  const defeated = await finishFirstNightWithProductionStrikes();
  report.combat.defeated = compactCombat(defeated);

  const firstDawn = await waitForState(
    (state) => state.archive.cyclePhase === 'first-dawn'
      && state.archive.phaseUpdate === 240
      && state.archive.nightOutcome === 'defeated'
      && state.archive.resourceState === 'spent'
      && state.archive.beaconPlaced,
    'frozen First Dawn update 240',
    12_000,
  );
  const receiptObservation = await observeArchiveReceipt(
    (ledger) => ledger.status === 'completed'
      && ledger.receipt?.classification === 'production-archive-loop'
      && ledger.receipt.dawnSettlement.contiguousStableFrames === 30,
    'completed Archive loop receipt',
    12_000,
  );
  report.archive.receiptObservation = receiptObservation;
  report.archive.firstDawn = compactState(firstDawn);
  await assertTextStateParity('frozen-first-dawn');
  await capture(artifacts.firstDawn);

  const instrumentation = await readInstrumentation();
  report.archive.receipt = instrumentation.archive;
  report.performance = instrumentation.performance;
  report.streaming = instrumentation.streaming;
  report.fixture.finalPersisted = await readPassiveStorageTruth();
  report.combat.pulseReceiptEvidence = validatePulseReceiptEvidence(instrumentation);
  report.combat.firstNightReceiptEvidence = summarizeFirstNightReceipt(instrumentation);
  report.archive.orderedReceiptEvidence = summarizeOrderedArchiveReceipt(instrumentation.archive.receipt);
  report.peakEvidence = summarizePeakEvidence(instrumentation);
  report.route.endCrossings = firstDawn.world.crossedBoundaries;
  report.route.crossingDelta = report.route.endCrossings - report.route.startCrossings;
  validateFinalTruth(firstDawn, instrumentation);
  validateGates(instrumentation);
  requireCondition(report.errors.console.length === 0, 'console errors were recorded');
  requireCondition(report.errors.page.length === 0, 'page errors were recorded');
  requireCondition(report.errors.crash.length === 0, 'page crashes were recorded');
  requireCondition(report.errors.request.length === 0, 'failed requests were recorded');
  requireCondition(report.errors.http.length === 0, 'HTTP errors were recorded');
  requireCondition(report.errors.externalOrigin.length === 0, 'external-origin requests were recorded');
} catch (error) {
  addFailure('runtime', error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  await releaseAllKeys();
  if (browser) await browser.close();
  report.completedAt = new Date().toISOString();
  report.status = report.failures.length > 0
    ? 'failed'
    : report.openGates.length > 0
      ? 'passed-with-open-gates'
      : 'passed';
  await writeFile(artifacts.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  process.stdout.write(`${JSON.stringify({
    status: report.status,
    report: report.artifacts.report,
    fixture: report.fixture,
    route: report.route,
    archive: {
      initial: report.archive.initial,
      collected: report.archive.collected,
      placed: report.archive.placed,
      pulse: report.archive.pulse,
      firstDawn: report.archive.firstDawn,
      receiptStatus: report.archive.receipt?.status ?? null,
    },
    combat: report.combat,
    performance: report.performance,
    streaming: report.streaming,
    gates: report.gates,
    openGates: report.openGates,
    errors: report.errors,
    failures: report.failures,
  }, null, 2)}\n`);
  if (report.status === 'failed') process.exitCode = 1;
}

async function waitForIntroReady() {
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
  throw new Error('Timed out waiting for Slice 3A intro readiness');
}

async function performOutboundTraversal() {
  const near = await readState();
  requireCondition(distanceXZ(near.player, NEAR_PAD) <= 1.15
      && Math.abs(near.player.worldY - NEAR_PAD.y) <= 0.2,
  'Outbound route missed the authored near pad');
  const receiptIds = new Set((await readInstrumentation()).grapple.receipts.map((receipt) => receipt.id));
  await orientTowardPoint(FAR_PAD, 'outbound-far-anchor-facing');
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.action.selectedAnchorId === FAR_ANCHOR
      && state.action.eligible,
    'outbound far-anchor eligibility',
  );
  await keyDown('Space', 'outbound-retrieval-span-hold');
  try {
    await waitForState(
      (state) => state.action.state === 'Grounded' && distanceXZ(state.player, FAR_PAD) <= 0.45,
      'outbound Retrieval Span landing',
    );
  } finally {
    await keyUp('Space', 'outbound-retrieval-span-hold');
  }
  const receipt = await waitForGrappleReceipt(
    (candidate) => !receiptIds.has(candidate.id)
      && candidate.status === 'completed'
      && candidate.selection?.anchorId === FAR_ANCHOR
      && candidate.outcome.completionKind === 'traversal',
    'outbound Retrieval Span receipt',
  );
  report.route.outboundReceiptId = receipt.id;
}

async function performReturnTraversal() {
  const far = await readState();
  requireCondition(distanceXZ(far.player, FAR_PAD) <= 1.2,
    'Return traversal did not begin on the far pad');
  const receiptIds = new Set((await readInstrumentation()).grapple.receipts.map((receipt) => receipt.id));
  await orientTowardPoint(NEAR_PAD, 'return-near-anchor-facing');
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.action.selectedAnchorId === RETURN_ANCHOR
      && state.action.eligible,
    'return anchor eligibility',
  );
  await keyDown('Space', 'return-retrieval-span-hold');
  try {
    await waitForState(
      (state) => state.action.state === 'Grounded' && distanceXZ(state.player, NEAR_PAD) <= 0.5,
      'return Retrieval Span landing',
    );
  } finally {
    await keyUp('Space', 'return-retrieval-span-hold');
  }
  const receipt = await waitForGrappleReceipt(
    (candidate) => !receiptIds.has(candidate.id)
      && candidate.status === 'completed'
      && candidate.selection?.anchorId === RETURN_ANCHOR
      && candidate.outcome.completionKind === 'traversal',
    'return Retrieval Span receipt',
  );
  report.route.returnReceiptId = receipt.id;
}

async function navigateProductionPoints(points, label) {
  const deadline = performance.now() + config.routeTimeoutMs;
  for (const [index, target] of points.entries()) {
    const waypoint = {
      label,
      index: index + 1,
      target: { ...target },
      pulses: 0,
      finalDistance: null,
    };
    report.route.waypoints.push(waypoint);
    let bestDistance = Number.POSITIVE_INFINITY;
    let stalledPulses = 0;
    while (performance.now() < deadline) {
      const state = await readState();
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
      requireCondition(stalledPulses < 45,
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

async function moveNearEnemy(stopDistance, label) {
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const state = await readState();
    requireCondition(state.action.state === 'Grounded',
      `${label} requires Grounded, saw ${state.action.state}`);
    requireCondition(state.combat.phase === 'Staggered',
      `${label} lost the pulse opening at ${state.combat.phase}:${state.combat.phaseUpdate}`);
    const distance = distanceXZ(state.player, state.combat.enemyPosition);
    if (distance <= stopDistance) return state;
    const direction = chooseProductionDirection(
      state.combat.enemyPosition.x - state.player.worldX,
      state.combat.enemyPosition.z - state.player.worldZ,
    );
    await holdProductionKeys(direction.keys, 24, label);
    await page.waitForTimeout(5);
  }
  throw new Error(`${label} did not reach ${stopDistance} units from the Prowler`);
}

async function finishFirstNightWithProductionStrikes() {
  let latest = await readState();
  for (const expectedHealth of [1, 0]) {
    latest = await prepareProductionStrikePose(`first-night-health-${expectedHealth}`);
    await pressProductionKey('KeyJ', `first-night-primary-to-${expectedHealth}`);
    latest = await waitForState(
      (state) => state.combat.enemyHealth === expectedHealth
        && (expectedHealth > 0
          ? !state.combat.enemyDefeated
          : state.combat.phase === 'Defeated'
            && state.combat.enemyDefeated
            && state.archive.cyclePhase === 'first-dawn'
            && state.archive.nightOutcome === 'defeated'),
      `First Night production strike to ${expectedHealth} health`,
      config.actionTimeoutMs,
      2,
    );
    report.combat.followupStrikes.push(compactCombat(latest));
  }
  return latest;
}

async function prepareProductionStrikePose(label) {
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    let state = await readState();
    if (state.action.state !== 'Grounded'
        || state.combat.phase === 'Active'
        || state.combat.phase === 'Defeated') {
      await page.waitForTimeout(8);
      continue;
    }
    const distance = distanceXZ(state.player, state.combat.enemyPosition);
    const facingDot = facingDotToPoint(state, state.combat.enemyPosition);
    if (distance <= 1.05 && facingDot >= 0.86) return state;
    const direction = chooseProductionDirection(
      state.combat.enemyPosition.x - state.player.worldX,
      state.combat.enemyPosition.z - state.player.worldZ,
    );
    await holdProductionKeys(direction.keys, 18, label);
    await page.waitForTimeout(5);
    state = await readState();
    if (state.player.health <= 0) {
      throw new Error(`${label} lost the one-attempt First Night authority`);
    }
  }
  throw new Error(`${label} could not establish a production strike pose`);
}

async function orientTowardPoint(target, label, pulseMs = 24) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const state = await readState();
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
  const final = await readState();
  const dx = target.x - final.player.worldX;
  const dz = target.z - final.player.worldZ;
  const length = Math.hypot(dx, dz);
  requireCondition(length > 0.01
      && final.action.facing.x * dx / length + final.action.facing.z * dz / length >= 0.86,
  `${label} could not establish production-input facing`);
  return final;
}

async function waitForState(predicate, label, timeoutMs = config.actionTimeoutMs, pollMs = 8) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const state = await readState();
    if (predicate(state)) return state;
    await page.waitForTimeout(pollMs);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function waitForGrappleReceipt(predicate, label, timeoutMs = config.actionTimeoutMs) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const ledger = (await readInstrumentation()).grapple;
    const receipt = ledger.receipts.find(predicate);
    if (receipt) return receipt;
    await page.waitForTimeout(12);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function waitForArchiveReceipt(predicate, label, timeoutMs = config.actionTimeoutMs) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const ledger = (await readInstrumentation()).archive;
    if (predicate(ledger)) return ledger;
    await page.waitForTimeout(12);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function observeArchiveReceipt(predicate, label, timeoutMs = config.actionTimeoutMs) {
  const deadline = performance.now() + timeoutMs;
  let ledger = null;
  while (performance.now() < deadline) {
    ledger = (await readInstrumentation()).archive;
    if (predicate(ledger)) {
      return {
        label,
        timedOut: false,
        status: ledger.status,
        receiptPresent: ledger.receipt !== null,
        contiguousStableFrames: ledger.receipt?.dawnSettlement.contiguousStableFrames ?? null,
      };
    }
    await page.waitForTimeout(12);
  }
  ledger = (await readInstrumentation()).archive;
  return {
    label,
    timedOut: true,
    status: ledger.status,
    receiptPresent: ledger.receipt !== null,
    contiguousStableFrames: ledger.receipt?.dawnSettlement.contiguousStableFrames ?? null,
    renderedFrames: ledger.renderedFrames,
    detail: ledger.detail,
  };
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
  report.input.keyboardEvents.push({
    atMs: round(performance.now() - harnessStartedAt),
    type: 'down',
    key,
    label,
  });
}

async function keyUp(key, label) {
  if (!heldKeys.has(key)) return;
  await page.keyboard.up(key);
  heldKeys.delete(key);
  report.input.keyboardEvents.push({
    atMs: round(performance.now() - harnessStartedAt),
    type: 'up',
    key,
    label,
  });
}

async function releaseAllKeys() {
  if (!page || page.isClosed()) return;
  for (const key of [...heldKeys].reverse()) {
    try {
      await page.keyboard.up(key);
    } catch {
      // Preserve the primary failure.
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

async function readState() {
  return page.evaluate(() => window.__ARDENT__.getState());
}

async function readInstrumentation() {
  return page.evaluate(() => window.__ARDENT__.getInstrumentation());
}

async function readPassiveStorageTruth() {
  return page.evaluate((storageKey) => {
    const raw = localStorage.getItem(storageKey);
    const snapshot = raw === null ? null : JSON.parse(raw);
    const stable = snapshot?.stableEntities ?? [];
    const cinder = stable.find((entry) => entry.id === 'encounter:cinder-court')?.state ?? null;
    const archive = stable.find((entry) => entry.id === 'archive-loop:archive-first-night')?.state ?? null;
    const firstNight = stable.find(
      (entry) => entry.id === 'encounter:archive-threshold:first-night',
    )?.state ?? null;
    return {
      storagePresent: raw !== null,
      fixtureSessionMarker: sessionStorage.getItem('ardent-isle.slice3a-smoke-fixture-applied'),
      cinderDefeated: cinder?.definitionDigest === 'cinder-court-v1:a015d63f' && cinder?.defeated === true,
      archiveDefinitionDigest: archive?.definitionDigest ?? null,
      archiveResourceState: archive?.resourceState ?? null,
      archiveCyclePhase: archive?.cyclePhase ?? null,
      archivePhaseUpdate: archive?.phaseUpdate ?? null,
      archiveNightOutcome: archive?.nightOutcome ?? null,
      archiveBeaconPlaced: archive?.beaconPlaced ?? null,
      archiveBeaconCell: archive === null
        ? null
        : { x: archive.beaconCellX, z: archive.beaconCellZ },
      firstNightDefeated: firstNight?.definitionDigest === 'first-night-v1:1df916ed'
        && firstNight?.defeated === true,
      stableEntityIds: stable.map((entry) => entry.id).sort(),
    };
  }, STATE_STORAGE_KEY);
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

function validateFinalTruth(state, instrumentation) {
  const receipt = instrumentation.archive.receipt;
  const boundaryStages = receipt?.boundaries.map((boundary) => boundary.stage) ?? [];
  const persisted = report.fixture.finalPersisted;
  requireCondition(state.archive.resourceState === 'spent'
      && state.archive.carriedCount === 0
      && state.archive.beaconPlaced
      && equalCell(state.archive.beaconCell, EXPECTED_BEACON_CELL)
      && state.archive.cyclePhase === 'first-dawn'
      && state.archive.phaseUpdate === 240
      && state.archive.nightOutcome === 'defeated'
      && state.archive.encounterLifecycle === 'complete',
  'Final Slice 3A archive truth was not terminal and conserved');
  requireCondition(state.combat.encounterId === FIRST_NIGHT_ID
      && state.combat.phase === 'Defeated'
      && state.combat.enemyDefeated,
  'Final First Night encounter truth was not terminal');
  requireCondition(instrumentation.archive.status === 'completed'
      && receipt?.classification === 'production-archive-loop'
      && receipt.finalStateDigest === state.archive.stateDigest
      && receipt.conservation?.valid === true
      && receipt.conservation.totalCount === 1
      && receipt.dawnSettlement.contiguousStableFrames === 30,
  'Archive receipt did not close with conservation and 30 stable Dawn frames');
  requireCondition(JSON.stringify(boundaryStages)
      === JSON.stringify(['reveal', 'collect', 'return', 'place', 'night', 'first-dawn']),
  `Archive receipt boundaries were not exact and ordered: ${JSON.stringify(boundaryStages)}`);
  requireCondition(persisted?.fixtureSessionMarker === '1'
      && persisted.cinderDefeated
      && persisted.archiveResourceState === 'spent'
      && persisted.archiveCyclePhase === 'first-dawn'
      && persisted.archivePhaseUpdate === 0
      && persisted.archiveNightOutcome === 'defeated'
      && persisted.archiveBeaconPlaced
      && equalCell(persisted.archiveBeaconCell, EXPECTED_BEACON_CELL)
      && persisted.firstNightDefeated,
  `Final persisted storage truth was incomplete: ${JSON.stringify(persisted)}`);
  requireCondition(report.route.crossingDelta >= 4,
    `Production route recorded only ${report.route.crossingDelta} chunk crossings`);
}

function validateGates(instrumentation) {
  const metrics = instrumentation.performance;
  const streaming = instrumentation.streaming;
  const timing = metrics.timings;
  const peak = report.peakEvidence.archiveBoundaryPeaks;
  const combatWindow = report.combat.firstNightReceiptEvidence;
  const combatPeak = combatWindow.resourcePeaks;
  gate('archive-receipt-completed', instrumentation.archive.status === 'completed', {
    status: instrumentation.archive.status,
    observation: report.archive.receiptObservation,
  }, 'completed with 30 contiguous stable First Dawn frames');
  gate('rolling-fps', metrics.fps >= 58, metrics.fps, '>= 58');
  gate('frame-p95-ms', metrics.frameMs.p95 <= 20, metrics.frameMs.p95, '<= 20');
  gate('renderer-calls', metrics.renderer.calls <= 47, metrics.renderer.calls, '<= 47');
  gate('triangles-absolute', metrics.renderer.triangles <= 15_000, metrics.renderer.triangles, '<= 15000');
  gate('scene-objects-absolute', metrics.scene.objects <= 96, metrics.scene.objects, '<= 96');
  gate('live-materials-absolute', metrics.scene.uniqueMaterials <= 5, metrics.scene.uniqueMaterials, '<= 5');
  gate('active-chunks', streaming.activeChunks === 25, streaming.activeChunks, '= 25');
  gate('desired-chunks', streaming.desiredChunks === 49, streaming.desiredChunks, '= 49');
  gate('resident-chunks', streaming.residentChunks === 49, streaming.residentChunks, '= 49');
  gate('queued-chunks', streaming.queuedChunks === 0, streaming.queuedChunks, '= 0');
  gate('archive-peak-fps', peak.minFps >= 58, peak.minFps, '>= 58');
  gate('archive-peak-frame-p95-ms', peak.maxFrameP95Ms <= 20, peak.maxFrameP95Ms, '<= 20');
  gate('archive-peak-renderer-calls', peak.maxRendererCalls <= 47, peak.maxRendererCalls, '<= 47');
  gate('archive-peak-triangles', peak.maxTriangles <= 15_000, peak.maxTriangles, '<= 15000');
  gate('archive-peak-scene-objects', peak.maxSceneObjects <= 96, peak.maxSceneObjects, '<= 96');
  gate('archive-peak-live-materials', peak.maxLiveMaterials <= 5, peak.maxLiveMaterials, '<= 5');
  gate('archive-peak-active-chunks', peak.maxActiveChunks === 25, peak.maxActiveChunks, '= 25');
  gate('archive-peak-desired-chunks', peak.maxDesiredChunks === 49, peak.maxDesiredChunks, '= 49');
  gate('archive-peak-resident-chunks', peak.maxResidentChunks === 49, peak.maxResidentChunks, '= 49');
  gate('first-night-action-frame-p95-ms', combatWindow.frameWindow.intervalMs.p95 <= 20,
    combatWindow.frameWindow.intervalMs.p95, '<= 20');
  gate('first-night-action-frames-over-25-ms', combatWindow.frameWindow.framesOver25Ms === 0,
    combatWindow.frameWindow.framesOver25Ms, '= 0');
  gate('first-night-peak-renderer-calls', combatPeak?.maxRendererCalls <= 47,
    combatPeak?.maxRendererCalls ?? null, '<= 47');
  gate('first-night-peak-triangles', combatPeak?.maxTriangles <= 15_000,
    combatPeak?.maxTriangles ?? null, '<= 15000');
  gate('first-night-peak-scene-objects', combatPeak?.maxSceneObjects <= 96,
    combatPeak?.maxSceneObjects ?? null, '<= 96');
  gate('first-night-peak-live-materials', combatPeak?.maxLiveMaterials <= 5,
    combatPeak?.maxLiveMaterials ?? null, '<= 5');
  gate('first-night-target-query-p95-ms', combatWindow.timingSummary.targetQuery.p95 <= 0.25,
    combatWindow.timingSummary.targetQuery.p95, '<= 0.25');
  gate('first-night-encounter-update-p95-ms', combatWindow.timingSummary.encounterUpdate.p95 <= 0.75,
    combatWindow.timingSummary.encounterUpdate.p95, '<= 0.75');
  gate('interaction-query-p95-ms', (timing.interactionQuery?.p95 ?? Infinity) <= 0.25,
    timing.interactionQuery?.p95 ?? null, '<= 0.25');
  gate('archive-loop-update-p95-ms', (timing.archiveLoopUpdate?.p95 ?? Infinity) <= 0.5,
    timing.archiveLoopUpdate?.p95 ?? null, '<= 0.5');
  gate('encounter-update-p95-ms', (timing.encounterUpdate?.p95 ?? Infinity) <= 0.75,
    timing.encounterUpdate?.p95 ?? null, '<= 0.75');
  const failed = report.gates.filter((item) => !item.passed);
  requireCondition(failed.length === 0,
    `Slice 3A live gates failed: ${failed.map((item) => `${item.name}=${item.observed}`).join(', ')}`);
}

function validatePulseReceiptEvidence(instrumentation) {
  const receipt = instrumentation.combat.receipts.find(
    (candidate) => candidate.encounter.id === FIRST_NIGHT_ID,
  );
  requireCondition(receipt !== undefined, 'First Night combat receipt was absent');
  const pulseIndexes = receipt.events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => event.kind === 'grounding-pulse');
  requireCondition(pulseIndexes.length === 1,
    `Expected exactly one grounding-pulse event, saw ${pulseIndexes.length}`);
  const [{ event: pulse, index }] = pulseIndexes;
  const next = receipt.events[index + 1] ?? null;
  requireCondition(pulse.attemptId === 1
      && pulse.encounterId === FIRST_NIGHT_ID
      && pulse.definitionDigest === FIRST_NIGHT_DIGEST
      && pulse.sourceId === 'archive-threshold:grounding-beacon'
      && pulse.sourceDigest === 'archive-threshold-v1:7e16907b'
      && samePoint(pulse.sourcePosition, { x: 0.5, y: 5, z: 3.5 })
      && pulse.radius === 2.75
      && pulse.targetId === 'archive-threshold:ash-prowler'
      && pulse.healthBefore === 3
      && pulse.healthAfter === 3,
  `Grounding pulse authority was invalid: ${JSON.stringify(pulse)}`);
  requireCondition(next?.kind === 'enemy-phase-changed'
      && next.fixedUpdate === pulse.fixedUpdate
      && ['Approach', 'Telegraph'].includes(next.from)
      && next.to === 'Staggered',
  `Grounding pulse did not immediately order Staggered: ${JSON.stringify(next)}`);
  requireCondition(receipt.events.filter((event) => event.kind === 'encounter-reset').length === 0,
    'First Night receipt contains an encounter reset');
  const openingEnemy = report.archive.pulse.combat.enemyPosition;
  const struckEnemy = report.combat.pulseStrike.enemyPosition;
  requireCondition(samePoint(pulse.targetPosition, openingEnemy)
      && samePoint(openingEnemy, struckEnemy),
  `Grounding pulse moved its target: ${JSON.stringify({ event: pulse.targetPosition, openingEnemy, struckEnemy })}`);
  return {
    receiptId: receipt.id,
    receiptStatus: receipt.status,
    outcome: receipt.outcome,
    oneShotCount: pulseIndexes.length,
    resetCount: 0,
    pulseEventIndex: index,
    nextEventIndex: index + 1,
    pulse,
    immediatePhaseEvent: next,
    zeroDamage: pulse.healthBefore === pulse.healthAfter,
    targetMovement: round(distanceXZ(pulse.targetPosition, struckEnemy)),
  };
}

function summarizeFirstNightReceipt(instrumentation) {
  const receipt = instrumentation.combat.receipts.find(
    (candidate) => candidate.encounter.id === FIRST_NIGHT_ID,
  );
  requireCondition(receipt !== undefined, 'First Night combat receipt was absent');
  const resources = receipt.resourceSamples;
  return {
    receiptId: receipt.id,
    status: receipt.status,
    outcome: receipt.outcome,
    fixedUpdates: receipt.fixedUpdates,
    frameWindow: receipt.frameWindow,
    settledFrames: receipt.settledFrames,
    requiredSettledFrames: receipt.requiredSettledFrames,
    inputs: {
      total: receipt.inputSamples.length,
      primaryPressed: receipt.inputSamples.filter((sample) => sample.edges.primary.pressed).length,
      sources: [...new Set(receipt.inputSamples.map((sample) => sample.inputSource))],
    },
    attacks: receipt.attacks,
    hits: receipt.hits,
    timingSummary: Object.fromEntries(Object.entries(receipt.timings).map(([name, timing]) => [name, {
      sampleCount: timing.sampleCount,
      p95: timing.p95,
      max: timing.max,
      overThresholdCount: timing.overThresholdCount,
    }])),
    resourcePeaks: summarizeCombatResourcePeaks(resources),
    continuityFailures: receipt.continuityFailures,
    errors: receipt.errors,
  };
}

function summarizeOrderedArchiveReceipt(receipt) {
  if (receipt === null) return null;
  const expectedStages = ['reveal', 'collect', 'return', 'place', 'night', 'first-dawn'];
  const boundaryStages = receipt.boundaries.map((boundary) => boundary.stage);
  const allEvidence = [
    ...receipt.boundaries,
    ...receipt.inputs.records,
    ...receipt.actions.records,
    ...receipt.transitions.records,
  ];
  requireCondition(receipt.facts.length === 3
      && receipt.facts.every((fact) => fact.valid && fact.validationIssues.length === 0),
  `Archive receipt facts were invalid: ${JSON.stringify(receipt.facts)}`);
  requireCondition(JSON.stringify(boundaryStages) === JSON.stringify(expectedStages),
    `Archive boundary ordering failed: ${JSON.stringify(boundaryStages)}`);
  requireCondition(isMonotonic(receipt.boundaries)
      && isMonotonic(receipt.inputs.records)
      && isMonotonic(receipt.actions.records)
      && isMonotonic(receipt.transitions.records),
  'Archive receipt evidence clocks were not monotonic');
  requireCondition(receipt.boundaries.every((boundary) => boundary.stateDigest.length > 0),
    'Archive receipt boundary digest was empty');
  requireCondition(receipt.inputs.records.filter((input) => input.result === 'accepted').length === 2,
    `Expected two accepted production interactions: ${JSON.stringify(receipt.inputs.records)}`);
  requireCondition(receipt.actions.records.some((action) => action.kind === 'collect'
      && action.targetId === 'cinder-court:ward-ember'
      && action.result === 'carried')
      && receipt.actions.records.some((action) => action.kind === 'place'
        && action.sourceId === 'cinder-court:ward-ember'
        && action.targetId === 'archive-threshold:grounding-beacon'
        && action.result === '0:3'),
  `Archive receipt actions were incomplete: ${JSON.stringify(receipt.actions.records)}`);
  const transitionKinds = new Set(receipt.transitions.records.map((transition) => transition.kind));
  for (const kind of ['resource', 'placement', 'cycle', 'pulse', 'night-outcome']) {
    requireCondition(transitionKinds.has(kind), `Archive receipt missed ${kind} transition evidence`);
  }
  requireCondition(receipt.conservation?.valid
      && receipt.conservation.totalCount === 1
      && receipt.conservation.spentCount === 1,
  `Archive receipt conservation failed: ${JSON.stringify(receipt.conservation)}`);
  requireCondition(receipt.issues.totalCount === 0,
    `Archive receipt retained issues: ${JSON.stringify(receipt.issues.records)}`);
  requireCondition(isMonotonic(allEvidence.sort(compareEvidenceClock)),
    'Combined Archive evidence clock ordering failed');
  return {
    classification: receipt.classification,
    pageSessionId: receipt.pageSessionId,
    status: receipt.status,
    startStateDigest: receipt.startStateDigest,
    finalStateDigest: receipt.finalStateDigest,
    prehistory: receipt.prehistory,
    facts: receipt.facts,
    conservation: receipt.conservation,
    combatCrossReferences: receipt.combatCrossReferences,
    boundaries: receipt.boundaries,
    inputs: receipt.inputs,
    actions: receipt.actions,
    transitions: receipt.transitions,
    timingSummary: receipt.timingSummary,
    resources: receipt.resources,
    issues: receipt.issues,
    longTasks: receipt.longTasks,
    dawnSettlement: receipt.dawnSettlement,
  };
}

function summarizePeakEvidence(instrumentation) {
  const archiveRecords = instrumentation.archive.receipt?.resources.records ?? [];
  return {
    archiveBoundaryPeaks: summarizeArchiveResourcePeaks(archiveRecords),
    archiveSamplingLimitation: 'Boundary/event/60-update samples use rolling or cumulative counters; they are not a reset exact action window.',
    receiptObserverCoverage: 'Archive receipt longTasks/issues buffers are reported but are not proof of global browser-error or PerformanceObserver long-task capture.',
    archiveTimingSummary: instrumentation.archive.receipt?.timingSummary ?? null,
    archiveLongTasks: instrumentation.archive.receipt?.longTasks ?? null,
    archiveIssues: instrumentation.archive.receipt?.issues ?? null,
    globalPerformanceLongTasks: instrumentation.performance.longTasks,
    streamingTransitions: instrumentation.transitions,
  };
}

function summarizeArchiveResourcePeaks(records) {
  requireCondition(records.length > 0, 'Archive receipt retained no resource samples');
  return {
    sampleCount: records.length,
    minFps: Math.min(...records.map((sample) => sample.fps)),
    maxFrameP95Ms: Math.max(...records.map((sample) => sample.frameP95Ms)),
    maxFramesOver25Ms: Math.max(...records.map((sample) => sample.framesOver25Ms)),
    maxRendererCalls: Math.max(...records.map((sample) => sample.rendererCalls)),
    maxTriangles: Math.max(...records.map((sample) => sample.triangles)),
    maxGeometries: Math.max(...records.map((sample) => sample.geometries)),
    maxTextures: Math.max(...records.map((sample) => sample.textures)),
    maxSceneObjects: Math.max(...records.map((sample) => sample.sceneObjects)),
    maxVisibleInstances: Math.max(...records.map((sample) => sample.visibleInstances)),
    maxLiveMaterials: Math.max(...records.map((sample) => sample.liveMaterials)),
    maxActiveChunks: Math.max(...records.map((sample) => sample.activeChunks)),
    maxDesiredChunks: Math.max(...records.map((sample) => sample.desiredChunks)),
    maxResidentChunks: Math.max(...records.map((sample) => sample.residentChunks)),
    maxCollisionQueries: Math.max(...records.map((sample) => sample.collisionQueries)),
    maxCollisionCorrections: Math.max(...records.map((sample) => sample.collisionCorrections)),
  };
}

function summarizeCombatResourcePeaks(records) {
  if (records.length === 0) return null;
  return {
    sampleCount: records.length,
    minFps: Math.min(...records.map((sample) => sample.frame.fps)),
    maxFrameP95Ms: Math.max(...records.map((sample) => sample.frame.p95Ms)),
    maxFramesOver25Ms: Math.max(...records.map((sample) => sample.frame.framesOver25Ms)),
    maxRendererCalls: Math.max(...records.map((sample) => sample.renderer.calls)),
    maxTriangles: Math.max(...records.map((sample) => sample.renderer.triangles)),
    maxGeometries: Math.max(...records.map((sample) => sample.renderer.geometries)),
    maxTextures: Math.max(...records.map((sample) => sample.renderer.textures)),
    maxSceneObjects: Math.max(...records.map((sample) => sample.scene.objects)),
    maxVisibleInstances: Math.max(...records.map((sample) => sample.scene.visibleInstances)),
    maxLiveMaterials: Math.max(...records.map((sample) => sample.scene.liveMaterials)),
    maxActiveChunks: Math.max(...records.map((sample) => sample.chunks.active)),
    maxDesiredChunks: Math.max(...records.map((sample) => sample.chunks.desired)),
    maxResidentChunks: Math.max(...records.map((sample) => sample.chunks.resident)),
    maxCollisionQueries: Math.max(...records.map((sample) => sample.collision.queries)),
    maxCollisionCorrections: Math.max(...records.map((sample) => sample.collision.corrections)),
  };
}

function gate(name, passed, observed, expected) {
  report.gates.push({ name, passed, observed, expected });
}

function compactState(state) {
  return {
    mode: state.mode,
    fixedUpdate: state.presentation.fixedUpdate,
    player: {
      x: state.player.worldX,
      y: state.player.worldY,
      z: state.player.worldZ,
      health: state.player.health,
    },
    action: state.action.state,
    combat: compactCombat(state),
    archive: {
      resourceState: state.archive.resourceState,
      carriedCount: state.archive.carriedCount,
      interactionTarget: state.archive.interactionTarget,
      beaconCell: state.archive.beaconCell,
      beaconPlaced: state.archive.beaconPlaced,
      cyclePhase: state.archive.cyclePhase,
      phaseUpdate: state.archive.phaseUpdate,
      pulse: state.archive.pulse,
      encounterLifecycle: state.archive.encounterLifecycle,
      nightOutcome: state.archive.nightOutcome,
      stateDigest: state.archive.stateDigest,
      persistence: state.archive.persistence,
    },
    crossedBoundaries: state.world.crossedBoundaries,
  };
}

function compactCombat(state) {
  return {
    encounterId: state.combat.encounterId,
    definitionDigest: state.combat.definitionDigest,
    phase: state.combat.phase,
    phaseUpdate: state.combat.phaseUpdate,
    enemyHealth: state.combat.enemyHealth,
    enemyDefeated: state.combat.enemyDefeated,
    enemyPosition: state.combat.enemyPosition,
    playerHealth: state.player.health,
    action: state.action.state,
  };
}

function installRuntimeListeners() {
  const localOrigin = new URL(config.url).origin;
  page.on('console', (message) => {
    if (message.type() === 'error') report.errors.console.push(message.text());
  });
  page.on('pageerror', (error) => report.errors.page.push(String(error)));
  page.on('crash', () => report.errors.crash.push('page crashed'));
  page.on('request', (request) => {
    const requestUrl = new URL(request.url());
    if (!['data:', 'blob:'].includes(requestUrl.protocol) && requestUrl.origin !== localOrigin) {
      report.errors.externalOrigin.push(request.url());
    }
  });
  page.on('requestfailed', (request) => report.errors.request.push({
    url: request.url(),
    error: request.failure()?.errorText ?? 'unknown',
  }));
  page.on('response', (response) => {
    if (response.status() >= 400) report.errors.http.push({ url: response.url(), status: response.status() });
  });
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
  requireCondition(report.browser.gpu.available
      && /metal/i.test(String(report.browser.gpu.renderer)),
  `Expected Apple Metal WebGL renderer: ${JSON.stringify(report.browser.gpu)}`);
}

async function capture(target) {
  const session = await context.newCDPSession(page);
  try {
    const result = await session.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: false,
    });
    await writeFile(target, Buffer.from(result.data, 'base64'));
  } finally {
    await session.detach();
  }
}

async function findSystemChrome() {
  const candidates = [
    process.env.ARDENT_CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await access(candidate, fsConstants.X_OK);
      return candidate;
    } catch {
      // Try the next installed browser.
    }
  }
  throw new Error('Installed system Chrome was not found. Set ARDENT_CHROME_PATH.');
}

function requireLocalUrl() {
  const value = process.env.ARDENT_URL;
  if (!value) throw new Error('ARDENT_URL is required for Slice 3A live smoke');
  const parsed = new URL(value);
  if (!['127.0.0.1', 'localhost'].includes(parsed.hostname)) {
    throw new Error(`ARDENT_URL must point to local Vite, received ${parsed.origin}`);
  }
  return parsed.href;
}

function readPositiveInteger(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a positive integer`);
  return value;
}

function distanceXZ(left, right) {
  const leftX = left.worldX ?? left.x;
  const leftZ = left.worldZ ?? left.z;
  const rightX = right.worldX ?? right.x;
  const rightZ = right.worldZ ?? right.z;
  return Math.hypot(leftX - rightX, leftZ - rightZ);
}

function equalCell(left, right) {
  return left !== null && left.x === right.x && left.z === right.z;
}

function facingDotToPoint(state, target) {
  const dx = target.x - state.player.worldX;
  const dz = target.z - state.player.worldZ;
  const length = Math.hypot(dx, dz);
  return length <= 1e-9
    ? 1
    : state.action.facing.x * dx / length + state.action.facing.z * dz / length;
}

function samePoint(left, right, tolerance = 1e-6) {
  return left !== null
    && right !== null
    && Math.abs(left.x - right.x) <= tolerance
    && Math.abs((left.y ?? 0) - (right.y ?? 0)) <= tolerance
    && Math.abs(left.z - right.z) <= tolerance;
}

function compareEvidenceClock(left, right) {
  return left.fixedUpdate - right.fixedUpdate || left.timestampMs - right.timestampMs;
}

function isMonotonic(records) {
  return records.every((record, index) => index === 0
    || compareEvidenceClock(records[index - 1], record) <= 0);
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function addFailure(code, message) {
  report.failures.push({ code, message });
}
