import { constants as fsConstants } from 'node:fs';
import { createHash } from 'node:crypto';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { performance } from 'node:perf_hooks';

import { chromium } from 'playwright';

const VIEWPORT = Object.freeze({ width: 1600, height: 900 });
const CAPTURE_CORRELATION_LIMIT_MS = 24;
const WARD_GRAPPLE_PRODUCTION_HOLD_MS = 120;
const EXPECTED_VISIBLE_CHUNKS = 25;
const EXPECTED_RESIDENT_CHUNKS = 49;
const ENCOUNTER_ID = 'cinder-court';
const ENCOUNTER_DIGEST = 'cinder-court-v1:a015d63f';
const ENEMY_ID = 'cinder-court:watcher';
const FAR_ANCHOR = 'retrieval-span:far';
const RETURN_ANCHOR = 'retrieval-span:return';
const OWNER_CHUNK_KEY = '-3:-3';
const NEAR_PAD = Object.freeze({ x: -20, y: 6, z: -15 });
const FAR_PAD = Object.freeze({ x: -26, y: 7, z: -19 });
const COURT_RESET = Object.freeze({ x: -31.5, y: 8, z: -25.5 });
const COURT_NAV_BOUNDS = Object.freeze({
  minX: -32.55,
  maxX: -29.45,
  minZ: -28.55,
  maxZ: -25.45,
});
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
const OWNER_UNLOAD_ROUTE = Object.freeze([
  Object.freeze({ x: -7.5, z: -7.5, tolerance: 0.46 }),
  Object.freeze({ x: -4.5, z: -4.5, tolerance: 0.46 }),
  Object.freeze({ x: -1.5, z: -1.5, tolerance: 0.46 }),
  Object.freeze({ x: 1.5, z: 1.5, tolerance: 0.46 }),
  Object.freeze({ x: 4.5, z: 4.5, tolerance: 0.46 }),
  Object.freeze({ x: 8.5, z: 8.5, tolerance: 0.48 }),
  Object.freeze({ x: 12.5, z: 12.5, tolerance: 0.5 }),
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
  url: requireArdentUrl(),
  readyTimeoutMs: readPositiveInteger('ARDENT_READY_TIMEOUT_MS', 60_000),
  routeTimeoutMs: readPositiveInteger('ARDENT_ROUTE_TIMEOUT_MS', 100_000),
  actionTimeoutMs: readPositiveInteger('ARDENT_ACTION_TIMEOUT_MS', 12_000),
  persistenceTimeoutMs: readPositiveInteger('ARDENT_PERSISTENCE_TIMEOUT_MS', 120_000),
  routePulseMs: readPositiveInteger('ARDENT_ROUTE_PULSE_MS', 90),
  routeSettleMs: readPositiveInteger('ARDENT_ROUTE_SETTLE_MS', 75),
  outputDirectory: path.resolve(process.cwd(), 'output', 'playwright', 'slice2b-live-smoke'),
});

const artifacts = Object.freeze({
  report: path.join(config.outputDirectory, 'report.json'),
  captureManifest: path.join(config.outputDirectory, 'capture-manifest.json'),
  trace: path.join(config.outputDirectory, 'trace.zip'),
  intro: path.join(config.outputDirectory, '00-fresh-intro.png'),
  approach: path.join(config.outputDirectory, '01-far-pad-approach.png'),
  wardReady: path.join(config.outputDirectory, '02-ward-ready.png'),
  interrupt: path.join(config.outputDirectory, '03-ward-interrupt.png'),
  defeated: path.join(config.outputDirectory, '04-defeated.png'),
  reloaded: path.join(config.outputDirectory, '05-reloaded-defeat.png'),
  final: path.join(config.outputDirectory, '06-final.png'),
});

await mkdir(config.outputDirectory, { recursive: true });
await Promise.all(Object.values(artifacts).map((artifactPath) => rm(artifactPath, { force: true })));

