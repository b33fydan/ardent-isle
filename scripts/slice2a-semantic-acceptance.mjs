import { execFile } from 'node:child_process';
import { constants as fsConstants } from 'node:fs';
import { access, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';

import { chromium } from 'playwright';

const execFileAsync = promisify(execFile);

const VIEWPORT = Object.freeze({ width: 1600, height: 900 });
const DEFAULT_URL = 'http://127.0.0.1:5175/?debug=1';
const EXPECTED_VISIBLE_CHUNKS = 25;
const EXPECTED_RESIDENT_CHUNKS = 49;
const RECEIPT_PREHISTORY_MS = 250;
const RECEIPT_SETTLED_FRAMES = 30;
const EXPECTED_RECEIPT_COUNT = 5;
const EXPECTED_SPACE_PRESS_COUNT = 8;
const NEAR_PAD = Object.freeze({ x: -20, y: 6, z: -15 });
const FAR_PAD = Object.freeze({ x: -26, y: 7, z: -19 });
const FAR_ANCHOR = 'retrieval-span:far';
const RETURN_ANCHOR = 'retrieval-span:return';
const OCCLUSION_WITNESS = Object.freeze({
  id: 'retrieval-span:occlusion-witness',
  stance: Object.freeze({ x: -25.5, y: 8, z: -20.5 }),
  aimWorld: Object.freeze({ x: -1.5, z: 0.5 }),
  targetAnchorId: FAR_ANCHOR,
  blockerCell: Object.freeze({ x: -27, y: 10, z: -21 }),
});
const OCCLUSION_ROUTE_WAYPOINTS = Object.freeze([
  // This five-update W offset is the authored opening around the far-pad lip.
  Object.freeze({ x: -26.175, z: -19.175, tolerance: 0.16 }),
  Object.freeze({ x: OCCLUSION_WITNESS.stance.x, z: OCCLUSION_WITNESS.stance.z, tolerance: 0.18 }),
]);
const OCCLUSION_RETURN_WAYPOINTS = Object.freeze([
  Object.freeze({ x: -26.175, z: -19.175, tolerance: 0.2 }),
  Object.freeze({ x: FAR_PAD.x, z: FAR_PAD.z, tolerance: 0.28 }),
]);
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

const config = Object.freeze({
  url: process.env.ARDENT_URL ?? DEFAULT_URL,
  readyTimeoutMs: readPositiveInteger('ARDENT_READY_TIMEOUT_MS', 60_000),
  routeTimeoutMs: readPositiveInteger('ARDENT_ROUTE_TIMEOUT_MS', 90_000),
  actionTimeoutMs: readPositiveInteger('ARDENT_ACTION_TIMEOUT_MS', 8_000),
  finalTimeoutMs: readPositiveInteger('ARDENT_FINAL_TIMEOUT_MS', 60_000),
  routePulseMs: readPositiveInteger('ARDENT_ROUTE_PULSE_MS', 100),
  routeSettleMs: readPositiveInteger('ARDENT_ROUTE_SETTLE_MS', 120),
  outputDirectory: path.resolve(process.cwd(), 'output', 'playwright', 'slice2a-semantic-acceptance'),
});

const artifacts = Object.freeze({
  report: path.join(config.outputDirectory, 'report.json'),
  trace: path.join(config.outputDirectory, 'trace.zip'),
  toggleIntro: path.join(config.outputDirectory, '00-toggle-intro.png'),
  noCandidate: path.join(config.outputDirectory, '01-no-candidate.png'),
  releasedBeforeLatch: path.join(config.outputDirectory, '02-released-before-latch.png'),
  blurProbe: path.join(config.outputDirectory, '03-blur-focus-probe.png'),
  outboundLanded: path.join(config.outputDirectory, '04-outbound-landed.png'),
  authoredOcclusion: path.join(config.outputDirectory, '05-authored-occlusion.png'),
  returnLanded: path.join(config.outputDirectory, '06-return-landed.png'),
  final: path.join(config.outputDirectory, '07-final.png'),
});

await mkdir(config.outputDirectory, { recursive: true });

const report = {
  schemaVersion: 1,
  status: 'running',
  sliceClosureStatus: 'blocked',
  startedAt: new Date().toISOString(),
  completedAt: null,
  config: {
    url: config.url,
    outputDirectory: relativeToRepository(config.outputDirectory),
    viewport: { ...VIEWPORT },
    deviceScaleFactor: 1,
    browserMode: 'headed-system-chrome',
    grappleMode: 'toggle',
    routeWaypoints: ROUTE_WAYPOINTS.map((point) => ({ ...point })),
    occlusionWitness: OCCLUSION_WITNESS,
    occlusionRouteWaypoints: OCCLUSION_ROUTE_WAYPOINTS.map((point) => ({ ...point })),
    expectedReceiptCount: EXPECTED_RECEIPT_COUNT,
    expectedSpacePressCount: EXPECTED_SPACE_PRESS_COUNT,
  },
  browser: {
    executablePath: null,
    version: null,
    gpu: null,
    viewport: null,
    freshContext: true,
  },
  productionInput: {
    status: 'playwright-keyboard-and-application-focus',
    uiEntryClicks: 0,
    accessibilityUiChanges: 0,
    keyboardEvents: [],
    spacePressCount: 0,
    focusTransfers: [],
    focusInstrument: process.platform === 'darwin'
      ? {
          status: 'available',
          method: 'macos-application-focus',
          reason: null,
        }
      : {
          status: 'blocked',
          method: null,
          reason: `macos-application-focus-unavailable-on-${process.platform}`,
        },
    prohibitedCalls: {
      teleport: 0,
      advanceTime: 0,
      startPlaying: 0,
      runTraversal: 0,
      resetMetrics: 0,
      directStateMutation: 0,
    },
  },
  hardware: {
    controller: {
      status: 'blocked',
      reason: 'physical-controller-absent',
      syntheticEvidenceAccepted: false,
    },
  },
  coverage: {
    authoredObstruction: {
      status: 'pending',
      reason: null,
      witness: OCCLUSION_WITNESS,
      receiptId: null,
      observedStart: null,
      observedAim: null,
      consideredAnchor: null,
      navigation: [],
    },
  },
  navigation: {
    responseStatus: null,
    finalUrl: null,
    title: null,
    readyAfterMs: null,
  },
  route: {
    start: null,
    end: null,
    startCrossings: null,
    endCrossings: null,
    crossingDelta: 0,
    pulseCount: 0,
    waypoints: [],
    chunkChanges: [],
    uniqueChunks: [],
    observedPathDistance: 0,
  },
  scenarios: [],
  receipts: {
    baselineIds: [],
    expectedIds: [],
    newIds: [],
    unexpectedIds: [],
    records: [],
  },
  finalState: null,
  instrumentation: null,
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
    Object.entries(artifacts).map(([key, value]) => [key, relativeToRepository(value)]),
  ),
};

