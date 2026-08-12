import { constants as fsConstants } from 'node:fs';
import { access, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { performance } from 'node:perf_hooks';

import { chromium } from 'playwright';

const VIEWPORT = Object.freeze({ width: 1600, height: 900 });
const DEFAULT_URL = 'http://127.0.0.1:5175/?play=1';
const DEFAULT_DURATION_MS = 120_000;
const DEFAULT_WARMUP_MS = 10_000;
const DEFAULT_SIDE_MS = 3_000;
const DEFAULT_POLL_MS = 500;
const DEFAULT_EXPECTED_VISIBLE_CHUNKS = 25;
const DEFAULT_MAX_CHUNK_RADIUS = 4;
const SQUARE_DIRECTIONS = Object.freeze(['KeyW', 'KeyD', 'KeyS', 'KeyA']);

const config = Object.freeze({
  url: process.env.ARDENT_URL ?? DEFAULT_URL,
  durationMs: readPositiveInteger('ARDENT_DURATION_MS', DEFAULT_DURATION_MS),
  warmupMs: readNonNegativeInteger('ARDENT_WARMUP_MS', DEFAULT_WARMUP_MS),
  sideMs: readPositiveInteger('ARDENT_SIDE_MS', DEFAULT_SIDE_MS),
  pollMs: readPositiveInteger('ARDENT_POLL_MS', DEFAULT_POLL_MS),
  finalSettleMs: readNonNegativeInteger('ARDENT_FINAL_SETTLE_MS', 1_000),
  readyTimeoutMs: readPositiveInteger('ARDENT_READY_TIMEOUT_MS', 60_000),
  expectedVisibleChunks: readPositiveInteger(
    'ARDENT_EXPECTED_VISIBLE_CHUNKS',
    DEFAULT_EXPECTED_VISIBLE_CHUNKS,
  ),
  maxChunkRadius: readPositiveInteger('ARDENT_MAX_CHUNK_RADIUS', DEFAULT_MAX_CHUNK_RADIUS),
  recenterWorldRadius: readPositiveInteger('ARDENT_RECENTER_WORLD_RADIUS', 18),
  headless: process.env.ARDENT_HEADLESS === '1',
  label: sanitizeLabel(process.env.ARDENT_RUN_LABEL ?? 'benchmark'),
  outputDirectory: path.resolve(process.cwd(), 'output', 'benchmark'),
});

const artifacts = Object.freeze({
  report: path.join(config.outputDirectory, `${config.label}.json`),
  startScreenshot: path.join(config.outputDirectory, `${config.label}-start.png`),
  finalScreenshot: path.join(config.outputDirectory, `${config.label}-final.png`),
});

await mkdir(config.outputDirectory, { recursive: true });

const report = {
  schemaVersion: 2,
  status: 'running',
  startedAt: new Date().toISOString(),
  completedAt: null,
  config: {
    ...config,
    viewport: { ...VIEWPORT },
    deviceScaleFactor: 1,
    browserMode: config.headless ? 'headless' : 'headed',
    squareDirections: [...SQUARE_DIRECTIONS],
  },
  browser: {
    executablePath: null,
    version: null,
    gpu: null,
  },
  artifacts: {
    report: relativeToRepository(artifacts.report),
    startScreenshot: relativeToRepository(artifacts.startScreenshot),
    finalScreenshot: relativeToRepository(artifacts.finalScreenshot),
  },
  navigation: {
    responseStatus: null,
    finalUrl: null,
    title: null,
  },
  runtime: {
    readyAfterMs: null,
    warmupMs: config.warmupMs,
    measuredDurationMs: 0,
    pollCount: 0,
    startState: null,
    resetState: null,
    finalState: null,
    viewport: null,
  },
  traversal: {
    startChunk: null,
    finalChunk: null,
    startCrossings: null,
    finalCrossings: null,
    crossingDelta: 0,
    observedPathDistance: 0,
    uniqueChunks: [],
    worldBounds: null,
    chunkBounds: null,
    segments: [],
    chunkChanges: [],
  },
  streaming: {
    expectedVisibleChunks: config.expectedVisibleChunks,
    minActiveChunks: null,
    maxActiveChunks: null,
    maxQueuedChunks: 0,
    missingGroundEpisodes: [],
    continuityErrors: [],
    revisit: {
      revisitedChunks: [],
      digestMismatches: [],
      status: 'runtime-digest-registry',
    },
  },
  performance: null,
  instrumentation: null,
  performanceAssessment: null,
  errors: {
    console: [],
    page: [],
    crash: [],
    request: [],
  },
  failures: [],
};

let browser;
let page;
let activeKeys = [];
let benchmarkStartedAt = null;
let lastObservation = null;
let missingEpisode = null;
let routeOrigin = null;
const uniqueChunks = new Set();
const seenContinuityErrors = new Set();
const bounds = createBounds();

try {
  report.browser.executablePath = await findSystemChrome();
  browser = await chromium.launch({
    executablePath: report.browser.executablePath,
    headless: config.headless,
    args: [
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
    ],
  });
  report.browser.version = browser.version();

  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  page = await context.newPage();
  installErrorListeners(page, report.errors, () => benchmarkElapsed());

  const navigationStartedAt = performance.now();
  const response = await page.goto(config.url, { waitUntil: 'domcontentloaded', timeout: config.readyTimeoutMs });
  report.navigation.responseStatus = response?.status() ?? null;
  report.navigation.finalUrl = page.url();
  report.navigation.title = await page.title();

  await page.waitForFunction(
    ({ expectedVisibleChunks }) => {
      if (typeof window.render_game_to_text !== 'function' || !window.__ARDENT__) return false;
      const state = JSON.parse(window.render_game_to_text());
      return state.mode === 'exploring'
        && state.world.continuityFailures.length === 0
        && state.world.activeChunks.length === expectedVisibleChunks
        && state.world.activeChunks.includes(`${state.player.chunkX}:${state.player.chunkZ}`);
    },
    { expectedVisibleChunks: config.expectedVisibleChunks },
    { timeout: config.readyTimeoutMs, polling: 200 },
  );
  report.runtime.readyAfterMs = round(performance.now() - navigationStartedAt);

  await page.bringToFront();
  report.browser.gpu = await readGpuInfo(page);
  report.runtime.viewport = await readViewport(page);

  if (config.warmupMs > 0) await page.waitForTimeout(config.warmupMs);
  const startObservation = await readObservation(page, config.expectedVisibleChunks);
  report.runtime.startState = startObservation.state;
  await page.screenshot({ path: artifacts.startScreenshot, type: 'png', fullPage: false });

  await page.evaluate(() => window.__ARDENT__.resetMetrics());
  const resetObservation = await readObservation(page, config.expectedVisibleChunks);
  report.runtime.resetState = resetObservation.state;
  routeOrigin = {
    x: resetObservation.state.player.worldX,
    z: resetObservation.state.player.worldZ,
  };
  benchmarkStartedAt = performance.now();
  observe(resetObservation, 0, 'reset');

  const deadline = benchmarkStartedAt + config.durationMs;
  let segmentIndex = 0;
  let squareSideIndex = 0;
  while (performance.now() < deadline) {
    const input = chooseTraversalInput(lastObservation.state.player, routeOrigin, squareSideIndex);
    if (input.purpose === 'square') squareSideIndex += 1;
    const segmentStartedAt = performance.now();
    const segment = {
      index: segmentIndex,
      purpose: input.purpose,
      keys: [...input.keys],
      startedAtMs: round(segmentStartedAt - benchmarkStartedAt),
      endedAtMs: null,
      start: compactPlayer(lastObservation.state),
      end: null,
    };
    report.traversal.segments.push(segment);

    for (const key of input.keys) await page.keyboard.down(key);
    activeKeys = [...input.keys];
    const plannedSegmentMs = input.purpose === 'recenter'
      ? Math.min(config.sideMs, 1_200)
      : config.sideMs;
    const segmentDeadline = Math.min(deadline, segmentStartedAt + plannedSegmentMs);
    while (performance.now() < segmentDeadline) {
      const waitMs = Math.max(1, Math.min(config.pollMs, segmentDeadline - performance.now()));
      await page.waitForTimeout(waitMs);
      const observation = await readObservation(page, config.expectedVisibleChunks);
      observe(observation, performance.now() - benchmarkStartedAt, 'traversal');
    }
    for (const key of [...input.keys].reverse()) await page.keyboard.up(key);
    activeKeys = [];
    segment.endedAtMs = round(performance.now() - benchmarkStartedAt);
    segment.end = compactPlayer(lastObservation.state);
    segmentIndex += 1;
  }

  report.runtime.measuredDurationMs = round(performance.now() - benchmarkStartedAt);
  if (config.finalSettleMs > 0) {
    await page.waitForTimeout(config.finalSettleMs);
    observe(
      await readObservation(page, config.expectedVisibleChunks),
      performance.now() - benchmarkStartedAt,
      'settle',
    );
  }
  closeMissingEpisode(report.runtime.measuredDurationMs);

  report.runtime.finalState = lastObservation.state;
  report.performance = await page.evaluate(() => window.__ARDENT__.getMetrics());
  report.instrumentation = await page.evaluate(() => window.__ARDENT__.getInstrumentation());
  report.performanceAssessment = assessPerformance(report.performance);
  await page.screenshot({ path: artifacts.finalScreenshot, type: 'png', fullPage: false });

  finalizeTraversal();
  validateRun();
} catch (error) {
  addFailure('harness-fatal', error instanceof Error ? error.message : String(error), {
    stack: error instanceof Error ? error.stack : null,
  });
} finally {
  if (activeKeys.length > 0 && page && !page.isClosed()) {
    try {
      for (const key of [...activeKeys].reverse()) await page.keyboard.up(key);
      activeKeys = [];
    } catch {
      // The original browser/page failure is recorded separately.
    }
  }

  if (page && !page.isClosed()) {
    try {
      if (!report.runtime.finalState && typeof benchmarkStartedAt === 'number') {
        const finalObservation = await readObservation(page, config.expectedVisibleChunks);
        observe(finalObservation, benchmarkElapsed(), 'failure-final');
        report.runtime.finalState = finalObservation.state;
      }
      if (!report.performance) report.performance = await page.evaluate(() => window.__ARDENT__?.getMetrics?.() ?? null);
      if (!report.instrumentation) {
        report.instrumentation = await page.evaluate(() => window.__ARDENT__?.getInstrumentation?.() ?? null);
      }
      await page.screenshot({ path: artifacts.finalScreenshot, type: 'png', fullPage: false });
    } catch {
      // A crashed page cannot supply final evidence; the crash/fatal record is authoritative.
    }
  }

  if (browser) await browser.close();
  closeMissingEpisode(benchmarkElapsed());
  finalizeTraversal();
  validateRun();
  report.status = report.failures.length === 0 ? 'passed' : 'failed';
  report.completedAt = new Date().toISOString();
  await writeFile(artifacts.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const summary = {
    status: report.status,
    report: report.artifacts.report,
    startScreenshot: report.artifacts.startScreenshot,
    finalScreenshot: report.artifacts.finalScreenshot,
    measuredDurationMs: report.runtime.measuredDurationMs,
    crossingDelta: report.traversal.crossingDelta,
    uniqueChunks: report.traversal.uniqueChunks.length,
    missingGroundEpisodes: report.streaming.missingGroundEpisodes.length,
    continuityErrors: report.streaming.continuityErrors.length,
    runtimeErrors: report.errors.console.length + report.errors.page.length + report.errors.crash.length,
    fps: report.performance?.fps ?? null,
    frameP95Ms: report.performance?.frameMs?.p95 ?? null,
    completedTransitionReceipts: report.instrumentation?.transitions?.completedCount ?? null,
    supersededTransitionReceipts: report.instrumentation?.transitions?.supersededCount ?? null,
    failures: report.failures.map(({ code, message }) => ({ code, message })),
  };
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  if (report.status !== 'passed') process.exitCode = 1;
}

function observe(observation, elapsedMs, phase) {
  report.runtime.pollCount += 1;
  const elapsed = round(elapsedMs);
  const { state, derivedMissingVisibleChunks, currentGroundLoaded } = observation;
  const player = state.player;
  const currentChunk = `${player.chunkX}:${player.chunkZ}`;
  uniqueChunks.add(currentChunk);
  if (!report.streaming.revisit.revisitedChunks.includes(currentChunk)
      && report.traversal.chunkChanges.some((change) => change.from === currentChunk)) {
    report.streaming.revisit.revisitedChunks.push(currentChunk);
  }
  updateBounds(bounds, player);

  const activeCount = state.world.activeChunks.length;
  report.streaming.minActiveChunks = report.streaming.minActiveChunks === null
    ? activeCount
    : Math.min(report.streaming.minActiveChunks, activeCount);
  report.streaming.maxActiveChunks = report.streaming.maxActiveChunks === null
    ? activeCount
    : Math.max(report.streaming.maxActiveChunks, activeCount);
  report.streaming.maxQueuedChunks = Math.max(
    report.streaming.maxQueuedChunks,
    state.world.queuedChunks.length,
  );

  if (lastObservation) {
    report.traversal.observedPathDistance += Math.hypot(
      player.worldX - lastObservation.state.player.worldX,
      player.worldZ - lastObservation.state.player.worldZ,
    );
    const previousChunk = `${lastObservation.state.player.chunkX}:${lastObservation.state.player.chunkZ}`;
    if (previousChunk !== currentChunk) {
      report.traversal.chunkChanges.push({
        atMs: elapsed,
        phase,
        from: previousChunk,
        to: currentChunk,
        player: compactPlayer(state),
        crossedBoundaries: state.world.crossedBoundaries,
        activeChunks: activeCount,
        queuedChunks: state.world.queuedChunks.length,
        derivedMissingVisibleChunks,
      });
    }
  }

  const missingReasons = [];
  if (derivedMissingVisibleChunks > 0) {
    missingReasons.push(`${derivedMissingVisibleChunks} of ${config.expectedVisibleChunks} visible chunks absent`);
  }
  if (!currentGroundLoaded) missingReasons.push(`player chunk ${currentChunk} absent from active chunks`);
  if (!isFiniteGround(player)) missingReasons.push(`invalid player ground height ${String(player.worldY)}`);
  updateMissingEpisode(elapsed, currentChunk, phase, missingReasons, observation);

  for (const continuityError of state.world.continuityFailures) {
    if (seenContinuityErrors.has(continuityError)) continue;
    seenContinuityErrors.add(continuityError);
    report.streaming.continuityErrors.push({ atMs: elapsed, phase, error: continuityError });
  }

  lastObservation = observation;
}

function updateMissingEpisode(elapsedMs, chunk, phase, reasons, observation) {
  if (reasons.length === 0) {
    closeMissingEpisode(elapsedMs);
    return;
  }

  const signature = reasons.join('|');
  if (missingEpisode?.signature === signature) {
    missingEpisode.endedAtMs = elapsedMs;
    missingEpisode.lastChunk = chunk;
    missingEpisode.maxDerivedMissingVisibleChunks = Math.max(
      missingEpisode.maxDerivedMissingVisibleChunks,
      observation.derivedMissingVisibleChunks,
    );
    return;
  }

  closeMissingEpisode(elapsedMs);
  missingEpisode = {
    signature,
    startedAtMs: elapsedMs,
    endedAtMs: elapsedMs,
    phase,
    firstChunk: chunk,
    lastChunk: chunk,
    reasons,
    maxDerivedMissingVisibleChunks: observation.derivedMissingVisibleChunks,
    activeChunks: observation.state.world.activeChunks.length,
    queuedChunks: observation.state.world.queuedChunks.length,
  };
  report.streaming.missingGroundEpisodes.push(missingEpisode);
}

function closeMissingEpisode(elapsedMs) {
  if (!missingEpisode) return;
  missingEpisode.endedAtMs = round(Math.max(missingEpisode.endedAtMs, elapsedMs));
  missingEpisode = null;
}

function finalizeTraversal() {
  report.traversal.observedPathDistance = round(report.traversal.observedPathDistance);
  report.traversal.uniqueChunks = [...uniqueChunks].sort(compareChunkKeys);
  report.traversal.worldBounds = bounds.worldX.min === Number.POSITIVE_INFINITY
    ? null
    : {
        x: { min: round(bounds.worldX.min), max: round(bounds.worldX.max) },
        z: { min: round(bounds.worldZ.min), max: round(bounds.worldZ.max) },
      };
  report.traversal.chunkBounds = bounds.chunkX.min === Number.POSITIVE_INFINITY
    ? null
    : {
        x: { min: bounds.chunkX.min, max: bounds.chunkX.max },
        z: { min: bounds.chunkZ.min, max: bounds.chunkZ.max },
      };

  const start = report.runtime.resetState;
  const final = report.runtime.finalState;
  if (!start || !final) return;
  report.traversal.startChunk = `${start.player.chunkX}:${start.player.chunkZ}`;
  report.traversal.finalChunk = `${final.player.chunkX}:${final.player.chunkZ}`;
  report.traversal.startCrossings = start.world.crossedBoundaries;
  report.traversal.finalCrossings = final.world.crossedBoundaries;
  report.traversal.crossingDelta = final.world.crossedBoundaries - start.world.crossedBoundaries;
}

function validateRun() {
  if (report.errors.console.length > 0) {
    addFailure('runtime-console-error', `${report.errors.console.length} console error(s) occurred`);
  }
  if (report.errors.page.length > 0) {
    addFailure('runtime-page-error', `${report.errors.page.length} uncaught page error(s) occurred`);
  }
  if (report.errors.crash.length > 0) {
    addFailure('runtime-page-crash', 'The browser page crashed during the run');
  }
  if (report.errors.request.length > 0) {
    addFailure('runtime-request-failure', `${report.errors.request.length} browser request(s) failed`);
  }
  if (report.streaming.continuityErrors.length > 0) {
    addFailure('world-continuity', `${report.streaming.continuityErrors.length} continuity error(s) reported`);
  }
  report.streaming.revisit.digestMismatches = report.streaming.continuityErrors
    .filter((entry) => entry.error.startsWith('digest:'));
  if (report.streaming.revisit.revisitedChunks.length === 0) {
    addFailure('missing-chunk-revisit', 'Representative traversal did not revisit a prior chunk');
  }
  if (report.streaming.missingGroundEpisodes.length > 0) {
    addFailure('missing-ground', `${report.streaming.missingGroundEpisodes.length} missing-ground episode(s) observed`);
  }

  const finalState = report.runtime.finalState;
  if (finalState?.mode && finalState.mode !== 'exploring') {
    addFailure('runtime-mode', `Final runtime mode was ${finalState.mode}, expected exploring`);
  }
  if (report.traversal.crossingDelta < 2) {
    addFailure(
      'insufficient-boundary-crossings',
      `Observed ${report.traversal.crossingDelta} boundary crossings; expected at least 2`,
    );
  }

  const chunkBounds = report.traversal.chunkBounds;
  if (chunkBounds) {
    const furthestChunk = Math.max(
      Math.abs(chunkBounds.x.min),
      Math.abs(chunkBounds.x.max),
      Math.abs(chunkBounds.z.min),
      Math.abs(chunkBounds.z.max),
    );
    if (furthestChunk > config.maxChunkRadius) {
      addFailure(
        'traversal-left-safe-interior',
        `Traversal reached chunk radius ${furthestChunk}; configured interior limit is ${config.maxChunkRadius}`,
      );
    }
  }

  if (report.runtime.viewport) {
    const viewport = report.runtime.viewport;
    if (
      viewport.innerWidth !== VIEWPORT.width
      || viewport.innerHeight !== VIEWPORT.height
      || viewport.devicePixelRatio !== 1
    ) {
      addFailure(
        'viewport-contract',
        `Expected 1600x900 at DPR 1, observed ${viewport.innerWidth}x${viewport.innerHeight} at DPR ${viewport.devicePixelRatio}`,
      );
    }
  }

  const gpuRenderer = report.browser.gpu?.renderer ?? '';
  if (!config.headless && /swiftshader|llvmpipe|software raster/i.test(gpuRenderer)) {
    addFailure('software-renderer', `Headed Chrome used a software renderer: ${gpuRenderer}`);
  }

  if (!report.performance?.timings?.collision) {
    addFailure('missing-collision-timing', 'PerfMonitor did not report collision timing samples');
  }
  if (!report.instrumentation) {
    addFailure('missing-instrumentation', 'Runtime did not expose the complete instrumentation snapshot');
  } else {
    const performance = report.instrumentation.performance;
    const streaming = report.instrumentation.streaming;
    const transitions = report.instrumentation.transitions;
    if (performance.renderer.points === undefined || performance.renderer.lines === undefined) {
      addFailure('renderer-ledger', 'Renderer point/line counters are missing');
    }
    if (performance.framesOver16_7Ms === undefined || performance.framesOver25Ms === undefined) {
      addFailure('frame-threshold-ledger', '16.7/25 ms frame thresholds are missing');
    }
    if (performance.collision.totalQueries <= 0) {
      addFailure('collision-ledger', 'Collision query counter did not advance');
    }
    if (streaming.desiredKeys.length === 0 || streaming.residentKeys.length === 0) {
      addFailure('streaming-ledger', 'Desired/resident coordinate ledgers are empty');
    }
    if (transitions?.status !== 'runtime-owned' || !Array.isArray(transitions.receipts)) {
      addFailure('transition-ledger', 'Runtime-owned chunk transition receipts are missing');
    } else {
      if (transitions.activeReceiptId !== null) {
        addFailure(
          'unsettled-transition-receipt',
          `Runtime ended with active transition receipt ${transitions.activeReceiptId}`,
        );
      }
      const completed = transitions.receipts.filter((receipt) => receipt.status === 'completed');
      const receiptsWithIssues = transitions.receipts.filter((receipt) => receipt.issues?.length > 0);
      if (completed.length < 2) {
        addFailure(
          'insufficient-completed-transition-receipts',
          `Runtime completed ${completed.length} stable transition receipt(s); expected at least 2`,
        );
      }
      if (receiptsWithIssues.length > 0) {
        addFailure(
          'transition-receipt-issues',
          `${receiptsWithIssues.length} runtime transition receipt(s) reported an integrity issue`,
          receiptsWithIssues.map((receipt) => ({ id: receipt.id, issues: receipt.issues })),
        );
      }
      for (const receipt of completed) {
        if (receipt.stableFrames < 30 || receipt.requiredStableFrames !== 30) {
          addFailure(
            'transition-stable-frame-contract',
            `${receipt.id} completed with ${receipt.stableFrames}/${receipt.requiredStableFrames} stable rendered frames`,
          );
        }
        if (receipt.prehistory?.status !== 'complete' || receipt.prehistory.coveredMs < 250) {
          addFailure(
            'transition-prehistory-contract',
            `${receipt.id} lacks a literal 250 ms pre-crossing render window`,
            receipt.prehistory ?? null,
          );
        }
        if (!['exact-samples', 'not-observed'].includes(receipt.workerBuild?.status)
            || !['exact-samples', 'not-observed'].includes(receipt.mainThreadCommit?.status)) {
          addFailure(
            'transition-timing-contract',
            `${receipt.id} lacks finalized worker-build or main-thread commit evidence`,
            { workerBuild: receipt.workerBuild, mainThreadCommit: receipt.mainThreadCommit },
          );
        }
        const targetDesiredKeys = receipt.target?.desiredKeys ?? [];
        const residentAtBinding = new Set(receipt.target?.residentKeysAtBinding ?? []);
        const expectedTimingKeys = targetDesiredKeys.filter((key) => !residentAtBinding.has(key));
        const workerSampleKeys = receipt.workerBuild?.samples?.map((sample) => sample.key) ?? [];
        const commitSampleKeys = receipt.mainThreadCommit?.samples?.map((sample) => sample.key) ?? [];
        const duplicateWorkerKeys = duplicateValues(workerSampleKeys);
        const duplicateCommitKeys = duplicateValues(commitSampleKeys);
        const invalidWorkerProvenance = (receipt.workerBuild?.samples ?? []).filter((sample) => (
          !['inherited-completed-before-binding', 'inherited-inflight', 'started-during-receipt'].includes(sample.provenance)
          || (sample.provenance === 'inherited-completed-before-binding') !== sample.builtBeforeBinding
        ));
        const invalidCommitProvenance = (receipt.mainThreadCommit?.samples ?? []).filter((sample) => (
          sample.provenance !== 'committed-during-receipt' || sample.builtBeforeBinding !== false
        ));
        const timingStatusInvalid = expectedTimingKeys.length > 0
          ? receipt.workerBuild.status !== 'exact-samples' || receipt.mainThreadCommit.status !== 'exact-samples'
          : receipt.workerBuild.status !== 'not-observed' || receipt.mainThreadCommit.status !== 'not-observed';
        if (timingStatusInvalid
              || receipt.workerBuild.sampleCount !== expectedTimingKeys.length
              || receipt.mainThreadCommit.sampleCount !== expectedTimingKeys.length
              || duplicateWorkerKeys.length > 0
              || duplicateCommitKeys.length > 0
              || invalidWorkerProvenance.length > 0
              || invalidCommitProvenance.length > 0
              || expectedTimingKeys.some((key) => !workerSampleKeys.includes(key))
              || expectedTimingKeys.some((key) => !commitSampleKeys.includes(key))
              || workerSampleKeys.some((key) => !expectedTimingKeys.includes(key))
              || commitSampleKeys.some((key) => !expectedTimingKeys.includes(key))
              || workerSampleKeys.some((key) => !commitSampleKeys.includes(key))
              || commitSampleKeys.some((key) => !workerSampleKeys.includes(key))) {
          addFailure(
            'transition-missing-resident-timing-contract',
            `${receipt.id} lacks one exact worker/commit timing pair per target desired chunk absent from residency at binding`,
            {
              expectedTimingKeys,
              duplicateWorkerKeys,
              duplicateCommitKeys,
              invalidWorkerProvenance,
              invalidCommitProvenance,
              target: receipt.target,
              workerBuild: receipt.workerBuild,
              mainThreadCommit: receipt.mainThreadCommit,
            },
          );
        }
        const frameWindow = receipt.frameWindow;
        if (frameWindow?.status !== 'completed'
            || frameWindow.frameSampleCount < 30
            || frameWindow.sampleCount < 29
            || frameWindow.preCrossingDurationMs < 250
            || frameWindow.crossingToCompletionMs === null
            || !Number.isFinite(frameWindow.intervalMs?.p95)
            || !Number.isFinite(frameWindow.intervalMs?.p99)
            || !Number.isFinite(frameWindow.intervalMs?.max)
            || frameWindow.framesOver16_7Ms === undefined
            || frameWindow.framesOver25Ms === undefined
            || frameWindow.framesOver33Ms === undefined
            || frameWindow.framesOver50Ms === undefined
            || !Array.isArray(frameWindow.samples)
            || frameWindow.samples.length !== frameWindow.frameSampleCount) {
          addFailure(
            'transition-frame-window-contract',
            `${receipt.id} lacks complete retained frame-window interval evidence`,
            frameWindow ?? null,
          );
        }
        if (receipt.landmarks?.status !== 'live-resident-owned-metadata'
            || receipt.landmarks.transformScope !== 'live-resident-owned-landmark-metadata'
            || receipt.landmarks.inspectedResidentChunks !== receipt.target?.desiredKeys?.length
            || !Array.isArray(receipt.landmarks.ids)
            || receipt.landmarks.duplicateCount !== 0
            || receipt.landmarks.transformMismatchCount !== 0) {
          addFailure(
            'transition-live-landmark-contract',
            `${receipt.id} lacks clean live resident landmark ownership evidence`,
            receipt.landmarks ?? null,
          );
        }
      }
      const revisitEqualities = completed.reduce(
        (total, receipt) => total + (receipt.digests?.revisitEqualityCount ?? 0),
        0,
      );
      if (revisitEqualities < 1) {
        addFailure(
          'missing-runtime-revisit-equality',
          'Completed runtime transition receipts did not verify any revisited chunk digest equality',
        );
      }
    }
  }
  if (!config.headless && report.performance) {
    if (report.performance.fps < 58) {
      addFailure('average-fps', `Average FPS ${report.performance.fps.toFixed(2)} is below the 58 FPS pass floor for the 60 FPS target`);
    }
    if (report.performance.frameMs.p95 > 20) {
      addFailure('frame-p95', `Frame p95 ${report.performance.frameMs.p95.toFixed(2)} ms exceeds 20 ms`);
    }
  }
}

function addFailure(code, message, details = null) {
  if (report.failures.some((failure) => failure.code === code)) return;
  report.failures.push({ code, message, details });
}

function installErrorListeners(targetPage, errors, elapsed) {
  targetPage.on('console', (message) => {
    if (message.type() !== 'error') return;
    errors.console.push({
      atMs: elapsed(),
      text: message.text(),
      location: message.location(),
    });
  });
  targetPage.on('pageerror', (error) => {
    errors.page.push({ atMs: elapsed(), message: error.message, stack: error.stack ?? null });
  });
  targetPage.on('crash', () => {
    errors.crash.push({ atMs: elapsed(), message: 'Page crashed' });
  });
  targetPage.on('requestfailed', (request) => {
    errors.request.push({
      atMs: elapsed(),
      url: request.url(),
      method: request.method(),
      failure: request.failure(),
    });
  });
}

async function readObservation(targetPage, expectedVisibleChunks) {
  return targetPage.evaluate(({ expected }) => {
    const state = JSON.parse(window.render_game_to_text());
    const currentChunk = `${state.player.chunkX}:${state.player.chunkZ}`;
    return {
      sampledAt: performance.now(),
      state,
      derivedMissingVisibleChunks: Math.max(0, expected - state.world.activeChunks.length),
      currentGroundLoaded: state.world.activeChunks.includes(currentChunk),
      documentVisibility: document.visibilityState,
      activeElement: document.activeElement?.tagName ?? null,
    };
  }, { expected: expectedVisibleChunks });
}

async function readGpuInfo(targetPage) {
  return targetPage.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const context = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl');
    if (!context) return { available: false, vendor: null, renderer: null, version: null };
    const extension = context.getExtension('WEBGL_debug_renderer_info');
    return {
      available: true,
      vendor: extension ? context.getParameter(extension.UNMASKED_VENDOR_WEBGL) : context.getParameter(context.VENDOR),
      renderer: extension ? context.getParameter(extension.UNMASKED_RENDERER_WEBGL) : context.getParameter(context.RENDERER),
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

function compactPlayer(state) {
  return {
    worldX: state.player.worldX,
    worldY: state.player.worldY,
    worldZ: state.player.worldZ,
    chunkX: state.player.chunkX,
    chunkZ: state.player.chunkZ,
  };
}

function chooseTraversalInput(player, origin, squareSideIndex) {
  const offsetX = player.worldX - origin.x;
  const offsetZ = player.worldZ - origin.z;
  if (Math.max(Math.abs(offsetX), Math.abs(offsetZ)) <= config.recenterWorldRadius) {
    return {
      purpose: 'square',
      keys: [SQUARE_DIRECTIONS[squareSideIndex % SQUARE_DIRECTIONS.length]],
    };
  }

  // Paired isometric controls resolve to one world axis. Recentring through the
  // same production input path prevents collision drift from walking a long
  // benchmark toward a finite edge without using debug teleports.
  if (Math.abs(offsetX) >= Math.abs(offsetZ)) {
    return {
      purpose: 'recenter',
      keys: offsetX > 0 ? ['KeyW', 'KeyA'] : ['KeyD', 'KeyS'],
    };
  }
  return {
    purpose: 'recenter',
    keys: offsetZ > 0 ? ['KeyW', 'KeyD'] : ['KeyA', 'KeyS'],
  };
}

function isFiniteGround(player) {
  return Number.isFinite(player.worldX)
    && Number.isFinite(player.worldY)
    && Number.isFinite(player.worldZ)
    && player.worldY > 0;
}

function assessPerformance(metrics) {
  if (!metrics) return null;
  return {
    targetFps: 60,
    averageFpsAtLeast58: metrics.fps >= 58,
    p95AtMost20Ms: metrics.frameMs.p95 <= 20,
    onePercentLowFps: metrics.onePercentLowFps,
    framesOver16_7Ms: metrics.framesOver16_7Ms,
    framesOver25Ms: metrics.framesOver25Ms,
    framesOver33Ms: metrics.framesOver33Ms,
    framesOver50Ms: metrics.framesOver50Ms,
    sampleCount: metrics.sampleCount,
    renderer: metrics.renderer,
    scene: metrics.scene,
    collision: metrics.timings.collision ?? null,
  };
}

function createBounds() {
  return {
    worldX: { min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY },
    worldZ: { min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY },
    chunkX: { min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY },
    chunkZ: { min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY },
  };
}

function updateBounds(target, player) {
  target.worldX.min = Math.min(target.worldX.min, player.worldX);
  target.worldX.max = Math.max(target.worldX.max, player.worldX);
  target.worldZ.min = Math.min(target.worldZ.min, player.worldZ);
  target.worldZ.max = Math.max(target.worldZ.max, player.worldZ);
  target.chunkX.min = Math.min(target.chunkX.min, player.chunkX);
  target.chunkX.max = Math.max(target.chunkX.max, player.chunkX);
  target.chunkZ.min = Math.min(target.chunkZ.min, player.chunkZ);
  target.chunkZ.max = Math.max(target.chunkZ.max, player.chunkZ);
}

function compareChunkKeys(left, right) {
  const [leftX, leftZ] = left.split(':').map(Number);
  const [rightX, rightZ] = right.split(':').map(Number);
  return leftX - rightX || leftZ - rightZ;
}

function duplicateValues(values) {
  const seen = new Set();
  const duplicates = new Set();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates].sort(compareChunkKeys);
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
      // Try the next system installation candidate.
    }
  }
  throw new Error(
    'Installed system Chrome was not found. Set ARDENT_CHROME_PATH to the Chrome executable.',
  );
}

function readPositiveInteger(name, fallback) {
  const value = process.env[name];
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new TypeError(`${name} must be a positive integer, received ${value}`);
  }
  return parsed;
}

function readNonNegativeInteger(name, fallback) {
  const value = process.env[name];
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new TypeError(`${name} must be a non-negative integer, received ${value}`);
  }
  return parsed;
}

function sanitizeLabel(value) {
  const sanitized = value.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!sanitized) throw new TypeError('ARDENT_RUN_LABEL must contain at least one letter or number');
  return sanitized;
}

function relativeToRepository(filePath) {
  return path.relative(process.cwd(), filePath) || '.';
}

function benchmarkElapsed() {
  return typeof benchmarkStartedAt === 'number' ? round(performance.now() - benchmarkStartedAt) : null;
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}