const report = {
  schemaVersion: 1,
  status: 'running',
  startedAt: new Date().toISOString(),
  completedAt: null,
  config: {
    url: config.url,
    viewport: { ...VIEWPORT },
    deviceScaleFactor: 1,
    browserMode: 'headed-system-chrome-apple-metal',
    inputAuthority: 'production-keyboard-only',
    routeWaypoints: ROUTE_WAYPOINTS.map((point) => ({ ...point })),
    supportedCourtApproach: SUPPORTED_COURT_APPROACH.map((point) => ({ ...point })),
  },
  browser: {
    executablePath: null,
    version: null,
    gpu: null,
    viewport: null,
    freshContext: true,
    initialStorageState: null,
  },
  input: {
    uiEntryClicks: 0,
    accessibilityUiChanges: 0,
    keyboardEvents: [],
    prohibitedCalls: {
      directStateMutation: 0,
      syntheticDomEvents: 0,
      syntheticTime: 0,
      debugActions: 0,
    },
  },
  routes: [],
  combat: {
    initial: null,
    trace: [],
    dodge: null,
    interrupt: null,
    chain: null,
    failureReset: null,
    normalNoInterruptDodge: null,
    normalNoInterruptChain: null,
    normalDefeated: null,
    normalReceipt: null,
    defeated: null,
    receipt: null,
    grappleReceipt: null,
  },
  persistence: {
    beforeReload: null,
    storageBeforeReload: null,
    ownerUnload: null,
    ownerReload: null,
    receiptReloadEvidence: null,
    afterReloadIntro: null,
    afterOwnerReload: null,
    semanticEquality: null,
    combatReceiptCountAfterReload: null,
  },
  instrumentation: {
    beforeReload: null,
    afterReload: null,
    normal: null,
  },
  visualCapture: {
    method: 'full-resolution-cdp-png-screencast-with-passive-raf-state-correlation',
    scope: 'live-smoke-only-excluded-from-benchmark',
    stateAuthority: 'read-only-window.__ARDENT__.getState',
    interrupt: null,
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
};

let browser;
let context;
let page;
let tracingStarted = false;
let normalCombatReceiptId = null;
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
  await openFreshSession('fresh-load', { startTrace: true, captureIntro: true });

  const firstRoute = await followProductionRoute('fresh-production-route', { captureApproach: true });
  requireCondition(firstRoute.crossingDelta >= 2,
    `Fresh route crossed only ${firstRoute.crossingDelta} chunk boundaries`);
  await navigateProductionPoints(SUPPORTED_COURT_APPROACH, 'fresh-supported-court-approach', firstRoute);
  const enteredCourt = await waitForState(
    (state) => state.combat.resident
      && state.combat.encounterId === ENCOUNTER_ID
      && state.combat.phase !== 'Dormant',
    'production court aggro',
    config.actionTimeoutMs,
    8,
  );
  report.combat.initial = compactCombat(enteredCourt);
  await waitForCombatReceipt(
    (receipt) => receipt.classification === 'production-combat-encounter'
      && receipt.encounter.id === ENCOUNTER_ID,
    'combat receipt begin',
  );

  report.combat.failureReset = await takeThreeSourcedHitsAndRecover();
  const interruptChainReceiptBaseline = await currentCombatReceipt();
  const interruptChainBaseline = {
    receiptId: interruptChainReceiptBaseline.id,
    damageCountBefore: interruptChainReceiptBaseline.hits.filter((hit) => hit.result === 'damage').length,
  };
  const pendingInterruptEvidence = await performWardInterrupt();
  const pendingChainEvidence = await performTwoStepChain(interruptChainBaseline);
  const defeated = await performStaggerFinishingStrike();
  report.combat.chain = await completeTwoStepChainEvidence(pendingChainEvidence);
  report.combat.interrupt = await completeWardInterruptEvidence(pendingInterruptEvidence);
  if (report.visualCapture.interrupt !== null) {
    report.visualCapture.interrupt.receipt = {
      grappleReceiptId: report.combat.interrupt.grappleReceiptId,
      combatEventFixedUpdate: report.combat.interrupt.event.fixedUpdate,
      combatEventTargetId: report.combat.interrupt.event.targetId,
      combatEventTargetDigest: report.combat.interrupt.event.targetDigest,
    };
  }
  report.combat.defeated = compactCombat(defeated);
  await capture(artifacts.defeated);

  const combatReceipt = await waitForCombatReceipt(
    (receipt) => receipt.status === 'completed' && receipt.outcome.kind === 'defeated',
    'completed defeated combat receipt',
    20_000,
  );
  const grappleReceipt = await waitForGrappleReceipt(
    (receipt) => receipt.status === 'completed'
      && receipt.outcome.completionKind === 'combat-interrupt',
    'completed combat-interrupt grapple receipt',
    20_000,
  );
  validateInterruptCombatReceipt(combatReceipt, grappleReceipt);
  report.combat.grappleReceipt = grappleReceipt;
  const reloadEvidence = await performSamePageDefeatedOwnerReload(combatReceipt.id);
  const refreshedCombatReceipt = await waitForCombatReceipt(
    (receipt) => receipt.id === combatReceipt.id
      && receipt.stateDigests.reload?.equal === true
      && receipt.residentIntegrity.beforeUnload !== null
      && receipt.residentIntegrity.afterReload !== null,
    'same-page defeated owner unload/reload receipt evidence',
    config.persistenceTimeoutMs,
  );
  validateCombatReloadEvidence(refreshedCombatReceipt);
  const beforeReloadInstrumentation = await readInstrumentation();
  requireCondition(
    beforeReloadInstrumentation.combat.receiptCount === 1
      && beforeReloadInstrumentation.combat.completedCount === 1
      && beforeReloadInstrumentation.combat.activeEncounterReceiptId === null,
    'Same-page owner reload replayed or reactivated the completed combat receipt',
  );
  validateCombatPerformance(beforeReloadInstrumentation, refreshedCombatReceipt);
  report.combat.receipt = refreshedCombatReceipt;
  report.persistence.ownerUnload = reloadEvidence.ownerUnload;
  report.persistence.ownerReload = reloadEvidence.ownerReload;
  report.persistence.receiptReloadEvidence = refreshedCombatReceipt.stateDigests.reload;
  report.instrumentation.beforeReload = beforeReloadInstrumentation;
  report.persistence.beforeReload = compactPersistence(await readState());
  report.persistence.storageBeforeReload = await context.storageState();
  requireCondition(
    report.persistence.beforeReload.enemyDefeated
      && report.persistence.beforeReload.enemyHealth === 0,
    'Defeat was not observable before page reload',
  );
  await assertTextStateParity('before-page-reload');

  await releaseAllKeys();
  await page.reload({ waitUntil: 'domcontentloaded', timeout: config.readyTimeoutMs });
  await waitForReadyIntro('page-reload');
  await assertTextStateParity('after-page-reload-intro');
  const reloadedIntro = await readState();
  report.persistence.afterReloadIntro = compactPersistence(reloadedIntro);
  requireCondition(
    reloadedIntro.mode === 'intro'
      && reloadedIntro.combat.enemyDefeated
      && reloadedIntro.combat.enemyHealth === 0
      && reloadedIntro.combat.phase === 'Defeated'
      && reloadedIntro.combat.persistenceStatus === 'matched',
    `Page reload did not restore exact Defeated truth: ${JSON.stringify(reloadedIntro.combat)}`,
  );

  await enterThroughUi('page-reload');
  const reloadRoute = await followProductionRoute('reload-production-route', { captureApproach: false });
  requireCondition(reloadRoute.crossingDelta >= 2,
    `Reload route crossed only ${reloadRoute.crossingDelta} chunk boundaries`);
  await navigateProductionPoints(
    [
      ...SUPPORTED_COURT_APPROACH,
      Object.freeze({ x: COURT_RESET.x, z: COURT_RESET.z, tolerance: 0.2 }),
    ],
    'reload-supported-court-approach',
    reloadRoute,
  );
  const ownerReloaded = await waitForState(
    (state) => state.combat.resident && distanceXZ(state.player, COURT_RESET) <= 0.5,
    'defeated owner chunk reload',
    config.persistenceTimeoutMs,
    20,
  );
  report.persistence.afterOwnerReload = compactPersistence(ownerReloaded);
  report.persistence.semanticEquality = equalPersistentDefeat(
    report.persistence.beforeReload,
    report.persistence.afterOwnerReload,
  );
  requireCondition(report.persistence.semanticEquality,
    'Defeated enemy identity/transform/health drifted after page and owner-chunk reload');
  await page.waitForTimeout(800);
  const afterReloadInstrumentation = await readInstrumentation();
  report.persistence.combatReceiptCountAfterReload = afterReloadInstrumentation.combat.receiptCount;
  requireCondition(afterReloadInstrumentation.combat.receiptCount === 0,
    'Reloading a defeated encounter replayed production aggro or created a combat receipt');
  report.instrumentation.afterReload = afterReloadInstrumentation;
  await capture(artifacts.reloaded);
  await assertTextStateParity('reloaded-owner-resident');
  await capture(artifacts.final);

  await context.tracing.stop({ path: artifacts.trace });
  tracingStarted = false;
  await context.close();
  context = undefined;
  page = undefined;

  // The normal and ward-interrupt defeats are intentionally separate fresh
  // scenarios. Persistent Defeated truth makes it impossible to prove both
  // honestly in one save without a prohibited debug reset.
  await openFreshSession('normal-fresh-load', { startTrace: false, captureIntro: false });
  const normalRoute = await followProductionRoute('normal-production-route', { captureApproach: false });
  requireCondition(normalRoute.crossingDelta >= 2,
    `Normal route crossed only ${normalRoute.crossingDelta} chunk boundaries`);
  await navigateProductionPoints(SUPPORTED_COURT_APPROACH, 'normal-supported-court-approach', normalRoute);
  await waitForState(
    (state) => state.combat.resident
      && state.combat.encounterId === ENCOUNTER_ID
      && state.combat.phase !== 'Dormant',
    'normal production court aggro',
    config.actionTimeoutMs,
    8,
  );
  const normalReceiptStart = await waitForCombatReceipt(
    (receipt) => receipt.classification === 'production-combat-encounter'
      && receipt.encounter.id === ENCOUNTER_ID,
    'normal combat receipt begin',
  );
  normalCombatReceiptId = normalReceiptStart.id;
  const normalReceiptBaseline = await readCombatCoordination(normalCombatReceiptId);
  const normalDodgeBaseline = normalReceiptBaseline.counts.invulnerableEnemyHits;
  const normalDodgeReady = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Telegraph'
      && state.combat.phaseUpdate >= 39
      && state.combat.phaseUpdate <= 40
      && distanceXZ(state.player, state.combat.enemyPosition) >= 1.25
      && distanceXZ(state.player, state.combat.enemyPosition) <= 1.65,
    'normal no-interrupt Telegraph dodge window',
    config.actionTimeoutMs,
    2,
  );
  await performDodgeAway(normalDodgeReady);
  report.combat.normalNoInterruptDodge = await waitForInvulnerableContact(normalDodgeBaseline);
  await waitForState(
    (state) => state.action.state === 'Grounded' && state.combat.phase === 'Recovery',
    'normal Grounded after invulnerable dodge',
    config.actionTimeoutMs,
    4,
  );
  report.combat.normalNoInterruptChain = await performRecoveryTwoStepChain();
  const normalDefeated = await performRecoveryFinishingStrike();
  report.combat.normalDefeated = compactCombat(normalDefeated);
  const normalReceipt = await waitForCombatReceipt(
    (receipt) => receipt.status === 'completed' && receipt.outcome.kind === 'defeated',
    'completed normal defeated combat receipt',
    20_000,
  );
  validateNormalCombatReceipt(normalReceipt);
  report.combat.normalReceipt = normalReceipt;
  report.instrumentation.normal = await readInstrumentation();
  await assertTextStateParity('normal-defeated');
  await context.close();
  context = undefined;
  page = undefined;
} catch (error) {
  addFailure('harness-fatal', error instanceof Error ? error.message : String(error), {
    stack: error instanceof Error ? error.stack : null,
  });
  if (page && !page.isClosed()) {
    try {
      report.instrumentation.failure = await readInstrumentation();
    } catch {
      // The original fatal evidence remains authoritative if the page closed.
    }
  }
} finally {
  await releaseAllKeys();
  if (page && !page.isClosed()) {
    try {
      if (!report.instrumentation.afterReload) report.instrumentation.afterReload = await readInstrumentation();
      await capture(artifacts.final);
    } catch {
      // The recorded browser failure already explains an unavailable final sample.
    }
  }
  validateRuntimeErrors();
  if (tracingStarted && context) {
    try {
      await context.tracing.stop({ path: artifacts.trace });
    } catch (error) {
      addFailure('trace-write', error instanceof Error ? error.message : String(error));
    }
  }
  if (browser) await browser.close();
  try {
    await writeFile(
      artifacts.captureManifest,
      `${JSON.stringify(buildCaptureManifest(), null, 2)}\n`,
      'utf8',
    );
  } catch (error) {
    addFailure('capture-manifest-write', error instanceof Error ? error.message : String(error));
  }
  report.completedAt = new Date().toISOString();
  report.status = report.failures.length === 0 ? 'passed' : 'failed';
  await writeFile(artifacts.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  process.stdout.write(`${JSON.stringify({
    status: report.status,
    report: report.artifacts.report,
    trace: report.artifacts.trace,
    firstRoute: report.routes[0] ?? null,
    dodge: report.combat.dodge,
    interrupt: report.combat.interrupt,
    chain: report.combat.chain,
    persistence: report.persistence.semanticEquality,
    failures: report.failures.map(({ code, message }) => ({ code, message })),
  }, null, 2)}\n`);
  if (report.status !== 'passed') process.exitCode = 1;
}

async function openFreshSession(label, { startTrace, captureIntro }) {
  context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  const initialStorageState = await context.storageState();
  if (report.browser.initialStorageState === null) {
    report.browser.initialStorageState = initialStorageState;
  }
  requireCondition(
    initialStorageState.cookies.length === 0 && initialStorageState.origins.length === 0,
    `${label} supposedly fresh context already contained origin storage`,
  );
  if (startTrace) {
    await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    tracingStarted = true;
  }
  page = await context.newPage();
  installRuntimeListeners(page);
  await page.bringToFront();
  await navigateAndWaitForIntro(label);
  await assertTextStateParity(`${label}-intro`);
  const freshState = await readState();
  requireCondition(freshState.mode === 'intro', `${label} runtime began in ${freshState.mode}`);
  requireCondition(freshState.combat.encounterId === ENCOUNTER_ID,
    `${label} text state lacks the authored encounter`);
  requireCondition(freshState.combat.phase === 'Dormant' && freshState.combat.enemyHealth === 3,
    `${label} encounter was not Dormant at full health: ${JSON.stringify(freshState.combat)}`);
  await page.locator('.accessibility-panel > summary').click();
  const toggle = page.locator('#toggle-grapple');
  requireCondition(await toggle.isChecked() === false,
    `${label} unexpectedly restored toggle grapple mode`);
  await toggle.check();
  report.input.accessibilityUiChanges += 1;
  if (captureIntro) await capture(artifacts.intro);
  await enterThroughUi(label);
  if (report.browser.gpu === null) report.browser.gpu = await readGpuInfo();
  if (report.browser.viewport === null) report.browser.viewport = await readViewport();
  validateViewportAndGpu();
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

async function followProductionRoute(label, options) {
  const start = await readState();
  const record = {
    label,
    start: compactPlayer(start.player),
    end: null,
    startCrossings: start.world.crossedBoundaries,
    endCrossings: null,
    crossingDelta: 0,
    waypoints: [],
    outbound: null,
  };
  report.routes.push(record);
  await navigateProductionPoints(ROUTE_WAYPOINTS, `${label}-gate-to-near-pad`, record);
  const near = await readState();
  requireCondition(distanceXZ(near.player, NEAR_PAD) <= 1.15 && Math.abs(near.player.worldY - NEAR_PAD.y) <= 0.2,
    `${label} missed the authored near pad`);
  const beforeReceiptIds = new Set((await readInstrumentation()).grapple.receipts.map((receipt) => receipt.id));
  await orientTowardPoint({ x: FAR_PAD.x, z: FAR_PAD.z }, `${label}-aim-far-anchor`);
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.action.selectedAnchorId === FAR_ANCHOR
      && state.action.eligible,
    `${label} far anchor eligibility`,
    config.actionTimeoutMs,
    10,
  );
  await pressProductionKey('Space', `${label}-outbound-grapple`);
  const landed = await waitForState(
    (state) => state.action.state === 'Grounded' && distanceXZ(state.player, FAR_PAD) <= 0.45,
    `${label} outbound landing`,
    config.actionTimeoutMs,
    10,
  );
  const traversalReceipt = await waitForGrappleReceipt(
    (receipt) => !beforeReceiptIds.has(receipt.id)
      && receipt.status === 'completed'
      && receipt.selection?.anchorId === FAR_ANCHOR
      && receipt.outcome.completionKind === 'traversal',
    `${label} outbound traversal receipt`,
    15_000,
  );
  validateOutboundReceipt(traversalReceipt);
  record.outbound = {
    receiptId: traversalReceipt.id,
    start: traversalReceipt.player.start,
    final: traversalReceipt.player.final,
  };
  if (options.captureApproach) await capture(artifacts.approach);
  record.end = compactPlayer(landed.player);
  record.endCrossings = landed.world.crossedBoundaries;
  record.crossingDelta = record.endCrossings - record.startCrossings;
  return record;
}

async function performSamePageDefeatedOwnerReload(receiptId) {
  const start = await readState();
  const record = {
    label: 'same-page-defeated-owner-reload',
    start: compactPlayer(start.player),
    end: null,
    startCrossings: start.world.crossedBoundaries,
    endCrossings: null,
    crossingDelta: 0,
    waypoints: [],
    returnTraversalReceiptId: null,
  };
  report.routes.push(record);
  await navigateProductionPoints(
    [
      ...[...SUPPORTED_COURT_APPROACH].reverse(),
      Object.freeze({ x: FAR_PAD.x, z: FAR_PAD.z, tolerance: 0.38 }),
    ],
    'defeated-court-to-far-pad',
    record,
  );
  record.returnTraversalReceiptId = await performReturnTraversal();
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
  const ownerUnload = await waitForState(
    (state) => state.combat.resident === false
      && state.combat.phase === 'Defeated'
      && state.combat.enemyHealth === 0,
    'defeated owner chunk unload',
    config.persistenceTimeoutMs,
    20,
  );
  await waitForCombatReceipt(
    (receipt) => receipt.id === receiptId
      && receipt.residentIntegrity.beforeUnload !== null,
    'beforeUnload receipt evidence',
    config.persistenceTimeoutMs,
  );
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
  const ownerReload = await waitForState(
    (state) => state.combat.resident
      && state.combat.phase === 'Defeated'
      && state.combat.enemyHealth === 0,
    'defeated owner chunk reload',
    config.persistenceTimeoutMs,
    20,
  );
  await waitForCombatReceipt(
    (receipt) => receipt.id === receiptId
      && receipt.stateDigests.reload?.equal === true
      && receipt.residentIntegrity.afterReload !== null,
    'afterReload receipt evidence',
    config.persistenceTimeoutMs,
  );
  record.end = compactPlayer(ownerReload.player);
  record.endCrossings = ownerReload.world.crossedBoundaries;
  record.crossingDelta = record.endCrossings - record.startCrossings;
  return {
    ownerUnload: compactPersistence(ownerUnload),
    ownerReload: compactPersistence(ownerReload),
  };
}

async function performReturnTraversal() {
  const before = await readState();
  requireCondition(distanceXZ(before.player, FAR_PAD) <= 1.2,
    'Defeated return traversal did not begin on the far pad');
  const beforeIds = new Set(
    (await readInstrumentation()).grapple.receipts.map((receipt) => receipt.id),
  );
  await orientTowardPoint(NEAR_PAD, 'defeated-return-aim');
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.action.selectedAnchorId === RETURN_ANCHOR
      && state.action.eligible,
    'defeated return anchor eligibility',
    config.actionTimeoutMs,
    10,
  );
  await pressProductionKey('Space', 'defeated-return-grapple');
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && distanceXZ(state.player, NEAR_PAD) <= 0.5,
    'defeated return landing',
    config.actionTimeoutMs,
    10,
  );
  const receipt = await waitForGrappleReceipt(
    (candidate) => !beforeIds.has(candidate.id)
      && candidate.status === 'completed'
      && candidate.selection?.anchorId === RETURN_ANCHOR
      && candidate.outcome.completionKind === 'traversal',
    'defeated return traversal receipt',
    15_000,
  );
  requireCondition(receipt.outcome.failureReason === 'none'
      && receipt.phases.pull !== null
      && receipt.phases.landing !== null,
  'Defeated return receipt lacked pull/landing truth');
  return receipt.id;
}