let browser;
let context;
let page;
let tracingStarted = false;
let currentScenario = null;
let lastObservation = null;
const heldKeys = new Set();
const expectedReceiptIds = [];
const uniqueChunks = new Set();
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
  context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
  tracingStarted = true;

  page = await context.newPage();
  installRuntimeListeners(page);
  await page.bringToFront();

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
  report.navigation.readyAfterMs = round(performance.now() - navigationStartedAt);
  await assertTextStateParity('ready-intro');

  await page.locator('.accessibility-panel > summary').click();
  const toggle = page.locator('#toggle-grapple');
  await toggle.check();
  report.productionInput.accessibilityUiChanges += 1;
  const prompt = await page.locator('.controls-copy').textContent();
  requireCondition(
    prompt?.includes('Press Space to attach · press again to release'),
    `Toggle prompt did not expose press-to-attach semantics: ${String(prompt)}`,
  );
  await capture(artifacts.toggleIntro);

  await page.locator('#enter-btn').click();
  report.productionInput.uiEntryClicks += 1;
  await waitForState(
    (sample) => sample.mode === 'exploring' && sample.action.state === 'Grounded',
    'production UI entry',
    config.readyTimeoutMs,
    50,
  );
  await page.waitForTimeout(350);
  await assertTextStateParity('entered');
  report.browser.gpu = await readGpuInfo();
  report.browser.viewport = await readViewport();
  const initial = await readObservation();
  report.route.start = compactPlayer(initial.player);
  report.route.startCrossings = initial.world.crossedBoundaries;
  const initialLedger = await readGrappleLedger();
  report.receipts.baselineIds = initialLedger.receipts.map((receipt) => receipt.id);

  await runScenario('no-candidate', async (scenario) => {
    const before = await readObservation();
    const beforeIds = receiptIdSet(await readGrappleLedger());
    const pressesBefore = report.productionInput.spacePressCount;
    await pressSpace('no-candidate-attach');
    const seeking = await waitForState(
      (sample) => sample.action.state === 'Seeking',
      'no-candidate Seeking',
      config.actionTimeoutMs,
      10,
    );
    requireCondition(seeking.action.selectedAnchorId === null && seeking.action.eligible === false,
      'No-candidate attempt exposed an eligible target');
    await page.waitForTimeout(180);
    await capture(artifacts.noCandidate);
    await pressSpace('no-candidate-release');
    const grounded = await waitForState(
      (sample) => sample.action.state === 'Grounded' && sample.action.latestFailure === 'no-candidate',
      'no-candidate Grounded',
      config.actionTimeoutMs,
      20,
    );
    const receipt = await waitForCompletedReceipt(beforeIds, 'no-candidate');
    validateFailureReceipt(receipt, {
      reason: 'no-candidate',
      requiredPhases: ['seeking', 'release'],
      forbiddenPhases: ['fire', 'latch', 'pull', 'landing', 'fall', 'recovery'],
      allowedInputSources: ['keyboard'],
      requirePhysicalRelease: true,
    });
    requireCondition(receipt.selection === null, 'No-candidate receipt unexpectedly locked a selection');
    requireCondition(
      receipt.consideredAnchors.length > 0
        && receipt.consideredAnchors.every((anchor) => anchor.rejectionReasons.length > 0)
        && receipt.consideredAnchors.some((anchor) => anchor.rejectionReasons.includes('out-of-range')),
      'No-candidate receipt did not retain explicit out-of-range candidate truth',
    );
    requireCondition(distanceXZ(before.player, grounded.player) <= 0.12,
      'No-candidate attempt moved the player');
    requireCondition(report.productionInput.spacePressCount - pressesBefore === 2,
      'No-candidate attempt did not use exactly two physical Space presses');
    finishScenario(scenario, receipt, before, grounded);
  });

  await followProductionRoute();
  await assertTextStateParity('near-pad-route');

  await runScenario('released-before-latch', async (scenario) => {
    const aimed = await aimAt('KeyW', FAR_ANCHOR, 'released-before-latch');
    const beforeIds = receiptIdSet(await readGrappleLedger());
    const pressesBefore = report.productionInput.spacePressCount;
    await pressSpace('released-before-latch-attach');
    await waitForState(
      (sample) => sample.action.state === 'Seeking' || sample.action.state === 'Firing',
      'released-before-latch pre-latch state',
      config.actionTimeoutMs,
      5,
    );
    await pressSpace('released-before-latch-release');
    const grounded = await waitForState(
      (sample) => sample.action.state === 'Grounded'
        && sample.action.latestFailure === 'released-before-latch',
      'released-before-latch Grounded',
      config.actionTimeoutMs,
      10,
    );
    const receipt = await waitForCompletedReceipt(beforeIds, 'released-before-latch');
    validateFailureReceipt(receipt, {
      reason: 'released-before-latch',
      requiredPhases: ['seeking', 'release'],
      forbiddenPhases: ['latch', 'pull', 'landing', 'fall', 'recovery'],
      allowedInputSources: ['keyboard'],
      requirePhysicalRelease: true,
    });
    requireCondition(receipt.phases.fire === null || receipt.phases.fire.fixedUpdate >= receipt.phases.seeking.fixedUpdate,
      'Optional fire phase regressed before seeking');
    requireCondition(distanceXZ(aimed.player, grounded.player) <= 0.12,
      'Release-before-latch moved the player');
    requireCondition(report.productionInput.spacePressCount - pressesBefore === 2,
      'Release-before-latch did not use exactly two physical Space presses');
    await capture(artifacts.releasedBeforeLatch);
    finishScenario(scenario, receipt, aimed, grounded);
  });

  await runBlockedBlurProbe();

  await runScenario('toggle-outbound-one-press', async (scenario) => {
    const aimed = await aimAt('KeyW', FAR_ANCHOR, 'toggle outbound');
    const beforeIds = receiptIdSet(await readGrappleLedger());
    const pressesBefore = report.productionInput.spacePressCount;
    await pressSpace('toggle-outbound-attach');
    const landed = await observeSuccessfulToggle(FAR_ANCHOR, FAR_PAD, 'toggle outbound');
    const settledInput = await waitForState(
      (sample) => sample.action.state === 'Grounded'
        && !sample.action.input.held
        && !sample.action.input.pressed
        && !sample.action.input.released,
      'toggle outbound acknowledged input',
      config.actionTimeoutMs,
      15,
    );
    const receipt = await waitForCompletedReceipt(beforeIds, 'toggle outbound');
    validateSuccessReceipt(receipt, FAR_ANCHOR, FAR_PAD);
    requireCondition(distanceXZ(aimed.player, receipt.player.start) <= 0.12,
      'Outbound receipt start drifted from the aimed pad position');
    requireCondition(report.productionInput.spacePressCount - pressesBefore === 1,
      'Toggle outbound did not use exactly one physical Space press');
    requireCondition(distanceXZ(settledInput.player, FAR_PAD) <= 0.45,
      'Toggle outbound did not settle on the far pad');
    await capture(artifacts.outboundLanded);
    finishScenario(scenario, receipt, aimed, landed);
  });

  await runScenario('authored-occlusion-witness', async (scenario) => {
    const pressesBefore = report.productionInput.spacePressCount;
    await navigateProductionPoints(
      OCCLUSION_ROUTE_WAYPOINTS,
      'occlusion-witness',
      report.coverage.authoredObstruction.navigation,
    );
    // One normal diagonal movement tap establishes the authored westward aim.
    // Its bounded travel remains inside the witness stance tolerance.
    await holdKeys(['KeyW', 'KeyA'], 30, 'occlusion-witness-aim');
    await page.waitForTimeout(90);
    const before = await readObservation();
    requireCondition(
      distanceXZ(before.player, OCCLUSION_WITNESS.stance) <= 0.28
        && Math.abs(before.player.worldY - OCCLUSION_WITNESS.stance.y) <= 0.2,
      `Production keys missed authored occlusion stance: ${JSON.stringify(compactPlayer(before.player))}`,
    );
    const expectedAimLength = Math.hypot(
      OCCLUSION_WITNESS.aimWorld.x,
      OCCLUSION_WITNESS.aimWorld.z,
    );
    const observedAimLength = Math.hypot(before.action.aim.x, before.action.aim.z);
    const aimDot = observedAimLength > 0
      ? (
          before.action.aim.x * OCCLUSION_WITNESS.aimWorld.x
          + before.action.aim.z * OCCLUSION_WITNESS.aimWorld.z
        ) / (observedAimLength * expectedAimLength)
      : -1;
    requireCondition(aimDot >= 0.94,
      `Production keyboard aim missed witness cone with dot ${aimDot.toFixed(4)}`);
    requireCondition(before.action.selectedAnchorId === null && before.action.eligible === false,
      'Occlusion witness exposed an eligible target before the attempt');

    const beforeIds = receiptIdSet(await readGrappleLedger());
    await pressSpace('authored-occlusion-attach');
    const seeking = await waitForState(
      (sample) => sample.action.state === 'Seeking'
        && sample.action.selectedAnchorId === null
        && sample.action.eligible === false,
      'authored occlusion Seeking',
      config.actionTimeoutMs,
      10,
    );
    await capture(artifacts.authoredOcclusion);
    await pressSpace('authored-occlusion-release');
    const grounded = await waitForState(
      (sample) => sample.action.state === 'Grounded'
        && sample.action.latestFailure === 'occluded',
      'authored occlusion Grounded',
      config.actionTimeoutMs,
      20,
    );
    const receipt = await waitForCompletedReceipt(beforeIds, 'authored occlusion');
    validateFailureReceipt(receipt, {
      reason: 'occluded',
      requiredPhases: ['seeking', 'release'],
      forbiddenPhases: ['fire', 'latch', 'pull', 'landing', 'fall', 'recovery'],
      allowedInputSources: ['keyboard'],
      requirePhysicalRelease: true,
    });
    const consideredFar = receipt.consideredAnchors.find(
      (anchor) => anchor.id === OCCLUSION_WITNESS.targetAnchorId,
    );
    requireCondition(receipt.selection === null,
      'Occluded attempt unexpectedly locked a target');
    requireCondition(
      consideredFar !== undefined
        && consideredFar.rejectionReasons.length === 1
        && consideredFar.rejectionReasons[0] === 'occluded',
      `Authored far anchor did not retain sole occluded truth: ${JSON.stringify(consideredFar)}`,
    );
    requireCondition(distanceXZ(before.player, grounded.player) <= 0.12,
      'Occluded attempt moved the player');
    requireCondition(report.productionInput.spacePressCount - pressesBefore === 2,
      'Occluded attempt did not use exactly two physical Space presses');

    report.coverage.authoredObstruction.status = 'passed';
    report.coverage.authoredObstruction.reason = null;
    report.coverage.authoredObstruction.receiptId = receipt.id;
    report.coverage.authoredObstruction.observedStart = compactPlayer(before.player);
    report.coverage.authoredObstruction.observedAim = {
      ...before.action.aim,
      dotWithAuthoredAim: round(aimDot),
    };
    report.coverage.authoredObstruction.consideredAnchor = {
      id: consideredFar.id,
      rejectionReasons: [...consideredFar.rejectionReasons],
    };
    finishScenario(scenario, receipt, before, grounded);

    await navigateProductionPoints(
      OCCLUSION_RETURN_WAYPOINTS,
      'occlusion-return-to-far-pad',
      report.coverage.authoredObstruction.navigation,
    );
    const returned = await readObservation();
    requireCondition(
      distanceXZ(returned.player, FAR_PAD) <= 0.45
        && Math.abs(returned.player.worldY - FAR_PAD.y) <= 0.2,
      `Production keys did not restore far pad: ${JSON.stringify(compactPlayer(returned.player))}`,
    );
  });

  await runScenario('toggle-return-one-press', async (scenario) => {
    const aimed = await aimAt('KeyS', RETURN_ANCHOR, 'toggle return');
    const beforeIds = receiptIdSet(await readGrappleLedger());
    const pressesBefore = report.productionInput.spacePressCount;
    await pressSpace('toggle-return-attach');
    const landed = await observeSuccessfulToggle(RETURN_ANCHOR, NEAR_PAD, 'toggle return');
    const settledInput = await waitForState(
      (sample) => sample.action.state === 'Grounded'
        && !sample.action.input.held
        && !sample.action.input.pressed
        && !sample.action.input.released,
      'toggle return acknowledged input',
      config.actionTimeoutMs,
      15,
    );
    const receipt = await waitForCompletedReceipt(beforeIds, 'toggle return');
    validateSuccessReceipt(receipt, RETURN_ANCHOR, NEAR_PAD);
    requireCondition(distanceXZ(aimed.player, receipt.player.start) <= 0.12,
      'Return receipt start drifted from the aimed pad position');
    requireCondition(report.productionInput.spacePressCount - pressesBefore === 1,
      'Toggle return did not use exactly one physical Space press');
    requireCondition(distanceXZ(settledInput.player, NEAR_PAD) <= 0.45,
      'Toggle return did not settle on the near pad');
    await capture(artifacts.returnLanded);
    finishScenario(scenario, receipt, aimed, landed);
  });

  await waitForFinalQuiescence();
  await assertTextStateParity('final');
  report.finalState = await readObservation();
  report.instrumentation = await readInstrumentation();
  await capture(artifacts.final);
} catch (error) {
  addFailure('harness-fatal', error instanceof Error ? error.message : String(error), {
    stack: error instanceof Error ? error.stack : null,
  });
} finally {
  await releaseAllKeys();
  if (page && !page.isClosed()) {
    try {
      if (!report.finalState) report.finalState = await readObservation();
      if (!report.instrumentation) report.instrumentation = await readInstrumentation();
      await capture(artifacts.final);
    } catch {
      // Browser failure evidence already explains an unavailable final sample.
    }
  }
  report.route.uniqueChunks = [...uniqueChunks].sort(compareChunkKeys);
  report.route.observedPathDistance = round(report.route.observedPathDistance);
  compileReceiptEvidence();
  validateFinalReport();
  report.status = report.failures.length === 0 ? 'passed' : 'failed';
  report.sliceClosureStatus = 'blocked';
  report.completedAt = new Date().toISOString();

  if (tracingStarted && context) {
    try {
      await context.tracing.stop({ path: artifacts.trace });
    } catch (error) {
      addFailure('trace-write', error instanceof Error ? error.message : String(error));
      report.status = 'failed';
    }
  }
  if (browser) await browser.close();
  await writeFile(artifacts.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  process.stdout.write(`${JSON.stringify({
    status: report.status,
    sliceClosureStatus: report.sliceClosureStatus,
    report: report.artifacts.report,
    trace: report.artifacts.trace,
    semanticScenarios: report.scenarios.map(({ id, status, reason, receiptId }) => ({
      id,
      status,
      reason: reason ?? null,
      receiptId,
    })),
    spacePressCount: report.productionInput.spacePressCount,
    controllerHardware: report.hardware.controller,
    authoredObstruction: report.coverage.authoredObstruction,
    failures: report.failures.map(({ code, message }) => ({ code, message })),
  }, null, 2)}\n`);
  if (report.status !== 'passed') process.exitCode = 1;
}

async function runScenario(id, operation) {
  const scenario = {
    id,
    status: 'running',
    startedAtMs: elapsedSinceStart(),
    completedAtMs: null,
    spacePresses: 0,
    expected: null,
    observed: null,
    stateTrace: [],
    receiptId: null,
    screenshot: report.artifacts[scenarioArtifactKey(id)] ?? null,
  };
  const pressesBefore = report.productionInput.spacePressCount;
  report.scenarios.push(scenario);
  currentScenario = scenario;
  try {
    await operation(scenario);
    scenario.status = 'passed';
  } catch (error) {
    scenario.status = 'failed';
    const message = error instanceof Error ? error.message : String(error);
    addFailure(`scenario-${id}`, message, { stateTrace: scenario.stateTrace });
    throw error;
  } finally {
    scenario.spacePresses = report.productionInput.spacePressCount - pressesBefore;
    scenario.completedAtMs = elapsedSinceStart();
    currentScenario = null;
  }
}

async function runBlockedBlurProbe() {
  const id = 'blur-forced-release';
  const scenario = {
    id,
    status: 'running',
    reason: null,
    startedAtMs: elapsedSinceStart(),
    completedAtMs: null,
    spacePresses: 0,
    expected: {
      status: 'blocked',
      reason: 'automated-chrome-retains-document-focus',
      oneReceipt: false,
    },
    observed: null,
    stateTrace: [],
    receiptId: null,
    screenshot: report.artifacts.blurProbe,
  };
  const pressesBefore = report.productionInput.spacePressCount;
  const receiptIdsBefore = receiptIdSet(await readGrappleLedger());
  report.scenarios.push(scenario);
  currentScenario = scenario;
  let focusLoss = null;
  let focusLossError = null;
  let restoredFocus = null;
  try {
    const before = await readObservation();
    requireCondition(before.action.state === 'Grounded',
      `Blur focus probe began from ${before.action.state}`);
    const transferStartedAt = elapsedSinceStart();
    try {
      focusLoss = await transferFocusFromChrome();
    } catch (error) {
      focusLossError = error instanceof Error ? error.message : String(error);
    }
    const observedAfterAttempt = focusLoss?.game ?? await readDocumentFocus(page);
    report.productionInput.focusTransfers.push({
      kind: 'chrome-to-finder-probe',
      method: 'macos-application-focus',
      startedAtMs: transferStartedAt,
      confirmedAtMs: elapsedSinceStart(),
      actualFocusLoss: observedAfterAttempt.hasFocus === false,
      game: observedAfterAttempt,
      activatedApplication: 'Finder',
      error: focusLossError,
    });

    restoredFocus = process.platform === 'darwin'
      ? await transferFocusToChrome()
      : { game: await readDocumentFocus(page) };
    report.productionInput.focusTransfers.push({
      kind: 'finder-to-chrome-restore',
      method: 'macos-application-focus',
      confirmedAtMs: elapsedSinceStart(),
      actualFocusGain: restoredFocus.game.hasFocus === true,
      game: restoredFocus.game,
      activatedApplication: 'Google Chrome',
    });

    const receiptIdsAfter = receiptIdSet(await readGrappleLedger());
    const grounded = await readObservation();
    requireCondition(sameStringSet([...receiptIdsBefore], [...receiptIdsAfter]),
      'Native-focus capability probe created a grapple receipt');
    requireCondition(report.productionInput.spacePressCount === pressesBefore,
      'Native-focus capability probe used a physical Space press');
    requireCondition(grounded.action.state === 'Grounded',
      `Native-focus capability probe ended in ${grounded.action.state}`);

    const blockedReason = observedAfterAttempt.hasFocus
      ? 'automated-chrome-retains-document-focus'
      : 'native-blur-action-not-run-after-capability-probe';
    report.productionInput.focusInstrument = {
      status: 'blocked',
      method: 'macos-application-focus',
      reason: blockedReason,
      attempted: true,
      observed: observedAfterAttempt,
    };
    scenario.status = 'blocked';
    scenario.reason = blockedReason;
    scenario.observed = {
      focusLossConfirmed: observedAfterAttempt.hasFocus === false,
      focusRestored: restoredFocus.game.hasFocus === true,
      focusLossError,
      receiptCountDelta: receiptIdsAfter.size - receiptIdsBefore.size,
      spacePresses: report.productionInput.spacePressCount - pressesBefore,
    };
    await capture(artifacts.blurProbe);
  } finally {
    scenario.spacePresses = report.productionInput.spacePressCount - pressesBefore;
    scenario.completedAtMs = elapsedSinceStart();
    currentScenario = null;
  }
}

function finishScenario(scenario, receipt, start, end) {
  scenario.receiptId = receipt.id;
  scenario.expected = {
    failureReason: receipt.outcome.failureReason,
    oneReceipt: true,
  };
  scenario.observed = {
    start: compactPlayer(start.player),
    end: compactPlayer(end.player),
    receiptStatus: receipt.status,
    failureReason: receipt.outcome.failureReason,
    phases: Object.fromEntries(Object.entries(receipt.phases).map(([name, stamp]) => [name, stamp !== null])),
  };
  expectedReceiptIds.push(receipt.id);
}

async function followProductionRoute() {
  const routeDeadline = performance.now() + config.routeTimeoutMs;
  for (const [waypointIndex, target] of ROUTE_WAYPOINTS.entries()) {
    const record = {
      index: waypointIndex + 1,
      target: { ...target },
      startedAtMs: elapsedSinceStart(),
      completedAtMs: null,
      pulses: 0,
      finalDistance: null,
    };
    report.route.waypoints.push(record);
    let bestDistance = Number.POSITIVE_INFINITY;
    let noProgressPulses = 0;
    while (performance.now() < routeDeadline) {
      const before = await readObservation();
      requireCondition(before.action.state === 'Grounded' && before.action.grounded === true,
        `Route entered ${before.action.state} at waypoint ${waypointIndex + 1}`);
      const dx = target.x - before.player.worldX;
      const dz = target.z - before.player.worldZ;
      const distance = Math.hypot(dx, dz);
      if (distance <= 0.42) {
        record.completedAtMs = elapsedSinceStart();
        record.finalDistance = round(distance);
        break;
      }
      if (distance < bestDistance - 0.035) {
        bestDistance = distance;
        noProgressPulses = 0;
      } else {
        noProgressPulses += 1;
      }
      requireCondition(noProgressPulses < 30,
        `Production route stalled ${distance.toFixed(3)} units from waypoint ${waypointIndex + 1}`);
      const direction = chooseProductionDirection(dx, dz);
      await holdKeys(direction.keys, config.routePulseMs, `route-${waypointIndex + 1}`);
      await page.waitForTimeout(config.routeSettleMs);
      record.pulses += 1;
      report.route.pulseCount += 1;
    }
    requireCondition(record.completedAtMs !== null,
      `Production route timed out before waypoint ${waypointIndex + 1}`);
  }
  const final = await readObservation();
  report.route.end = compactPlayer(final.player);
  report.route.endCrossings = final.world.crossedBoundaries;
  report.route.crossingDelta = final.world.crossedBoundaries - report.route.startCrossings;
  requireCondition(distanceXZ(final.player, NEAR_PAD) <= 1.15 && Math.abs(final.player.worldY - NEAR_PAD.y) <= 0.2,
    `Production route ended away from near pad: ${JSON.stringify(compactPlayer(final.player))}`);
  requireCondition(report.route.crossingDelta >= 2,
    `Production route crossed only ${report.route.crossingDelta} chunk boundaries`);
}

async function navigateProductionPoints(points, label, records) {
  const deadline = performance.now() + config.routeTimeoutMs;
  const pulseMs = Math.min(config.routePulseMs, 45);
  const settleMs = Math.min(config.routeSettleMs, 55);
  for (const [waypointIndex, target] of points.entries()) {
    const record = {
      label,
      index: waypointIndex + 1,
      target: { x: target.x, z: target.z, tolerance: target.tolerance },
      startedAtMs: elapsedSinceStart(),
      completedAtMs: null,
      pulses: 0,
      finalDistance: null,
    };
    records.push(record);
    let bestDistance = Number.POSITIVE_INFINITY;
    let noProgressPulses = 0;
    while (performance.now() < deadline) {
      const before = await readObservation();
      requireCondition(before.action.state === 'Grounded',
        `${label} left Grounded at waypoint ${waypointIndex + 1}`);
      const dx = target.x - before.player.worldX;
      const dz = target.z - before.player.worldZ;
      const distance = Math.hypot(dx, dz);
      if (distance <= target.tolerance) {
        record.completedAtMs = elapsedSinceStart();
        record.finalDistance = round(distance);
        break;
      }
      if (distance < bestDistance - 0.018) {
        bestDistance = distance;
        noProgressPulses = 0;
      } else {
        noProgressPulses += 1;
      }
      requireCondition(noProgressPulses < 40,
        `${label} stalled ${distance.toFixed(3)} units from waypoint ${waypointIndex + 1}`);
      const direction = chooseProductionDirection(dx, dz);
      await holdKeys(direction.keys, pulseMs, `${label}-${waypointIndex + 1}`);
      await page.waitForTimeout(settleMs);
      record.pulses += 1;
    }
    requireCondition(record.completedAtMs !== null,
      `${label} timed out before waypoint ${waypointIndex + 1}`);
  }
}

async function aimAt(key, anchorId, label) {
  await holdKeys([key], 30, `${label}-aim`);
  await page.waitForTimeout(90);
  return waitForState(
    (sample) => sample.action.state === 'Grounded'
      && sample.action.selectedAnchorId === anchorId
      && sample.action.eligible === true,
    `${label} target ${anchorId}`,
    config.actionTimeoutMs,
    30,
  );
}

async function observeSuccessfulToggle(anchorId, expectedEnd, label) {
  // Seeking, Firing, and Landing may each be shorter than a browser polling
  // interval. The immutable receipt validates every phase below; this live wait
  // only proves that the production action began and reached its authored pad.
  await waitForState(
    (sample) => (
      ['Seeking', 'Firing', 'Pulling'].includes(sample.action.state)
      && (
        sample.action.selectedAnchorId === anchorId
        || sample.action.lockedTargetId === anchorId
      )
    ) || sample.action.state === 'Landing'
      || (
        sample.action.state === 'Grounded'
        && distanceXZ(sample.player, expectedEnd) <= 0.45
      ),
    `${label} production action`,
    config.actionTimeoutMs,
    10,
  );
  return waitForState(
    (sample) => sample.action.state === 'Grounded'
      && distanceXZ(sample.player, expectedEnd) <= 0.45,
    `${label} Grounded at authored landing`,
    config.actionTimeoutMs,
    15,
  );
}

function validateFailureReceipt(receipt, expectation) {
  validateReceiptCommon(receipt);
  requireCondition(receipt.outcome.failureReason === expectation.reason,
    `Receipt ${receipt.id} failure ${receipt.outcome.failureReason} != ${expectation.reason}`);
  requireCondition(receipt.inputSamples.every((sample) => expectation.allowedInputSources.includes(sample.inputSource)),
    `Receipt ${receipt.id} included an unexpected input source`);
  if (expectation.requirePhysicalRelease) {
    requireCondition(receipt.inputSamples.some((sample) => sample.released && !sample.held),
      `Receipt ${receipt.id} lacks its forced/physical release input sample`);
  }
  for (const phase of expectation.requiredPhases) {
    requireCondition(receipt.phases[phase] !== null, `Receipt ${receipt.id} lacks ${phase} phase`);
  }
  for (const phase of expectation.forbiddenPhases) {
    requireCondition(receipt.phases[phase] === null, `Receipt ${receipt.id} unexpectedly contains ${phase} phase`);
  }
  validatePhaseOrder(receipt);
}

function validateSuccessReceipt(receipt, anchorId, expectedEnd) {
  validateReceiptCommon(receipt);
  requireCondition(receipt.outcome.failureReason === 'none',
    `Receipt ${receipt.id} success reported ${receipt.outcome.failureReason}`);
  requireCondition(receipt.selection?.anchorId === anchorId,
    `Receipt ${receipt.id} locked ${receipt.selection?.anchorId ?? 'null'}, expected ${anchorId}`);
  requireCondition(receipt.inputSamples.every((sample) => sample.inputSource === 'keyboard'),
    `Receipt ${receipt.id} changed source during successful toggle traversal`);
  requireCondition(receipt.inputSamples.some((sample) => sample.pressed && sample.held),
    `Receipt ${receipt.id} lacks its production press edge`);
  requireCondition(!receipt.inputSamples.some((sample) => sample.released),
    `Receipt ${receipt.id} invented a physical release input sample for automatic toggle completion`);
  for (const phase of ['seeking', 'fire', 'latch', 'pull', 'release', 'landing']) {
    requireCondition(receipt.phases[phase] !== null, `Receipt ${receipt.id} lacks ${phase} phase`);
  }
  for (const phase of ['fall', 'recovery']) {
    requireCondition(receipt.phases[phase] === null, `Receipt ${receipt.id} unexpectedly contains ${phase} phase`);
  }
  requireCondition(receipt.sweepSamples.cable > 0 && receipt.sweepSamples.player > 0,
    `Receipt ${receipt.id} lacks cable/player sweep evidence`);
  requireCondition(receipt.chunks.latch !== null && receipt.chunks.landing !== null,
    `Receipt ${receipt.id} lacks latch/landing chunk snapshots`);
  validateChunkSnapshot(receipt.chunks.latch, `${receipt.id} latch`);
  validateChunkSnapshot(receipt.chunks.landing, `${receipt.id} landing`);
  requireCondition(receipt.player.final !== null
      && distanceXZ(receipt.player.final, expectedEnd) <= 0.45
      && Math.abs(receipt.player.final.y - expectedEnd.y) <= 0.2,
  `Receipt ${receipt.id} final position missed ${JSON.stringify(expectedEnd)}`);
  validatePhaseOrder(receipt);
}

function validateReceiptCommon(receipt) {
  requireCondition(receipt.status === 'completed'
      && receipt.classification === 'production-grapple-attempt',
  `Receipt ${receipt.id} has ${receipt.status}/${receipt.classification}`);
  requireCondition(receipt.inputSource === 'keyboard',
    `Receipt ${receipt.id} began from ${receipt.inputSource}, expected keyboard`);
  requireCondition(receipt.prehistory.status === 'complete'
      && receipt.prehistory.requestedMs === RECEIPT_PREHISTORY_MS
      && receipt.prehistory.coveredMs >= RECEIPT_PREHISTORY_MS,
  `Receipt ${receipt.id} lacks literal ${RECEIPT_PREHISTORY_MS} ms prehistory`);
  requireCondition(receipt.requiredSettledFrames === RECEIPT_SETTLED_FRAMES
      && receipt.settledFrames === RECEIPT_SETTLED_FRAMES
      && receipt.frameWindow.status === 'completed'
      && receipt.completedAtRenderedFrame !== null,
  `Receipt ${receipt.id} lacks ${RECEIPT_SETTLED_FRAMES} settled render frames`);
  requireCondition(receipt.fixedUpdates.finalized !== null
      && receipt.fixedUpdates.started <= receipt.fixedUpdates.lastUpdated
      && receipt.fixedUpdates.lastUpdated <= receipt.fixedUpdates.finalized,
  `Receipt ${receipt.id} fixed-update ordering regressed`);
  const integrity = receipt.anchorIntegrity;
  requireCondition(integrity.duplicateCount === 0
      && integrity.sourceOwnershipMismatchCount === 0
      && integrity.definitionMismatchCount === 0
      && integrity.digestMismatchCount === 0
      && integrity.residencyMismatchCount === 0
      && integrity.transformMismatchCount === 0,
  `Receipt ${receipt.id} reported anchor-integrity mismatch`);
  requireCondition(receipt.outcome.interruptionReason === null && receipt.player.final !== null,
    `Receipt ${receipt.id} was interrupted or lacks a final player position`);
}

function validatePhaseOrder(receipt) {
  const ordered = ['seeking', 'fire', 'latch', 'pull', 'release', 'landing', 'fall', 'recovery']
    .map((phase) => ({ phase, stamp: receipt.phases[phase] }))
    .filter(({ stamp }) => stamp !== null);
  for (let index = 1; index < ordered.length; index += 1) {
    requireCondition(ordered[index].stamp.fixedUpdate >= ordered[index - 1].stamp.fixedUpdate
        && ordered[index].stamp.timestampMs >= ordered[index - 1].stamp.timestampMs,
    `Receipt ${receipt.id} phase stamps regressed`);
  }
  const seeking = receipt.phases.seeking;
  const release = receipt.phases.release;
  requireCondition(seeking !== null && release !== null
      && release.fixedUpdate >= seeking.fixedUpdate
      && release.timestampMs >= seeking.timestampMs,
  `Receipt ${receipt.id} release preceded seeking`);
}

function validateChunkSnapshot(snapshot, label) {
  requireCondition(snapshot.active.length === EXPECTED_VISIBLE_CHUNKS
      && snapshot.desired.length === EXPECTED_RESIDENT_CHUNKS
      && snapshot.resident.length >= EXPECTED_VISIBLE_CHUNKS
      && snapshot.resident.length <= EXPECTED_RESIDENT_CHUNKS
      && snapshot.active.every((key) => snapshot.resident.includes(key))
      && snapshot.active.includes('-2:-2')
      && snapshot.active.includes('-3:-2')
      && snapshot.desired.includes('-2:-2')
      && snapshot.desired.includes('-3:-2')
      && snapshot.resident.includes('-2:-2')
      && snapshot.resident.includes('-3:-2')
      && !hasDuplicates(snapshot.active)
      && !hasDuplicates(snapshot.desired)
      && !hasDuplicates(snapshot.resident),
  `${label} chunk snapshot lacks endpoint residency truth`);
}

async function waitForCompletedReceipt(beforeIds, label) {
  const deadline = performance.now() + config.actionTimeoutMs;
  await page.waitForTimeout(650);
  while (performance.now() < deadline) {
    const ledger = await readGrappleLedger();
    const additions = ledger.receipts.filter((receipt) => !beforeIds.has(receipt.id));
    requireCondition(additions.length <= 1,
      `${label} created ${additions.length} receipts; expected exactly one`);
    if (additions.length === 1 && additions[0].status === 'completed') return additions[0];
    await page.waitForTimeout(100);
  }
  throw new Error(`${label} did not produce one completed ${RECEIPT_SETTLED_FRAMES}-frame-settled receipt`);
}

async function waitForState(predicate, label, timeoutMs, pollMs) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const sample = await readObservation();
    if (predicate(sample)) return sample;
    await page.waitForTimeout(pollMs);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function transferFocusFromChrome() {
  await runOsascript('tell application "Finder" to activate');
  return {
    game: await waitForDocumentFocus(false, 'Finder application focus takeover'),
  };
}

async function transferFocusToChrome() {
  await runOsascript('tell application "Google Chrome" to activate');
  await page.bringToFront();
  const canvas = page.locator('canvas');
  await canvas.click({ position: { x: 24, y: 24 } });
  await canvas.focus();
  return {
    game: await waitForDocumentFocus(true, 'Google Chrome game focus restoration'),
  };
}

async function waitForDocumentFocus(expected, label) {
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const game = await readDocumentFocus(page);
    if (game.hasFocus === expected) return game;
    await delay(20);
  }
  const game = await readDocumentFocus(page);
  throw new Error(
    `Timed out waiting for ${label}; expected game focus=${expected}, observed ${game.hasFocus}`,
  );
}