async function navigateProductionPoints(points, label, routeRecord) {
  const deadline = performance.now() + config.routeTimeoutMs;
  for (const [index, target] of points.entries()) {
    const waypoint = {
      label,
      index: index + 1,
      target: { ...target },
      pulses: 0,
      finalDistance: null,
    };
    routeRecord.waypoints.push(waypoint);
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

async function moveNearEnemy(stopDistance, label, pulseMs = 24, allowHitstun = true) {
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const state = await readState();
    if (state.action.state === 'Hitstun' && allowHitstun) {
      await page.waitForTimeout(12);
      continue;
    }
    requireCondition(state.action.state === 'Grounded', `${label} requires Grounded, saw ${state.action.state}`);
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
    const state = await readState();
    if (state.action.state === 'Hitstun') {
      await page.waitForTimeout(12);
      continue;
    }
    requireCondition(state.action.state === 'Grounded', `${label} requires Grounded, saw ${state.action.state}`);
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

async function moveToCombatPoint(target, label, pulseMs = 70, tolerance = 0.12, allowHitstun = true) {
  const deadline = performance.now() + config.actionTimeoutMs;
  while (performance.now() < deadline) {
    const state = await readState();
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

async function performDodgeAway(before) {
  requireCondition(before.action.state === 'Grounded',
    `Dodge proof requires Grounded, saw ${before.action.state}`);
  // Contact resolves after the first 0.54 units of the dodge. Choose the real
  // production-key direction whose predicted contact point sits deepest in
  // the enemy's locked directional volume, proving i-frames rather than a
  // geometric miss even when the approach stopped close to the attacker.
  const contactDistance = distanceXZ(before.player, before.combat.enemyPosition);
  requireCondition(contactDistance >= 1.25 && contactDistance <= 1.65,
    `Dodge proof began at invalid ${contactDistance.toFixed(3)} unit contact range`);
  const contactDirection = chooseProductionDirection(
    before.combat.enemyPosition.x - before.player.worldX,
    before.combat.enemyPosition.z - before.player.worldZ,
  );
  for (const key of contactDirection.keys) await keyDown(key, 'dodge-direction');
  try {
    await keyDown('KeyK', 'first-telegraph-dodge');
    await waitForState(
      (state) => state.action.state === 'Dodging',
      'production KeyK Dodging',
      config.actionTimeoutMs,
      2,
    );
  } finally {
    await keyUp('KeyK', 'first-telegraph-dodge');
    for (const key of [...contactDirection.keys].reverse()) await keyUp(key, 'dodge-direction');
  }
}

async function waitForInvulnerableContact(invulnerableCountBefore) {
  const receipt = await waitForCombatReceipt(
    (candidate) => candidate.hits.filter(isEnemyInvulnerableHit).length > invulnerableCountBefore,
    'invulnerable enemy contact receipt evidence',
  );
  const hit = receipt.hits.filter(isEnemyInvulnerableHit).at(invulnerableCountBefore);
  requireCondition(hit !== undefined, 'Invulnerable contact evidence disappeared from receipt');
  return hit;
}

async function performWardInterrupt() {
  await waitForState(
    (state) => state.action.state === 'Grounded',
    'Grounded before ward setup',
    config.actionTimeoutMs,
    4,
  );
  const beforeGrappleIds = new Set(
    (await readInstrumentation()).grapple.receipts.map((receipt) => receipt.id),
  );
  const initialWardState = await readState();
  await orientTowardPoint(initialWardState.combat.enemyPosition, 'ward-preview-facing');
  const previewReady = await waitForState(
    (sample) => sample.action.state === 'Grounded'
      && sample.combat.phase === 'Telegraph'
      && sample.combat.phaseUpdate >= 6
      && sample.combat.phaseUpdate <= 35
      && sample.combat.socketEligible
      && sample.combat.socketId !== null
      && sample.combat.socketDigest !== null,
    'eligible fixed combat ward socket',
    config.actionTimeoutMs,
    2,
  );
  await capture(artifacts.wardReady);
  // Screenshot readback can consume most of the 30-update ward window. Keep
  // it as visual evidence only, then use the next full telegraph for the real
  // production action so capture cost cannot decide target eligibility.
  await waitForState(
    (sample) => sample.combat.phase !== 'Telegraph'
      || sample.combat.phaseUpdate > 35,
    'ward preview window completion',
    config.actionTimeoutMs,
    4,
  );
  await waitForState(
    (sample) => sample.action.state === 'Grounded'
      && sample.combat.phase === 'Recovery'
      && sample.player.health === 3,
    'post-preview no-damage Recovery',
    config.actionTimeoutMs,
    3,
  );
  // Close during the harmless Recovery so the real interrupt leaves enough
  // of the fixed 54-update Stagger for a complete J/J chain and finisher.
  // At 0.95 horizontal units the raised ward still produces a readable
  // roughly 1.65-unit cable, while the early interrupt prevents contact.
  await moveNearEnemy(0.95, 'ward-interrupt-chain-staging', 24, false);
  const nextTell = await waitForState(
    (sample) => sample.action.state === 'Grounded'
      && sample.combat.phase === 'Telegraph'
      && sample.combat.phaseUpdate <= 4,
    'next early Telegraph after visual capture',
    config.actionTimeoutMs,
    2,
  );
  await orientTowardPoint(nextTell.combat.enemyPosition, 'next-interrupt-facing');
  const ready = await waitForState(
    (sample) => sample.action.state === 'Grounded'
      && sample.combat.phase === 'Telegraph'
      && sample.combat.phaseUpdate >= 6
      && sample.combat.phaseUpdate <= 35
      && sample.combat.socketEligible
      && sample.combat.socketId !== null
      && sample.combat.socketDigest !== null,
    'next eligible fixed combat ward socket after visual capture',
    config.actionTimeoutMs,
    2,
  );
  const captureSession = await beginInterruptVisualCapture({
    targetId: ready.combat.socketId,
    targetDigest: ready.combat.socketDigest,
  });
  let staggered;
  let actionError = null;
  try {
    await keyDown('Space', 'ward-grapple-interrupt');
    try {
      await page.waitForTimeout(WARD_GRAPPLE_PRODUCTION_HOLD_MS);
    } finally {
      await keyUp('Space', 'ward-grapple-interrupt');
    }
    staggered = await waitForState(
      (sample) => sample.action.state === 'Grounded'
        && sample.combat.phase === 'Staggered'
        && sample.combat.enemyHealth === 3
        && sample.player.health === 3,
      'no-damage Staggered interrupt',
      config.actionTimeoutMs,
      2,
    );
  } catch (error) {
    actionError = error;
  }
  let captureError = null;
  try {
    report.visualCapture.interrupt = await completeInterruptVisualCapture(captureSession);
  } catch (error) {
    captureError = error;
  }
  if (actionError !== null) throw actionError;
  if (captureError !== null) throw captureError;
  const capturedInterrupt = report.visualCapture.interrupt;
  const capturedExactTarget = capturedInterrupt?.selectionKind === 'firing-flight'
    ? capturedInterrupt.state.action.state === 'Firing'
      && capturedInterrupt.state.action.lockedTargetKind === 'fixed-combat-socket'
      && capturedInterrupt.state.action.lockedTargetId === ready.combat.socketId
      && capturedInterrupt.state.action.lockedTargetDigest === ready.combat.socketDigest
    : capturedInterrupt?.selectionKind === 'taut-interrupt-latch'
      ? capturedInterrupt.state.action.state === 'Grounded'
      && capturedInterrupt.state.action.selectedTargetKind === 'fixed-combat-socket'
      && capturedInterrupt.state.action.selectedTargetId === ready.combat.socketId
      && capturedInterrupt.state.action.selectedTargetDigest === ready.combat.socketDigest
      && capturedInterrupt.state.action.tetherPhase === 'taut'
      && capturedInterrupt.state.combat.phase === 'Staggered'
      && capturedInterrupt.state.player.health === 3
      && capturedInterrupt.state.combat.enemyHealth === 3
      : false;
  requireCondition(
    capturedExactTarget,
    'Interrupt capture did not prove the exact fixed-combat Firing flight or taut latch',
  );
  requireCondition(staggered !== undefined,
    'Interrupt capture completed without a durable Staggered state');
  return {
    ward: {
      previewSocketId: previewReady.combat.socketId,
      socketId: ready.combat.socketId,
      socketDigest: ready.combat.socketDigest,
      phaseUpdate: ready.combat.phaseUpdate,
    },
    firing: {
      targetId: ready.combat.socketId,
      targetKind: 'fixed-combat-socket',
      targetDigest: ready.combat.socketDigest,
      visualCaptureKind: capturedInterrupt.selectionKind,
    },
    beforeGrappleIds,
    postInterruptHealth: staggered.combat.enemyHealth,
  };
}

async function completeWardInterruptEvidence(pending) {
  const receipt = await waitForCombatReceipt(
    (candidate) => candidate.events.some((event) => event.kind === 'grapple-interrupt'),
    'grapple-interrupt combat event',
  );
  const event = receipt.events.find((candidate) => candidate.kind === 'grapple-interrupt');
  requireCondition(event !== undefined, 'Interrupt event disappeared from combat receipt');
  const grappleReceiptId = `grapple-attempt-${event.attemptId}`;
  requireCondition(!pending.beforeGrappleIds.has(grappleReceiptId),
    'Combat interrupt reused a pre-existing grapple attempt ID');
  return {
    ward: pending.ward,
    firing: pending.firing,
    event,
    grappleReceiptId,
    postInterruptHealth: pending.postInterruptHealth,
  };
}

async function performTwoStepChain(baseline) {
  await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Staggered'
      && state.combat.phaseUpdate <= 32
      && state.combat.hitstopRemainingUpdates === 0,
    'vulnerable chain window',
    config.actionTimeoutMs,
    3,
  );
  // Close by radial distance, not a tiny absolute-point tolerance. The latter
  // can oscillate around the target under production acceleration and spend
  // the whole bounded Staggered window even though the player is in range.
  await moveNearEnemy(1.0, 'stagger-chain-range', 40, false);
  const before = await readState();
  const chainDx = before.combat.enemyPosition.x - before.player.worldX;
  const chainDz = before.combat.enemyPosition.z - before.player.worldZ;
  const chainDistance = Math.hypot(chainDx, chainDz);
  const chainFacingDot = before.action.facing.x * chainDx / chainDistance
    + before.action.facing.z * chainDz / chainDistance;
  requireCondition(before.action.state === 'Grounded'
      && before.combat.phase === 'Staggered'
      && before.combat.phaseUpdate <= 32
      && chainDistance <= 1.08
      && chainFacingDot >= 0.86,
  'Interrupt chain did not establish a close Staggered damage window '
    + `(phase=${before.combat.phase}:${before.combat.phaseUpdate}, `
    + `distance=${chainDistance.toFixed(3)}, facingDot=${chainFacingDot.toFixed(3)})`);
  await pressProductionKey('KeyJ', 'primary-chain-step-1');
  await waitForState(
    (state) => state.action.state === 'AttackActive'
      && state.action.combatPhaseUpdate >= 1,
    'first primary Active queue window',
    config.actionTimeoutMs,
    2,
  );
  await pressProductionKey('KeyJ', 'primary-chain-step-2-buffer');
  const settled = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Staggered'
      && state.combat.enemyHealth === 1,
    'two-step chain recovery at one enemy health',
    config.actionTimeoutMs,
    2,
  );
  return { baseline, phaseUpdateAfter: settled.combat.phaseUpdate };
}

async function completeTwoStepChainEvidence(pending) {
  const receipt = await waitForCombatReceipt((candidate) => {
    if (candidate.id !== pending.baseline.receiptId) return false;
    const damages = candidate.hits.filter((hit) => hit.result === 'damage')
      .slice(pending.baseline.damageCountBefore);
    return damages.some((stepOne) => stepOne.stepIndex === 1
      && damages.some((stepTwo) => stepTwo.stepIndex === 2
        && stepTwo.sequenceId === stepOne.sequenceId));
  }, 'legal two-step primary chain');
  const damages = receipt.hits.filter((hit) => hit.result === 'damage')
    .slice(pending.baseline.damageCountBefore);
  const stepOne = damages.find((candidate) => candidate.stepIndex === 1
    && damages.some((stepTwo) => stepTwo.stepIndex === 2
      && stepTwo.sequenceId === candidate.sequenceId));
  const stepTwo = damages.find((hit) => hit.stepIndex === 2
    && hit.sequenceId === stepOne?.sequenceId);
  requireCondition(stepOne !== undefined && stepTwo !== undefined,
    'Two-step chain did not retain one shared sequence with steps 1 and 2');
  return {
    sequenceId: stepOne.sequenceId,
    stepOne,
    stepTwo,
    enemyHealthAfter: 1,
    phaseUpdateAfter: pending.phaseUpdateAfter,
  };
}

async function prepareNoInterruptRecoveryWindow(label) {
  const receiptBefore = await readCombatCoordination();
  const hitCountBefore = receiptBefore.counts.hits;
  const stagingWindow = await waitForState(
    (state) => state.action.state === 'Grounded'
      && (state.combat.phase === 'Recovery' || state.combat.phase === 'Approach'),
    `${label} pre-Telegraph staging window`,
    config.actionTimeoutMs,
    3,
  );
  const stagingDistance = distanceXZ(stagingWindow.player, stagingWindow.combat.enemyPosition);
  if (stagingDistance > 0.62) {
    await moveNearEnemy(0.58, `${label}-radial-prestage`, 18, false);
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
      && state.combat.phaseUpdate <= 8,
    `${label} early Telegraph`,
    config.actionTimeoutMs,
    3,
  );
  const expectedSequence = tell.combat.enemyAttackSequenceId + 1;
  const healthBefore = tell.player.health;
  const crossingDirection = chooseProductionDirection(
    tell.combat.enemyPosition.x - tell.player.worldX,
    tell.combat.enemyPosition.z - tell.player.worldZ,
  );
  let crossedBehind = null;
  for (const key of crossingDirection.keys) await keyDown(key, `${label}-cross-locked-axis`);
  try {
    const crossingDeadline = performance.now() + config.actionTimeoutMs;
    while (performance.now() < crossingDeadline) {
      const state = await readState();
      requireCondition(state.action.state === 'Grounded'
          && state.combat.phase === 'Telegraph'
          && state.combat.phaseUpdate <= 28,
      `${label} did not cross the locked attack axis during Telegraph`);
      const relativeX = state.player.worldX - tell.combat.enemyPosition.x;
      const relativeZ = state.player.worldZ - tell.combat.enemyPosition.z;
      const lockedForward = relativeX * tell.combat.enemyFacing.x
        + relativeZ * tell.combat.enemyFacing.z;
      if (lockedForward <= -0.15) {
        crossedBehind = state;
        break;
      }
      await page.waitForTimeout(6);
    }
  } finally {
    for (const key of [...crossingDirection.keys].reverse()) {
      await keyUp(key, `${label}-cross-locked-axis`);
    }
  }
  requireCondition(crossedBehind !== null,
    `${label} never crossed behind the locked enemy attack axis`);
  const coordination = await waitForCombatCoordination(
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
  const contact = recentValuesSince(coordination.recent.hits, hitCountBefore)
    .find((hit) => hit.sourceId === ENEMY_ID
    && hit.targetId === 'player'
    && hit.sequenceId === expectedSequence
    && hit.result === 'outside-volume'
    && hit.healthBefore === healthBefore
    && hit.healthAfter === healthBefore);
  requireCondition(contact?.result === 'outside-volume'
      && contact.healthBefore === healthBefore
      && contact.healthAfter === healthBefore,
  `${label} exact next enemy contact was not the staged outside-volume miss`);
  let counter = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Recovery'
      && state.combat.phaseUpdate <= 3
      && state.combat.enemyAttackSequenceId === expectedSequence
      && state.player.health === healthBefore,
    `${label} early Recovery`,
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
      await keyDown(key, `${label}-counter-pose-correction`);
    }
    try {
      counter = await waitForState(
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
        await keyUp(key, `${label}-counter-pose-correction`);
      }
    }
    pose = counterPose(counter);
  }
  requireCondition(counter.player.health === healthBefore
      && counter.combat.phase === 'Recovery'
      && counter.combat.phaseUpdate <= 6
      && counter.combat.enemyAttackSequenceId === expectedSequence
      && pose.distance <= 1.1
      && pose.facingDot >= 0.86,
    `${label} did not preserve a legal primary hit stance `
      + `(phase=${counter.combat.phase}:${counter.combat.phaseUpdate}, `
      + `distance=${pose.distance.toFixed(3)}, facingDot=${pose.facingDot.toFixed(3)}, `
      + `health=${counter.player.health}/${healthBefore})`);
  return {
    counter,
    receiptId: receiptBefore.receiptId,
    hitCountBefore,
    contact: { ...contact },
  };
}

function chooseNoInterruptSetup(state) {
  const lockedFacingX = state.player.worldX - state.combat.enemyPosition.x;
  const lockedFacingZ = state.player.worldZ - state.combat.enemyPosition.z;
  const facingLength = Math.hypot(lockedFacingX, lockedFacingZ);
  requireCondition(facingLength > 0, 'No-interrupt setup requires enemy facing');
  const fx = lockedFacingX / facingLength;
  const fz = lockedFacingZ / facingLength;
  const directions = [
    { x: fx, z: fz },
    { x: -fx, z: -fz },
    { x: -fz, z: fx },
    { x: fz, z: -fx },
  ];
  const candidates = directions.map((candidate) => ({
    inner: {
      x: state.combat.enemyPosition.x + candidate.x * 1.30,
      z: state.combat.enemyPosition.z + candidate.z * 1.30,
    },
  })).filter((candidate) => (
    candidate.inner.x >= -32.32 && candidate.inner.x <= -29.68
    && candidate.inner.z >= -28.32 && candidate.inner.z <= -25.68
  ));
  requireCondition(candidates.length > 0,
    'No-interrupt outside-reach witness had no supported court direction');
  return candidates.reduce((best, candidate) => (
    distanceXZ(state.player, candidate.inner) < distanceXZ(state.player, best.inner)
      ? candidate
      : best
  ));
}

function chooseWardPreviewWitness(state) {
  const facing = state.combat.enemyFacing;
  const candidates = [-1, 1].map((side) => ({
    x: state.combat.enemyPosition.x + facing.x * 0.90 - facing.z * 0.80 * side,
    z: state.combat.enemyPosition.z + facing.z * 0.90 + facing.x * 0.80 * side,
  })).filter((candidate) => (
    candidate.x >= COURT_NAV_BOUNDS.minX && candidate.x <= COURT_NAV_BOUNDS.maxX
    && candidate.z >= COURT_NAV_BOUNDS.minZ && candidate.z <= COURT_NAV_BOUNDS.maxZ
  ));
  requireCondition(candidates.length > 0,
    'Ward preview had no radius-safe lateral miss point');
  return candidates.reduce((best, candidate) => (
    distanceXZ(state.player, candidate) < distanceXZ(state.player, best)
      ? candidate
      : best
  ));
}

function chooseCourtRadialPoint(state, radialDistance) {
  const candidates = PRODUCTION_DIRECTIONS.map((direction) => ({
    x: state.combat.enemyPosition.x + direction.worldX * radialDistance,
    z: state.combat.enemyPosition.z + direction.worldZ * radialDistance,
  })).filter((candidate) => (
    candidate.x >= COURT_NAV_BOUNDS.minX && candidate.x <= COURT_NAV_BOUNDS.maxX
    && candidate.z >= COURT_NAV_BOUNDS.minZ && candidate.z <= COURT_NAV_BOUNDS.maxZ
  ));
  requireCondition(candidates.length > 0,
    'Readable cable staging had no radius-safe court point');
  return candidates.reduce((best, candidate) => (
    distanceXZ(state.player, candidate) < distanceXZ(state.player, best)
      ? candidate
      : best
  ));
}

async function performRecoveryTwoStepChain() {
  const opening = await prepareNoInterruptRecoveryWindow('normal-no-interrupt-chain');
  await pressProductionKey('KeyJ', 'normal-primary-chain-step-1');
  await waitForState(
    (state) => state.action.state === 'AttackActive'
      && state.action.combatPhaseUpdate >= 1,
    'normal first primary Active queue window',
    config.actionTimeoutMs,
    2,
  );
  await pressProductionKey('KeyJ', 'normal-primary-chain-step-2-buffer');
  const receipt = await waitForCombatReceipt((candidate) => {
    if (candidate.id !== opening.receiptId) return false;
    const newHits = candidate.hits.slice(opening.hitCountBefore);
    const retainedContact = newHits.find((hit) => hit.sourceId === ENEMY_ID
      && hit.targetId === 'player'
      && hit.sequenceId === opening.contact.sequenceId
      && hit.fixedUpdate === opening.contact.fixedUpdate
      && hit.result === 'outside-volume'
      && hit.healthBefore === hit.healthAfter);
    const damages = newHits.filter((hit) => hit.result === 'damage' && hit.targetId === ENEMY_ID);
    return retainedContact !== undefined
      && damages.some((hit) => hit.stepIndex === 1)
      && damages.some((hit) => hit.stepIndex === 2)
      && new Set(damages.map((hit) => hit.sequenceId)).size === 1;
  }, 'normal legal two-step primary chain');
  const newHits = receipt.hits.slice(opening.hitCountBefore);
  const retainedContact = newHits.find((hit) => hit.sourceId === ENEMY_ID
    && hit.targetId === 'player'
    && hit.sequenceId === opening.contact.sequenceId
    && hit.fixedUpdate === opening.contact.fixedUpdate
    && hit.result === 'outside-volume');
  requireCondition(retainedContact !== undefined
      && retainedContact.healthBefore === retainedContact.healthAfter,
  'Normal chain receipt dropped the compact outside-volume contact');
  const damages = newHits.filter((hit) => hit.result === 'damage' && hit.targetId === ENEMY_ID);
  const stepOne = damages.find((hit) => hit.stepIndex === 1);
  const stepTwo = damages.find((hit) => hit.stepIndex === 2 && hit.sequenceId === stepOne?.sequenceId);
  requireCondition(stepOne !== undefined && stepTwo !== undefined,
    'Normal two-step chain did not retain both damage steps');
  await waitForState(
    (state) => state.action.state === 'Grounded' && state.combat.enemyHealth === 1,
    'normal two-step chain settlement',
    config.actionTimeoutMs,
    3,
  );
  return {
    sequenceId: stepOne.sequenceId,
    stepOne,
    stepTwo,
    outsideVolumeContact: retainedContact,
    enemyHealthAfter: 1,
  };
}

async function performRecoveryFinishingStrike() {
  const receiptBefore = await currentCombatReceipt();
  const invulnerableCountBefore = receiptBefore.hits.filter(isEnemyInvulnerableHit).length;
  const opening = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.combat.phase === 'Telegraph'
      && state.combat.phaseUpdate <= 18
      && state.combat.enemyHealth === 1,
    'normal finisher early Telegraph',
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
    'normal finisher same-Telegraph strike window',
    config.actionTimeoutMs,
    2,
  );
  const dx = ready.combat.enemyPosition.x - ready.player.worldX;
  const dz = ready.combat.enemyPosition.z - ready.player.worldZ;
  const distance = Math.hypot(dx, dz);
  const facingDot = ready.action.facing.x * dx / distance + ready.action.facing.z * dz / distance;
  requireCondition(distance <= 1.10 && facingDot >= 0.86,
    `Normal finisher lacked a legal same-Telegraph strike stance `
      + `(phase=${ready.combat.phase}:${ready.combat.phaseUpdate}, `
      + `distance=${distance.toFixed(3)}, facingDot=${facingDot.toFixed(3)})`,
  );
  await pressProductionKey('KeyJ', 'normal-finishing-primary');
  return waitForState(
    (state) => state.combat.phase === 'Defeated'
      && state.combat.enemyDefeated
      && state.combat.enemyHealth === 0,
    'persistent watcher defeat',
    config.actionTimeoutMs,
    3,
  );
}

async function performStaggerFinishingStrike() {
  const opening = await readState();
  requireCondition(
    opening.action.state === 'Grounded'
      && opening.combat.phase === 'Staggered'
      && opening.combat.phaseUpdate <= 46
      && opening.combat.enemyHealth === 1,
    `Interrupt finisher lacked its Staggered opening: `
      + `${opening.combat.phase}:${opening.combat.phaseUpdate} health=${opening.combat.enemyHealth}`,
  );
  await pressProductionKey('KeyJ', 'interrupt-stagger-finishing-primary');
  return waitForState(
    (state) => state.combat.phase === 'Defeated'
      && state.combat.enemyDefeated
      && state.combat.enemyHealth === 0,
    'persistent watcher defeat during interrupt stagger',
    config.actionTimeoutMs,
    2,
  );
}

async function takeThreeSourcedHitsAndRecover() {
  const beforeReceipt = await currentCombatReceipt();
  const enemyDamageCountBefore = beforeReceipt.hits.filter(isEnemyDamageHit).length;
  const deadline = performance.now() + config.actionTimeoutMs * 3;
  let damageHits = [];
  while (performance.now() < deadline) {
    const receipt = await currentCombatReceipt();
    damageHits = receipt.hits.filter(isEnemyDamageHit).slice(enemyDamageCountBefore);
    if (damageHits.length >= 3) break;
    const state = await readState();
    if (state.action.state === 'Grounded') {
      const distance = distanceXZ(state.player, state.combat.enemyPosition);
      if (distance > 0.85) {
        const direction = chooseProductionDirection(
          state.combat.enemyPosition.x - state.player.worldX,
          state.combat.enemyPosition.z - state.player.worldZ,
        );
        await holdProductionKeys(direction.keys, 24, 'interrupt-reset-hit-stance');
      } else {
        await page.waitForTimeout(16);
      }
    } else {
      await page.waitForTimeout(12);
    }
  }
  requireCondition(damageHits.length >= 3,
    'Timed out before three enemy-sourced player damage events were retained');
  const hits = damageHits.slice(0, 3).map((hit, index) => {
    const expectedBefore = 3 - index;
    requireCondition(hit.healthBefore === expectedBefore && hit.healthAfter === expectedBefore - 1,
      `Sourced hit ${index + 1} carried an unexpected health delta`);
    return {
      ordinal: index + 1,
      sourceId: ENEMY_ID,
      sequenceId: hit.sequenceId,
      healthBefore: hit.healthBefore,
      healthAfter: hit.healthAfter,
    };
  });
  const reset = await waitForState(
    (state) => state.action.state === 'Grounded'
      && state.player.health === 3
      && state.combat.enemyHealth === 3
      && state.combat.lastEvent?.kind === 'encounter-reset'
      && state.combat.lastEvent.reason === 'player-zero-health',
    'production reset after interrupt path',
    config.actionTimeoutMs,
    6,
  );
  return {
    hits,
    resetEvent: { ...reset.combat.lastEvent },
    resetPoint: compactPlayer(reset.player),
  };
}

function isEnemyDamageHit(hit) {
  return hit.sourceId === ENEMY_ID
    && hit.targetId === 'player'
    && hit.result === 'damage';
}

function isEnemyInvulnerableHit(hit) {
  return hit.sourceId === ENEMY_ID
    && hit.targetId === 'player'
    && hit.result === 'invulnerable'
    && hit.dodgeInvulnerable === true
    && hit.healthBefore === hit.healthAfter;
}

async function performFinishingStrike() {
  const before = await readState();
  await orientTowardPoint(before.combat.enemyPosition, 'finishing-strike-facing');
  await pressProductionKey('KeyJ', 'finishing-primary');
  return waitForState(
    (state) => state.combat.phase === 'Defeated'
      && state.combat.enemyDefeated
      && state.combat.enemyHealth === 0,
    'persistent watcher defeat',
    config.actionTimeoutMs,
    3,
  );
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
  `${label} could not establish a production-input facing`);
  return final;
}

async function waitForState(predicate, label, timeoutMs = config.actionTimeoutMs, pollMs = 8) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const state = await readState();
    recordCombatTrace(state);
    if (predicate(state)) return state;
    await page.waitForTimeout(pollMs);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function waitForCombatReceipt(predicate, label, timeoutMs = config.actionTimeoutMs) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const ledger = (await readInstrumentation()).combat;
    const receipt = ledger.receipts.find(predicate);
    if (receipt) return receipt;
    await page.waitForTimeout(12);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function waitForCombatCoordination(predicate, label, timeoutMs = config.actionTimeoutMs) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const coordination = await readCombatCoordination();
    if (predicate(coordination)) return coordination;
    await page.waitForTimeout(12);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function readCombatCoordination(receiptId = normalCombatReceiptId) {
  requireCondition(typeof receiptId === 'string',
    'Normal combat coordination receipt ID is unavailable');
  return page.evaluate(
    (id) => window.__ARDENT__.getCombatCoordination(id),
    receiptId,
  );
}

function recentValuesSince(window, absoluteStart) {
  requireCondition(Number.isInteger(absoluteStart) && absoluteStart >= window.offset,
    `Compact combat history no longer retains absolute index ${absoluteStart}`);
  return window.values.slice(absoluteStart - window.offset);
}