async function runOsascript(source) {
  if (process.platform !== 'darwin') {
    throw new Error(`macos-application-focus is blocked on ${process.platform}`);
  }
  await execFileAsync('/usr/bin/osascript', ['-e', source], {
    timeout: config.actionTimeoutMs,
    maxBuffer: 16 * 1024,
  });
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function readDocumentFocus(targetPage) {
  return targetPage.evaluate(() => ({
    hasFocus: document.hasFocus(),
    visibility: document.visibilityState,
    activeElement: document.activeElement?.id || document.activeElement?.tagName || null,
  }));
}

async function waitForFinalQuiescence() {
  const deadline = performance.now() + config.finalTimeoutMs;
  while (performance.now() < deadline) {
    const instrumentation = await readInstrumentation();
    const state = await readObservation();
    if (state.action.state === 'Grounded'
        && instrumentation.grapple.activeAttemptId === null
        && instrumentation.grapple.trackingCount === 0
        && instrumentation.grapple.settlingCount === 0
        && instrumentation.transitions.activeReceiptId === null
        && instrumentation.streaming.queuedChunks === 0
        && instrumentation.streaming.buildingChunks === 0
        && instrumentation.streaming.completedChunks === 0
        && instrumentation.streaming.missingVisibleChunks === 0) return;
    await page.waitForTimeout(100);
  }
  throw new Error('Runtime did not reach grounded receipt/streaming quiescence');
}

async function pressSpace(label) {
  await keyDown('Space', label);
  await page.waitForTimeout(36);
  await keyUp('Space', label);
  report.productionInput.spacePressCount += 1;
}

async function holdKeys(keys, milliseconds, label) {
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
  report.productionInput.keyboardEvents.push({
    atMs: elapsedSinceStart(),
    type: 'down',
    key,
    label,
  });
}

async function keyUp(key, label) {
  if (!heldKeys.has(key)) return;
  await page.keyboard.up(key);
  heldKeys.delete(key);
  report.productionInput.keyboardEvents.push({
    atMs: elapsedSinceStart(),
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
      report.productionInput.keyboardEvents.push({
        atMs: elapsedSinceStart(),
        type: 'up',
        key,
        label: 'harness-finally',
      });
    } catch {
      // Preserve the original page/browser failure.
    }
    heldKeys.delete(key);
  }
}

async function readObservation() {
  const sample = await page.evaluate(() => {
    const state = window.__ARDENT__.getState();
    return {
      sampledAtMs: performance.now(),
      mode: state.mode,
      player: state.player,
      action: state.action,
      world: state.world,
      documentVisibility: document.visibilityState,
      documentHasFocus: document.hasFocus(),
      activeElement: document.activeElement?.tagName ?? null,
    };
  });
  observe(sample);
  return sample;
}

function observe(sample) {
  requireCondition(sample.mode === 'exploring' || report.productionInput.uiEntryClicks === 0,
    `Runtime left exploring mode: ${sample.mode}`);
  requireCondition(sample.world.activeChunks.length === EXPECTED_VISIBLE_CHUNKS,
    `Visible chunk count changed to ${sample.world.activeChunks.length}`);
  requireCondition(sample.world.continuityFailures.length === 0,
    `World continuity failed: ${sample.world.continuityFailures.join('; ')}`);
  const chunk = `${sample.player.chunkX}:${sample.player.chunkZ}`;
  requireCondition(sample.world.activeChunks.includes(chunk),
    `Player chunk ${chunk} is not active`);
  requireCondition(Number.isFinite(sample.player.worldX)
      && Number.isFinite(sample.player.worldY)
      && Number.isFinite(sample.player.worldZ),
  'Player position became non-finite');
  uniqueChunks.add(chunk);
  if (lastObservation) {
    report.route.observedPathDistance += distanceXZ(lastObservation.player, sample.player);
    const previousChunk = `${lastObservation.player.chunkX}:${lastObservation.player.chunkZ}`;
    if (previousChunk !== chunk) {
      report.route.chunkChanges.push({
        atMs: elapsedSinceStart(),
        from: previousChunk,
        to: chunk,
        player: compactPlayer(sample.player),
        crossedBoundaries: sample.world.crossedBoundaries,
      });
    }
  }
  if (currentScenario) {
    const previous = currentScenario.stateTrace.at(-1);
    const inputEdge = sample.action.input.pressed || sample.action.input.released
      || sample.action.input.forcedRelease !== 'none';
    if (!previous || previous.state !== sample.action.state || inputEdge) {
      currentScenario.stateTrace.push({
        atMs: elapsedSinceStart(),
        state: sample.action.state,
        input: { ...sample.action.input },
        source: sample.action.source,
        selectedAnchorId: sample.action.selectedAnchorId,
        lockedTargetId: sample.action.lockedTargetId,
        failure: sample.action.latestFailure,
        player: compactPlayer(sample.player),
      });
    }
  }
  lastObservation = sample;
}

async function readInstrumentation() {
  return page.evaluate(() => window.__ARDENT__.getInstrumentation());
}

async function readGrappleLedger() {
  return page.evaluate(() => window.__ARDENT__.getInstrumentation().grapple);
}

async function assertTextStateParity(label) {
  const parity = await page.evaluate(() => {
    const direct = window.__ARDENT__.getState();
    const rendered = JSON.parse(window.render_game_to_text());
    return {
      equal: JSON.stringify(direct) === JSON.stringify(rendered),
      mode: direct.mode,
      actionState: direct.action.state,
    };
  });
  report.parityChecks.push({ label, ...parity });
  requireCondition(parity.equal, `render_game_to_text diverged from getState at ${label}`);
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

async function capture(target) {
  if (!page || page.isClosed()) return;
  await page.screenshot({ path: target, type: 'png', fullPage: false });
}

function compileReceiptEvidence() {
  const ledger = report.instrumentation?.grapple;
  if (!ledger) return;
  const baseline = new Set(report.receipts.baselineIds);
  const expected = new Set(expectedReceiptIds);
  const records = ledger.receipts.filter((receipt) => !baseline.has(receipt.id));
  report.receipts.expectedIds = [...expectedReceiptIds];
  report.receipts.newIds = records.map((receipt) => receipt.id);
  report.receipts.unexpectedIds = records.map((receipt) => receipt.id).filter((id) => !expected.has(id));
  report.receipts.records = records;
}

function validateFinalReport() {
  if (report.navigation.responseStatus === null || report.navigation.responseStatus >= 400) {
    addFailure('navigation-http', `Navigation returned ${String(report.navigation.responseStatus)}`);
  }
  for (const [kind, errors] of Object.entries(report.errors)) {
    if (errors.length > 0) addFailure(`browser-${kind}`, `${errors.length} browser ${kind} error(s) occurred`, errors);
  }
  const viewport = report.browser.viewport;
  if (!viewport
      || viewport.innerWidth !== VIEWPORT.width
      || viewport.innerHeight !== VIEWPORT.height
      || viewport.devicePixelRatio !== 1
      || viewport.canvasWidth !== VIEWPORT.width
      || viewport.canvasHeight !== VIEWPORT.height) {
    addFailure('viewport-contract', `Expected exact 1600x900 canvas/viewport at DPR1, observed ${JSON.stringify(viewport)}`);
  }
  if (report.productionInput.uiEntryClicks !== 1 || report.productionInput.accessibilityUiChanges !== 1) {
    addFailure('ui-entry-contract', 'Acceptance did not use exactly one UI toggle change and one UI entry click');
  }
  if (report.productionInput.spacePressCount !== EXPECTED_SPACE_PRESS_COUNT) {
    addFailure('space-press-count', `Observed ${report.productionInput.spacePressCount}; expected ${EXPECTED_SPACE_PRESS_COUNT}`);
  }
  if (report.productionInput.focusTransfers.length !== 2
      || report.productionInput.focusTransfers[0]?.kind !== 'chrome-to-finder-probe'
      || report.productionInput.focusTransfers[1]?.kind !== 'finder-to-chrome-restore'
      || report.productionInput.focusTransfers[1]?.actualFocusGain !== true) {
    addFailure('focus-probe-contract', 'Native blur probe was not bounded and restored to Chrome');
  }
  if (report.productionInput.focusInstrument.status !== 'blocked'
      || !report.productionInput.focusInstrument.reason) {
    addFailure('focus-instrument-contract', 'Unavailable native blur evidence was not reported as blocked');
  }
  const blurScenario = report.scenarios.find((scenario) => scenario.id === 'blur-forced-release');
  const runnableScenarios = report.scenarios.filter((scenario) => scenario.id !== 'blur-forced-release');
  if (report.scenarios.length !== 6
      || runnableScenarios.length !== 5
      || runnableScenarios.some((scenario) => scenario.status !== 'passed')
      || blurScenario?.status !== 'blocked'
      || blurScenario.receiptId !== null
      || blurScenario.spacePresses !== 0) {
    addFailure('semantic-scenarios', 'Expected five passed production-input scenarios and one blocked blur probe', report.scenarios);
  }
  if (report.receipts.newIds.length !== EXPECTED_RECEIPT_COUNT
      || expectedReceiptIds.length !== EXPECTED_RECEIPT_COUNT
      || report.receipts.unexpectedIds.length > 0
      || hasDuplicates(report.receipts.newIds)
      || !sameStringSet(report.receipts.newIds, expectedReceiptIds)) {
    addFailure('receipt-identity', `Expected exactly ${EXPECTED_RECEIPT_COUNT} scheduled receipts`, report.receipts);
  }
  const ledger = report.instrumentation?.grapple;
  if (!ledger
      || ledger.status !== 'runtime-owned'
      || ledger.activeAttemptId !== null
      || ledger.trackingCount !== 0
      || ledger.settlingCount !== 0) {
    addFailure('grapple-ledger-final', 'Grapple receipt ledger did not finish quiescent', ledger ?? null);
  }
  if (report.finalState?.mode !== 'exploring' || report.finalState?.action?.state !== 'Grounded') {
    addFailure('final-action-state', `Final state was ${report.finalState?.mode}/${report.finalState?.action?.state}`);
  }
  if (report.route.crossingDelta < 2 || report.route.uniqueChunks.length < 3) {
    addFailure('production-route-crossings',
      `Route crossed ${report.route.crossingDelta} boundaries across ${report.route.uniqueChunks.length} chunks`);
  }
  if (report.hardware.controller.status !== 'blocked'
      || report.hardware.controller.syntheticEvidenceAccepted !== false) {
    addFailure('controller-hardware-truth', 'Physical controller absence was not reported honestly');
  }
  if (report.coverage.authoredObstruction.status !== 'passed'
      || report.coverage.authoredObstruction.receiptId === null
      || report.coverage.authoredObstruction.consideredAnchor?.id !== FAR_ANCHOR
      || report.coverage.authoredObstruction.consideredAnchor?.rejectionReasons?.length !== 1
      || report.coverage.authoredObstruction.consideredAnchor?.rejectionReasons?.[0] !== 'occluded') {
    addFailure('authored-obstruction-truth', 'Existing Crown obstruction did not produce exact live occluded truth');
  }
  if (Object.values(report.productionInput.prohibitedCalls).some((count) => count !== 0)) {
    addFailure('prohibited-action', 'A prohibited debug/state mutation was recorded');
  }
  if (report.parityChecks.length < 3 || report.parityChecks.some((check) => !check.equal)) {
    addFailure('text-state-parity', 'Runtime text parity was not proven at intro, entry, and final checkpoints');
  }
}

function installRuntimeListeners(targetPage) {
  const expectedOrigin = new URL(config.url).origin;
  targetPage.on('console', (message) => {
    if (message.type() !== 'error') return;
    report.errors.console.push({ atMs: elapsedSinceStart(), text: message.text(), location: message.location() });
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
    const normalized = socket.url().replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
    if (isAllowedLocalUrl(normalized, expectedOrigin)) return;
    report.errors.websocket.push({ atMs: elapsedSinceStart(), url: socket.url() });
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

function scenarioArtifactKey(id) {
  return {
    'no-candidate': 'noCandidate',
    'released-before-latch': 'releasedBeforeLatch',
    'blur-forced-release': 'blurProbe',
    'toggle-outbound-one-press': 'outboundLanded',
    'authored-occlusion-witness': 'authoredOcclusion',
    'toggle-return-one-press': 'returnLanded',
  }[id];
}

function receiptIdSet(ledger) {
  return new Set(ledger.receipts.map((receipt) => receipt.id));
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

function hasDuplicates(values) {
  return new Set(values).size !== values.length;
}

function sameStringSet(left, right) {
  return left.length === right.length && left.every((value) => right.includes(value));
}

function compareChunkKeys(left, right) {
  const [leftX, leftZ] = left.split(':').map(Number);
  const [rightX, rightZ] = right.split(':').map(Number);
  return leftX - rightX || leftZ - rightZ;
}

function isAllowedLocalUrl(value, expectedOrigin) {
  if (/^(?:data|blob|about):/.test(value)) return true;
  try {
    return new URL(value).origin === expectedOrigin;
  } catch {
    return false;
  }
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function addFailure(code, message, details = null) {
  if (report.failures.some((failure) => failure.code === code)) return;
  report.failures.push({ code, message, details });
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

function elapsedSinceStart() {
  return round(performance.now() - harnessStartedAt);
}

function relativeToRepository(filePath) {
  return path.relative(process.cwd(), filePath) || '.';
}

function round(value) {
  return Math.round(value * 1_000) / 1_000;
}