async function currentCombatReceipt() {
  const ledger = (await readInstrumentation()).combat;
  const id = ledger.activeEncounterReceiptId;
  const receipt = ledger.receipts.find((candidate) => candidate.id === id) ?? ledger.receipts.at(-1);
  if (!receipt) throw new Error('Combat receipt is unavailable during an active encounter');
  return receipt;
}

async function waitForGrappleReceipt(predicate, label, timeoutMs = config.actionTimeoutMs) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const ledger = (await readInstrumentation()).grapple;
    const receipt = ledger.receipts.find(predicate);
    if (receipt) return receipt;
    await page.waitForTimeout(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function validateOutboundReceipt(receipt) {
  requireCondition(receipt.classification === 'production-grapple-attempt'
      && receipt.inputSource === 'keyboard'
      && receipt.outcome.completionKind === 'traversal'
      && receipt.outcome.failureReason === 'none'
      && receipt.selection?.anchorId === FAR_ANCHOR
      && receipt.selection?.targetKind === undefined
      && receipt.phases.seeking !== null
      && receipt.phases.fire !== null
      && receipt.phases.latch !== null
      && receipt.phases.pull !== null
      && receipt.phases.release !== null
      && receipt.phases.landing !== null
      && distanceXZ(receipt.player.final, FAR_PAD) <= 0.45,
  `Outbound production receipt failed: ${JSON.stringify(receipt.outcome)}`);
}

function validateInterruptCombatReceipt(receipt, grappleReceipt) {
  const eventKinds = new Set(receipt.events.map((event) => event.kind));
  const playerPhases = new Set(receipt.phases.player.map((phase) => phase.phase));
  const enemyPhases = new Set(receipt.phases.enemy.map((phase) => phase.phase));
  const primaryEdges = receipt.inputSamples.filter((sample) => sample.edges.primary.pressed);
  const dodgeEdges = receipt.inputSamples.filter((sample) => sample.edges.dodge.pressed);
  const grappleEdges = receipt.inputSamples.filter((sample) => sample.edges.grapple.pressed);
  const damageHits = receipt.hits.filter((hit) => hit.result === 'damage' && hit.targetId === ENEMY_ID);
  const playerDamageHits = receipt.hits.filter(isEnemyDamageHit);
  requireCondition(
    receipt.classification === 'production-combat-encounter'
      && receipt.encounter.id === ENCOUNTER_ID
      && receipt.encounter.digest === ENCOUNTER_DIGEST
      && receipt.encounter.enemyId === ENEMY_ID
      && receipt.inputSource === 'keyboard'
      && receipt.prehistory.status === 'complete'
      && receipt.prehistory.coveredMs >= 250
      && receipt.requiredSettledFrames === 30
      && receipt.settledFrames === 30
      && receipt.frameWindow.status === 'completed'
      && receipt.outcome.kind === 'defeated'
      && receipt.outcome.finalStateDigest !== null
      && receipt.stateDigests.defeat !== null
      && primaryEdges.length >= 3
      && dodgeEdges.length === 0
      && grappleEdges.length >= 1
      && damageHits.length >= 3
      && playerDamageHits.length >= 3
      && playerPhases.has('AttackWindup')
      && playerPhases.has('AttackActive')
      && playerPhases.has('AttackRecovery')
      && enemyPhases.has('Telegraph')
      && enemyPhases.has('Active')
      && enemyPhases.has('Recovery')
      && enemyPhases.has('Staggered')
      && enemyPhases.has('Defeated')
      && eventKinds.has('encounter-aggro')
      && eventKinds.has('enemy-contact')
      && eventKinds.has('grapple-interrupt')
      && eventKinds.has('encounter-reset')
      && eventKinds.has('enemy-defeated')
      && receipt.socket?.kind === 'fixed-combat-socket'
      && receipt.socket.encounterDigest === ENCOUNTER_DIGEST
      && receipt.grappleAttempts.length === 1
      && receipt.grappleAttempts[0].grappleReceiptId === grappleReceipt.id
      && receipt.grappleAttempts[0].socket.digest === receipt.socket.digest
      && receipt.chunks.defeat !== null
      && receipt.residentIntegrity.defeat !== null
      && zeroResidentIntegrityFailures(receipt.residentIntegrity.aggro)
      && zeroResidentIntegrityFailures(receipt.residentIntegrity.defeat)
      && receipt.continuityFailures.length === 0
      && receipt.errors.length === 0,
    'Interrupt combat receipt did not close failure/reset/chain/socket/defeat evidence gates',
  );
  requireCondition(
    grappleReceipt.selection?.targetKind === 'fixed-combat-socket'
      && grappleReceipt.selection.anchorId === receipt.socket.id
      && grappleReceipt.descriptorDigests.target === receipt.socket.digest
      && grappleReceipt.descriptorDigests.landing === null
      && grappleReceipt.outcome.completionKind === 'combat-interrupt'
      && grappleReceipt.outcome.failureReason === 'none'
      && grappleReceipt.phases.seeking !== null
      && grappleReceipt.phases.fire !== null
      && grappleReceipt.phases.latch !== null
      && grappleReceipt.phases.pull === null
      && grappleReceipt.phases.landing === null,
    'Combat grapple receipt did not prove immutable socket lock, latch, no pull, and no landing',
  );
}

function validateNormalCombatReceipt(receipt) {
  const eventKinds = new Set(receipt.events.map((event) => event.kind));
  const playerPhases = new Set(receipt.phases.player.map((phase) => phase.phase));
  const enemyPhases = new Set(receipt.phases.enemy.map((phase) => phase.phase));
  const primaryEdges = receipt.inputSamples.filter((sample) => sample.edges.primary.pressed);
  const dodgeEdges = receipt.inputSamples.filter((sample) => sample.edges.dodge.pressed);
  const grappleEdges = receipt.inputSamples.filter((sample) => sample.edges.grapple.pressed);
  const damageHits = receipt.hits.filter((hit) => hit.result === 'damage' && hit.targetId === ENEMY_ID);
  const invulnerableHits = receipt.hits.filter(isEnemyInvulnerableHit);
  requireCondition(
    receipt.classification === 'production-combat-encounter'
      && receipt.encounter.id === ENCOUNTER_ID
      && receipt.encounter.digest === ENCOUNTER_DIGEST
      && receipt.encounter.enemyId === ENEMY_ID
      && receipt.inputSource === 'keyboard'
      && receipt.prehistory.status === 'complete'
      && receipt.prehistory.coveredMs >= 250
      && receipt.requiredSettledFrames === 30
      && receipt.settledFrames === 30
      && receipt.frameWindow.status === 'completed'
      && receipt.outcome.kind === 'defeated'
      && primaryEdges.length >= 3
      && dodgeEdges.length >= 1
      && grappleEdges.length === 0
      && damageHits.length >= 3
      && invulnerableHits.length >= 1
      && playerPhases.has('Dodging')
      && playerPhases.has('AttackWindup')
      && playerPhases.has('AttackActive')
      && playerPhases.has('AttackRecovery')
      && enemyPhases.has('Telegraph')
      && enemyPhases.has('Active')
      && enemyPhases.has('Recovery')
      && enemyPhases.has('Defeated')
      && eventKinds.has('encounter-aggro')
      && eventKinds.has('enemy-contact')
      && eventKinds.has('enemy-defeated')
      && !eventKinds.has('grapple-interrupt')
      && !eventKinds.has('encounter-reset')
      && receipt.grappleAttempts.length === 0
      && receipt.chunks.defeat !== null
      && zeroResidentIntegrityFailures(receipt.residentIntegrity.aggro)
      && zeroResidentIntegrityFailures(receipt.residentIntegrity.defeat)
      && receipt.continuityFailures.length === 0
      && receipt.errors.length === 0,
    'Normal combat receipt did not prove one continuous dodge/chain/primary defeat path',
  );
}

function validateCombatReloadEvidence(receipt) {
  requireCondition(
    receipt.stateDigests.reload?.equal === true
      && receipt.stateDigests.reload.beforeUnload === receipt.stateDigests.defeat
      && receipt.stateDigests.reload.afterReload === receipt.stateDigests.defeat
      && zeroResidentIntegrityFailures(receipt.residentIntegrity.beforeUnload)
      && zeroResidentIntegrityFailures(receipt.residentIntegrity.afterReload),
    'Combat receipt did not retain equal same-page owner unload/reload evidence',
  );
}

function validateCombatPerformance(instrumentation, receipt) {
  const performanceSnapshot = instrumentation.performance;
  const combatPerformance = instrumentation.combatPerformance;
  const gates = instrumentation.combat.gates;
  requireCondition(combatPerformance.status === 'measured'
      && combatPerformance.targetQuery !== null
      && combatPerformance.grappleUpdate !== null
      && combatPerformance.actionUpdate !== null
      && combatPerformance.encounterUpdate !== null,
  'Combat performance instrumentation remained pending');
  requireCondition(combatPerformance.targetQuery.p95 <= gates.targetQueryP95Ms,
    `Target query p95 ${combatPerformance.targetQuery.p95} exceeded ${gates.targetQueryP95Ms}`);
  requireCondition(combatPerformance.grappleUpdate.p95 <= gates.grappleUpdateP95Ms,
    `Grapple/action p95 ${combatPerformance.grappleUpdate.p95} exceeded ${gates.grappleUpdateP95Ms}`);
  requireCondition(combatPerformance.encounterUpdate.p95 <= gates.encounterUpdateP95Ms,
    `Encounter p95 ${combatPerformance.encounterUpdate.p95} exceeded ${gates.encounterUpdateP95Ms}`);
  requireCondition(performanceSnapshot.fps >= 58 && performanceSnapshot.frameMs.p95 <= gates.frameP95Ms,
    `Rolling frame gate failed at ${performanceSnapshot.fps} fps / ${performanceSnapshot.frameMs.p95} ms p95`);
  requireCondition(performanceSnapshot.renderer.calls <= gates.rendererCalls
      && performanceSnapshot.renderer.triangles <= gates.absoluteTriangles
      && performanceSnapshot.scene.objects <= gates.absoluteSceneObjects
      && performanceSnapshot.scene.uniqueMaterials <= gates.absoluteLiveMaterials,
  `Combat resource limits failed: ${JSON.stringify({ renderer: performanceSnapshot.renderer, scene: performanceSnapshot.scene })}`);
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
      `Combat receipt lacks ${timing} samples`);
  }
  requireCondition(receipt.resourceSamples.length > 0, 'Combat receipt lacks resource samples');
}

function zeroResidentIntegrityFailures(snapshot) {
  return snapshot !== null
    && snapshot.ownerChunkKey === OWNER_CHUNK_KEY
    && snapshot.ownerResident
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

function compactPersistence(state) {
  return {
    encounterId: state.combat.encounterId,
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

function equalPersistentDefeat(before, after) {
  return before.encounterId === ENCOUNTER_ID
    && after.encounterId === ENCOUNTER_ID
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

async function readState() {
  return page.evaluate(() => window.__ARDENT__.getState());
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
  requireCondition(parity.equal, `render_game_to_text diverged from getState at ${label}`);
}

function recordCombatTrace(state) {
  const stamp = {
    atMs: round(performance.now() - harnessStartedAt),
    action: state.action.state,
    playerHealth: state.player.health,
    enemyPhase: state.combat.phase,
    enemyPhaseUpdate: state.combat.phaseUpdate,
    enemyHealth: state.combat.enemyHealth,
    socketEligible: state.combat.socketEligible,
    lastEvent: state.combat.lastEvent?.kind ?? null,
  };
  const previous = report.combat.trace.at(-1);
  if (!previous
      || previous.action !== stamp.action
      || previous.playerHealth !== stamp.playerHealth
      || previous.enemyPhase !== stamp.enemyPhase
      || previous.enemyHealth !== stamp.enemyHealth
      || previous.socketEligible !== stamp.socketEligible
      || previous.lastEvent !== stamp.lastEvent) {
    report.combat.trace.push(stamp);
  }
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
  report.input.keyboardEvents.push({ atMs: round(performance.now() - harnessStartedAt), type: 'down', key, label });
}

async function keyUp(key, label) {
  if (!heldKeys.has(key)) return;
  await page.keyboard.up(key);
  heldKeys.delete(key);
  report.input.keyboardEvents.push({ atMs: round(performance.now() - harnessStartedAt), type: 'up', key, label });
}

async function releaseAllKeys() {
  if (!page || page.isClosed()) return;
  for (const key of [...heldKeys].reverse()) {
    try {
      await page.keyboard.up(key);
    } catch {
      // Preserve the original browser failure.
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
  if (!page || page.isClosed()) return;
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

async function beginInterruptVisualCapture(expectedTarget) {
  requireCondition(
    typeof expectedTarget.targetId === 'string'
      && expectedTarget.targetId.length > 0
      && typeof expectedTarget.targetDigest === 'string'
      && expectedTarget.targetDigest.length > 0,
    'Interrupt visual capture requires one immutable ward target',
  );
  const session = await context.newCDPSession(page);
  const frames = [];
  const frameErrors = [];
  const acknowledgementErrors = [];
  const pendingAcknowledgements = new Set();
  let acceptingFrames = true;
  const onScreencastFrame = (event) => {
    if (acceptingFrames) {
      try {
        const timestampSeconds = Number(event.metadata?.timestamp);
        frames.push({
          bytes: Buffer.from(event.data, 'base64'),
          cdpTimestampMs: Number.isFinite(timestampSeconds)
            ? timestampSeconds * 1000
            : null,
          receivedAtHarnessMs: elapsed(),
          receivedAtWallTimestampMs: Date.now(),
          metadata: { ...event.metadata },
        });
      } catch (error) {
        frameErrors.push(error instanceof Error ? error.message : String(error));
      }
    }
    const acknowledgement = session.send('Page.screencastFrameAck', {
      sessionId: event.sessionId,
    }).catch((error) => {
      acknowledgementErrors.push(error instanceof Error ? error.message : String(error));
    }).finally(() => {
      pendingAcknowledgements.delete(acknowledgement);
    });
    pendingAcknowledgements.add(acknowledgement);
  };

  session.on('Page.screencastFrame', onScreencastFrame);
  await startPassiveCaptureStateSampler();
  try {
    await session.send('Page.startScreencast', {
      format: 'png',
      maxWidth: VIEWPORT.width,
      maxHeight: VIEWPORT.height,
      everyNthFrame: 1,
    });
  } catch (error) {
    await stopPassiveCaptureStateSampler().catch(() => []);
    session.off('Page.screencastFrame', onScreencastFrame);
    await session.detach().catch(() => {});
    throw error;
  }

  return {
    session,
    frames,
    frameErrors,
    acknowledgementErrors,
    pendingAcknowledgements,
    onScreencastFrame,
    stopAcceptingFrames: () => { acceptingFrames = false; },
    expectedTarget: { ...expectedTarget },
    startedAtHarnessMs: elapsed(),
    startedAtWallTimestampMs: Date.now(),
  };
}

async function completeInterruptVisualCapture(captureSession) {
  let stopError = null;
  try {
    await captureSession.session.send('Page.stopScreencast');
  } catch (error) {
    stopError = error;
  }
  captureSession.stopAcceptingFrames();

  let stateSamples = [];
  let samplerError = null;
  try {
    stateSamples = await stopPassiveCaptureStateSampler();
  } catch (error) {
    samplerError = error;
  }
  captureSession.session.off('Page.screencastFrame', captureSession.onScreencastFrame);
  await Promise.allSettled([...captureSession.pendingAcknowledgements]);
  let detachError = null;
  try {
    await captureSession.session.detach();
  } catch (error) {
    detachError = error;
  }

  if (stopError !== null) throw stopError;
  if (samplerError !== null) throw samplerError;
  if (detachError !== null) throw detachError;
  requireCondition(captureSession.frameErrors.length === 0,
    `CDP screencast frame decode failed: ${captureSession.frameErrors.join('; ')}`);
  requireCondition(captureSession.acknowledgementErrors.length === 0,
    `CDP screencast frame acknowledgement failed: ${captureSession.acknowledgementErrors.join('; ')}`);

  const selection = selectInterruptCaptureFrame(
    captureSession.frames,
    stateSamples,
    captureSession.expectedTarget,
  );
  await writeFile(artifacts.interrupt, selection.frame.bytes);
  const sha256 = createHash('sha256').update(selection.frame.bytes).digest('hex');
  return {
    status: 'captured',
    artifact: path.relative(process.cwd(), artifacts.interrupt),
    sha256,
    byteLength: selection.frame.bytes.length,
    selectionKind: selection.kind,
    benchmarkIncluded: false,
    png: selection.png,
    frame: {
      cdpTimestampMs: round(selection.frame.cdpTimestampMs),
      receivedAtHarnessMs: selection.frame.receivedAtHarnessMs,
      receivedAtWallTimestampMs: selection.frame.receivedAtWallTimestampMs,
      metadata: selection.frame.metadata,
    },
    state: selection.sample,
    correlation: {
      deltaMs: round(selection.deltaMs),
      maximumAllowedMs: CAPTURE_CORRELATION_LIMIT_MS,
      authority: 'passive-requestAnimationFrame-getState-sample',
    },
    window: {
      startedAtHarnessMs: captureSession.startedAtHarnessMs,
      startedAtWallTimestampMs: captureSession.startedAtWallTimestampMs,
      completedAtHarnessMs: elapsed(),
      completedAtWallTimestampMs: Date.now(),
      frameCount: captureSession.frames.length,
      exactResolutionFrameCount: selection.exactResolutionFrameCount,
      stateSampleCount: stateSamples.length,
      firingCandidateCount: selection.firingCandidateCount,
      latchCandidateCount: selection.latchCandidateCount,
      expectedTarget: captureSession.expectedTarget,
    },
    receipt: null,
  };
}

async function startPassiveCaptureStateSampler() {
  await page.evaluate(() => {
    const key = '__ARDENT_SLICE2B_CAPTURE_SAMPLER__';
    if (Object.prototype.hasOwnProperty.call(window, key)) {
      throw new Error('Slice 2B capture sampler was already installed');
    }
    const observer = {
      active: true,
      animationFrameId: 0,
      samples: [],
    };
    const sample = (animationFrameTimestampMs) => {
      if (!observer.active) return;
      const state = window.__ARDENT__.getState();
      observer.samples.push({
        animationFrameWallTimestampMs: performance.timeOrigin + animationFrameTimestampMs,
        observedWallTimestampMs: performance.timeOrigin + performance.now(),
        player: {
          worldX: state.player.worldX,
          worldY: state.player.worldY,
          worldZ: state.player.worldZ,
          health: state.player.health,
        },
        action: {
          state: state.action.state,
          lockedTargetId: state.action.lockedTargetId,
          lockedTargetKind: state.action.lockedTargetKind,
          lockedTargetDigest: state.action.lockedTargetDigest,
          selectedTargetId: state.action.selectedTargetId,
          selectedTargetKind: state.action.selectedTargetKind,
          selectedTargetDigest: state.action.selectedTargetDigest,
          selectedSocket: state.action.selectedSocket,
          eligible: state.action.eligible,
          tetherPhase: state.action.tetherPhase,
          cableProgress: state.action.cableProgress,
          input: { ...state.action.input },
        },
        combat: {
          phase: state.combat.phase,
          phaseUpdate: state.combat.phaseUpdate,
          enemyHealth: state.combat.enemyHealth,
          socketEligible: state.combat.socketEligible,
          socketId: state.combat.socketId,
          socketDigest: state.combat.socketDigest,
          lastEventKind: state.combat.lastEvent?.kind ?? null,
          lastEventFixedUpdate: state.combat.lastEvent?.fixedUpdate ?? null,
        },
      });
      observer.animationFrameId = requestAnimationFrame(sample);
    };
    observer.animationFrameId = requestAnimationFrame(sample);
    Object.defineProperty(window, key, {
      configurable: true,
      enumerable: false,
      value: observer,
      writable: false,
    });
  });
}

async function stopPassiveCaptureStateSampler() {
  return page.evaluate(() => {
    const key = '__ARDENT_SLICE2B_CAPTURE_SAMPLER__';
    const observer = window[key];
    if (!observer) return [];
    observer.active = false;
    cancelAnimationFrame(observer.animationFrameId);
    const samples = observer.samples;
    delete window[key];
    return samples;
  });
}

function selectInterruptCaptureFrame(frames, stateSamples, expectedTarget) {
  const exactFrames = frames.flatMap((frame) => {
    if (frame.cdpTimestampMs === null) return [];
    const png = inspectPng(frame.bytes);
    return png.width === VIEWPORT.width && png.height === VIEWPORT.height
      ? [{ frame, png }]
      : [];
  });
  requireCondition(exactFrames.length > 0,
    `CDP screencast produced no exact ${VIEWPORT.width}x${VIEWPORT.height} PNG frame`);
  requireCondition(stateSamples.length > 0,
    'Passive rAF sampler produced no state samples during the interrupt');

  const candidates = [];
  for (const exact of exactFrames) {
    const nearest = stateSamples.reduce((best, sample) => {
      const deltaMs = Math.abs(
        exact.frame.cdpTimestampMs - sample.animationFrameWallTimestampMs,
      );
      return best === null || deltaMs < best.deltaMs ? { sample, deltaMs } : best;
    }, null);
    if (nearest === null || nearest.deltaMs > CAPTURE_CORRELATION_LIMIT_MS) continue;
    const kind = classifyInterruptCaptureSample(nearest.sample, expectedTarget);
    if (kind === null) continue;
    candidates.push({ ...exact, ...nearest, kind });
  }

  const firingCandidates = candidates.filter((candidate) => candidate.kind === 'firing-flight');
  const latchCandidates = candidates.filter((candidate) => candidate.kind === 'taut-interrupt-latch');
  const selected = [...candidates].sort((left, right) => {
    const leftRank = left.kind === 'firing-flight' ? 0 : 1;
    const rightRank = right.kind === 'firing-flight' ? 0 : 1;
    if (leftRank !== rightRank) return leftRank - rightRank;
    if (left.kind === 'firing-flight' && right.kind === 'firing-flight') {
      const progressDelta = right.sample.action.cableProgress - left.sample.action.cableProgress;
      if (progressDelta !== 0) return progressDelta;
    }
    return left.deltaMs - right.deltaMs;
  })[0];
  requireCondition(selected !== undefined,
    'No exact CDP frame correlated to Firing flight or the six-update taut interrupt latch');
  return {
    ...selected,
    exactResolutionFrameCount: exactFrames.length,
    firingCandidateCount: firingCandidates.length,
    latchCandidateCount: latchCandidates.length,
  };
}

function classifyInterruptCaptureSample(sample, expectedTarget) {
  const sameLockedTarget = sample.action.lockedTargetKind === 'fixed-combat-socket'
    && sample.action.lockedTargetId === expectedTarget.targetId
    && sample.action.lockedTargetDigest === expectedTarget.targetDigest;
  if (
    sample.action.state === 'Firing'
    && sameLockedTarget
    && sample.action.selectedTargetKind === 'fixed-combat-socket'
    && sample.action.selectedTargetId === expectedTarget.targetId
    && sample.action.selectedTargetDigest === expectedTarget.targetDigest
    && sample.action.tetherPhase === 'flight'
    && sample.action.cableProgress > 0
    && sample.action.cableProgress < 1
    && sample.combat.phase === 'Telegraph'
    && sample.combat.socketEligible
    && sample.combat.socketId === expectedTarget.targetId
    && sample.combat.socketDigest === expectedTarget.targetDigest
  ) return 'firing-flight';

  if (
    sample.action.state === 'Grounded'
    && sample.action.selectedTargetKind === 'fixed-combat-socket'
    && sample.action.selectedTargetId === expectedTarget.targetId
    && sample.action.selectedTargetDigest === expectedTarget.targetDigest
    && sample.action.tetherPhase === 'taut'
    && sample.action.eligible === false
    && sample.combat.phase === 'Staggered'
    && sample.combat.enemyHealth === 3
    && sample.player.health === 3
  ) return 'taut-interrupt-latch';
  return null;
}

function inspectPng(bytes) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  requireCondition(bytes.length >= 26 && bytes.subarray(0, 8).equals(signature),
    'CDP screencast emitted a non-PNG payload');
  requireCondition(bytes.toString('ascii', 12, 16) === 'IHDR',
    'CDP PNG is missing its leading IHDR chunk');
  const colorTypes = {
    0: 'grayscale',
    2: 'rgb',
    3: 'indexed',
    4: 'grayscale-alpha',
    6: 'rgba',
  };
  const colorType = bytes.readUInt8(25);
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    bitDepth: bytes.readUInt8(24),
    colorType,
    colorTypeLabel: colorTypes[colorType] ?? 'unknown',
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

function validateRuntimeErrors() {
  for (const [kind, records] of Object.entries(report.errors)) {
    if (records.length > 0) addFailure(`browser-${kind}`, `${records.length} ${kind} error(s)`, records);
  }
  requireOrRecord(report.input.uiEntryClicks === 3, 'ui-entry-count',
    `Expected interrupt, reload, and normal UI entry clicks, observed ${report.input.uiEntryClicks}`);
  requireOrRecord(report.input.accessibilityUiChanges === 2, 'accessibility-ui-count',
    `Expected one UI grapple-mode change per fresh context, observed ${report.input.accessibilityUiChanges}`);
  requireOrRecord(Object.values(report.input.prohibitedCalls).every((count) => count === 0),
    'prohibited-action', 'A prohibited debug, time, synthetic event, or direct mutation was recorded');
  requireOrRecord(report.parityChecks.length >= 5 && report.parityChecks.every((check) => check.equal),
    'text-state-parity', 'Text state parity was not retained through combat and reload');
}

function isAllowedLocalUrl(value, expectedOrigin) {
  if (/^(?:data|blob|about):/.test(value)) return true;
  try {
    return new URL(value).origin === expectedOrigin;
  } catch {
    return false;
  }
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

function requireArdentUrl() {
  const value = process.env.ARDENT_URL;
  if (!value) throw new Error('ARDENT_URL is required for the Slice 2B live smoke');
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

function compactPlayer(player) {
  return {
    worldX: player.worldX,
    worldY: player.worldY,
    worldZ: player.worldZ,
    chunkX: player.chunkX,
    chunkZ: player.chunkZ,
  };
}

function compactCombat(state) {
  return {
    player: compactPlayer(state.player),
    playerHealth: state.player.health,
    action: state.action.state,
    encounterId: state.combat.encounterId,
    phase: state.combat.phase,
    phaseUpdate: state.combat.phaseUpdate,
    enemyPosition: { ...state.combat.enemyPosition },
    enemyHealth: state.combat.enemyHealth,
    socketEligible: state.combat.socketEligible,
    persistenceStatus: state.combat.persistenceStatus,
  };
}

function distanceXZ(left, right) {
  if (left === null || right === null) return Number.POSITIVE_INFINITY;
  const leftX = left.worldX ?? left.x;
  const leftZ = left.worldZ ?? left.z;
  const rightX = right.worldX ?? right.x;
  const rightZ = right.worldZ ?? right.z;
  return Math.hypot(leftX - rightX, leftZ - rightZ);
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function elapsed() {
  return round(performance.now() - harnessStartedAt);
}

function buildCaptureManifest() {
  const capture = report.visualCapture.interrupt;
  const productionInput = report.input.keyboardEvents.filter(
    (event) => event.label === 'ward-grapple-interrupt' && event.key === 'Space',
  );
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    status: capture?.status ?? 'missing',
    method: report.visualCapture.method,
    scope: report.visualCapture.scope,
    stateAuthority: report.visualCapture.stateAuthority,
    runtime: {
      url: config.url,
      viewport: { ...VIEWPORT },
      deviceScaleFactor: 1,
      browserMode: report.config.browserMode,
      gpu: report.browser.gpu,
    },
    artifact: capture === null ? null : {
      path: capture.artifact,
      sha256: capture.sha256,
      byteLength: capture.byteLength,
      png: capture.png,
      selectionKind: capture.selectionKind,
      frame: capture.frame,
      state: capture.state,
      correlation: capture.correlation,
      window: capture.window,
    },
    productionInput,
    receipt: capture?.receipt ?? null,
    prohibitedCalls: { ...report.input.prohibitedCalls },
    failures: report.failures.map(({ code, message }) => ({ code, message })),
  };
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
