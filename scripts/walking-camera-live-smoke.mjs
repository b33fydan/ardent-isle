import { constants as fsConstants } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { chromium } from 'playwright';

const VIEWPORT = Object.freeze({ width: 1600, height: 900 });
const SAMPLE_TOLERANCE = 4e-6;
const SETTLED_PIXEL_TOLERANCE = 0.75;
const SUSTAINED_PIXEL_TOLERANCE = 0.75;
const CONVERGENCE_ALLOWANCE_PX = 0.2;
const url = requireLocalUrl();
const outputDirectory = path.resolve(process.cwd(), 'output', 'playwright', 'walking-camera');
const artifacts = Object.freeze({
  report: path.join(outputDirectory, 'report.json'),
  samples: path.join(outputDirectory, 'samples.json'),
  noPreferenceStart: path.join(outputDirectory, 'no-preference-00-start-1600x900.png'),
  noPreferenceWalking: path.join(outputDirectory, 'no-preference-01-walking-1600x900.png'),
  noPreferenceSettled: path.join(outputDirectory, 'no-preference-02-settled-1600x900.png'),
  reducedStart: path.join(outputDirectory, 'reduced-00-start-1600x900.png'),
  reducedWalking: path.join(outputDirectory, 'reduced-01-walking-1600x900.png'),
  reducedSettled: path.join(outputDirectory, 'reduced-02-settled-1600x900.png'),
});

await mkdir(outputDirectory, { recursive: true });
await Promise.all(Object.values(artifacts).map((file) => rm(file, { force: true })));

const report = {
  schemaVersion: 2,
  status: 'running',
  startedAt: new Date().toISOString(),
  completedAt: null,
  url,
  viewport: { ...VIEWPORT, deviceScaleFactor: 1 },
  browser: { version: null, executablePath: null, gpu: null },
  inputAuthority: 'fresh-context production UI entry plus Playwright keyboard down/up only',
  prohibitedActions: {
    debugGameplayCalls: 0,
    syntheticDomEvents: 0,
    syntheticTime: 0,
    directStateMutation: 0,
  },
  scenarios: [],
  interpolation: { checkedSamples: 0, failures: [] },
  sustainedMotion: [],
  stopWindows: [],
  settled: [],
  errors: { console: [], page: [], request: [] },
  failures: [],
  artifacts: Object.fromEntries(
    Object.entries(artifacts).map(([key, file]) => [key, path.relative(process.cwd(), file)]),
  ),
};

let browser;
let context;
let page;
let cdp;
const samples = [];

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
  await runScenario({
    id: 'no-preference',
    reducedMotion: 'no-preference',
    captures: {
      start: artifacts.noPreferenceStart,
      walking: artifacts.noPreferenceWalking,
      settled: artifacts.noPreferenceSettled,
    },
  });
  await runScenario({
    id: 'reduced',
    reducedMotion: 'reduce',
    captures: {
      start: artifacts.reducedStart,
      walking: artifacts.reducedWalking,
      settled: artifacts.reducedSettled,
    },
  });
  requireCondition(report.errors.console.length === 0, 'console errors were recorded');
  requireCondition(report.errors.page.length === 0, 'page errors were recorded');
  requireCondition(report.errors.request.length === 0, 'failed requests were recorded');
} catch (error) {
  addFailure('runtime', error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  await releaseProductionKeys();
  if (context) await context.close();
  if (browser) await browser.close();
  report.completedAt = new Date().toISOString();
  report.status = report.failures.length === 0 ? 'passed' : 'failed';
  await writeFile(artifacts.samples, `${JSON.stringify(samples, null, 2)}\n`, 'utf8');
  await writeFile(artifacts.report, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  process.stdout.write(`${JSON.stringify({
    status: report.status,
    report: report.artifacts.report,
    samples: samples.length,
    scenarios: report.scenarios,
    interpolation: report.interpolation,
    sustainedMotion: report.sustainedMotion,
    stopWindows: report.stopWindows,
    settled: report.settled,
    errors: report.errors,
    failures: report.failures,
  }, null, 2)}\n`);
  if (report.status !== 'passed') process.exitCode = 1;
}

async function runScenario({ id, reducedMotion, captures }) {
  context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    reducedMotion,
  });
  const initialStorage = await context.storageState();
  requireCondition(initialStorage.cookies.length === 0 && initialStorage.origins.length === 0,
    `${id} context was not fresh`);
  page = await context.newPage();
  cdp = await context.newCDPSession(page);
  installErrorListeners(id);
  await page.bringToFront();
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  requireCondition(response !== null && response.status() < 400,
    `${id} navigation returned ${response?.status()}`);
  await page.waitForFunction(() => {
    const button = document.querySelector('#enter-btn');
    const state = window.__ARDENT__?.getState();
    return button instanceof HTMLButtonElement
      && !button.disabled
      && typeof window.render_game_to_text === 'function'
      && state?.world.activeChunks.length === 25
      && state.world.queuedChunks.length === 0;
  }, null, { timeout: 60_000 });

  const expectedReducedMotion = reducedMotion === 'reduce';
  const introTruth = await readPassiveAccessibilityTruth();
  validatePassiveAccessibilityTruth(introTruth, expectedReducedMotion, 'intro', id);
  await page.locator('#enter-btn').click();
  await page.waitForFunction(
    () => JSON.parse(window.render_game_to_text()).mode === 'exploring',
    null,
    { timeout: 10_000 },
  );
  await page.waitForTimeout(500);
  const exploringTruth = await readPassiveAccessibilityTruth();
  validatePassiveAccessibilityTruth(exploringTruth, expectedReducedMotion, 'exploring', id);
  const gpu = await readGpuInfo();
  report.browser.gpu ??= gpu;
  validateViewport(await readViewport());
  requireCondition(/metal/i.test(String(gpu?.renderer)),
    `${id} expected Apple Metal renderer, observed ${JSON.stringify(gpu)}`);

  const scenario = {
    id,
    requestedReducedMotion: reducedMotion,
    freshStorage: true,
    accessibilityTruth: { intro: introTruth, exploring: exploringTruth },
    gpu,
    sequences: [],
  };
  report.scenarios.push(scenario);
  await capture(captures.start);
  samples.push(...await sampleFrames(id, 'idle-start', 240, scenario));

  await page.keyboard.down('KeyW');
  samples.push(...await sampleFrames(id, 'walk-cardinal-accelerate', 650, scenario));
  await capture(captures.walking);
  samples.push(...await sampleFrames(id, 'walk-cardinal-steady', 800, scenario));

  await page.keyboard.down('KeyD');
  samples.push(...await sampleFrames(id, 'walk-diagonal-direction-change', 320, scenario));
  await page.keyboard.up('KeyD');
  samples.push(...await sampleFrames(id, 'walk-cardinal-resume', 280, scenario));
  await page.keyboard.up('KeyW');
  samples.push(...await sampleFrames(id, 'release-settle', 950, scenario));

  await page.keyboard.down('KeyS');
  samples.push(...await sampleFrames(id, 'second-start-reverse', 520, scenario));
  await page.keyboard.up('KeyS');
  samples.push(...await sampleFrames(id, 'final-settle', 950, scenario));
  await capture(captures.settled);

  const scenarioSamples = samples.filter((sample) => sample.scenario === id);
  validateInterpolation(scenarioSamples);
  validateSequenceCoverage(scenarioSamples, id);
  validateSustainedMotion(
    scenarioSamples.filter((sample) => sample.label === 'walk-cardinal-steady'),
    id,
  );
  validateStopWindow(
    scenarioSamples.filter((sample) => sample.label === 'release-settle'),
    id,
    'release-settle',
  );
  validateStopWindow(
    scenarioSamples.filter((sample) => sample.label === 'final-settle'),
    id,
    'final-settle',
  );
  validateSettledWindow(
    scenarioSamples.filter((sample) => sample.label === 'final-settle'),
    id,
  );

  await releaseProductionKeys();
  await context.close();
  context = null;
  page = null;
  cdp = null;
}

async function readPassiveAccessibilityTruth() {
  return page.evaluate(() => {
    const checkbox = document.querySelector('#reduce-camera-motion');
    const label = checkbox?.closest('label');
    const textState = JSON.parse(window.render_game_to_text());
    return {
      mediaReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      reduceCameraMotionChecked: checkbox instanceof HTMLInputElement ? checkbox.checked : null,
      accessibilityLabel: label?.textContent?.trim() ?? null,
      textStateMode: textState.mode,
      textStateAuthority: textState.presentation?.authority ?? null,
    };
  });
}

function validatePassiveAccessibilityTruth(truth, expectedReducedMotion, expectedMode, id) {
  requireCondition(truth.mediaReducedMotion === expectedReducedMotion,
    `${id} matchMedia reduced-motion truth was ${truth.mediaReducedMotion}`);
  requireCondition(truth.reduceCameraMotionChecked === expectedReducedMotion,
    `${id} reduce-camera-motion control was ${truth.reduceCameraMotionChecked}`);
  requireCondition(truth.accessibilityLabel === 'Reduce camera motion',
    `${id} accessibility label was ${JSON.stringify(truth.accessibilityLabel)}`);
  requireCondition(truth.textStateMode === expectedMode,
    `${id} passive text mode was ${truth.textStateMode}, expected ${expectedMode}`);
  requireCondition(truth.textStateAuthority === 'shared-player-camera-alpha',
    `${id} passive presentation authority was ${truth.textStateAuthority}`);
}

async function sampleFrames(scenario, label, durationMs, scenarioReport) {
  const sequence = await page.evaluate(async ({ scenarioId, sampleLabel, milliseconds }) => {
    const output = [];
    const startedAt = performance.now();
    return new Promise((resolve) => {
      const sample = (timestamp) => {
        const state = window.__ARDENT__.getState();
        output.push({
          scenario: scenarioId,
          label: sampleLabel,
          atMs: timestamp - startedAt,
          speed: Math.hypot(state.player.velocityX, state.player.velocityZ),
          presentation: state.presentation,
        });
        if (timestamp - startedAt >= milliseconds) {
          resolve(output);
          return;
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
  }, { scenarioId: scenario, sampleLabel: label, milliseconds: durationMs });
  scenarioReport.sequences.push({ label, durationMs, samples: sequence.length });
  return sequence;
}

function validateInterpolation(records) {
  for (const record of records) {
    const frame = record.presentation;
    report.interpolation.checkedSamples += 1;
    if (frame.authority !== 'shared-player-camera-alpha') {
      report.interpolation.failures.push({
        scenario: record.scenario,
        label: record.label,
        reason: 'wrong-authority',
      });
      continue;
    }
    const renderedPlayer = lerpPoint(frame.player.previous, frame.player.current, frame.alpha);
    const renderedOffset = lerpPoint(
      frame.camera.previousOffset,
      frame.camera.currentOffset,
      frame.alpha,
    );
    const renderedFocus = addPoints(renderedPlayer, renderedOffset);
    for (const [name, actual, expected] of [
      ['player', frame.player.rendered, renderedPlayer],
      ['offset', frame.camera.presentedOffset, renderedOffset],
      ['focus', frame.camera.renderedFocus, renderedFocus],
    ]) {
      if (pointError(actual, expected) > SAMPLE_TOLERANCE) {
        report.interpolation.failures.push({
          scenario: record.scenario,
          label: record.label,
          fixedUpdate: frame.fixedUpdate,
          renderFrame: frame.renderFrame,
          name,
          actual,
          expected,
        });
      }
    }
  }
  requireCondition(report.interpolation.failures.length === 0,
    `${report.interpolation.failures.length} shared-alpha equations failed`);
}

function validateSequenceCoverage(records, scenario) {
  const labels = new Set(records.map((record) => record.label));
  for (const required of [
    'walk-cardinal-accelerate',
    'walk-cardinal-steady',
    'walk-diagonal-direction-change',
    'release-settle',
    'second-start-reverse',
    'final-settle',
  ]) {
    requireCondition(labels.has(required), `${scenario} missing sequence ${required}`);
  }
  const moving = records.filter((record) => record.speed >= 5.9);
  requireCondition(moving.length >= 30,
    `${scenario} sampled only ${moving.length} sustained-motion frames`);
  const invalidAlpha = records.filter((record) => (
    record.presentation.alpha < 0 || record.presentation.alpha > 1
  ));
  requireCondition(invalidAlpha.length === 0,
    `${scenario} had ${invalidAlpha.length} interpolation alphas out of range`);
}

function validateSustainedMotion(records, scenario) {
  const moving = records.filter((record) => record.speed >= 5.9);
  requireCondition(moving.length >= 30,
    `${scenario} had only ${moving.length} steady cardinal frames`);
  const stable = moving.slice(Math.floor(moving.length / 2));
  requireCondition(stable.length >= 15,
    `${scenario} had only ${stable.length} post-response sustained frames`);
  const screen = stable.map((record) => ({
    x: record.presentation.player.ndc.x * VIEWPORT.width * 0.5,
    y: record.presentation.player.ndc.y * VIEWPORT.height * 0.5,
    worldX: record.presentation.player.rendered.x,
    worldZ: record.presentation.player.rendered.z,
  }));
  const rangeX = valueRange(screen.map((point) => point.x));
  const rangeY = valueRange(screen.map((point) => point.y));
  const worldDeltaX = screen.at(-1).worldX - screen[0].worldX;
  const worldDeltaZ = screen.at(-1).worldZ - screen[0].worldZ;
  const isometricAxisError = Math.abs(worldDeltaX - worldDeltaZ);
  const steps = screen.slice(1).map((point, index) => ({
    x: point.x - screen[index].x,
    y: point.y - screen[index].y,
  }));
  const secondDifferences = steps.slice(1).map((step, index) => Math.hypot(
    step.x - steps[index].x,
    step.y - steps[index].y,
  ));
  const verticalSteps = steps.map((step) => step.y);
  const meanVerticalStep = mean(verticalSteps);
  const verticalStepDeviation = standardDeviation(verticalSteps, meanVerticalStep);
  const significantVerticalSteps = steps
    .map((step) => step.y)
    .filter((value) => Math.abs(value) > 0.05);
  const sawtoothReversals = significantVerticalSteps.slice(1).filter(
    (value, index) => value * significantVerticalSteps[index] < 0,
  ).length;
  const result = {
    scenario,
    frames: stable.length,
    playerScreenRangePx: { x: rangeX, y: rangeY },
    isometricLateralErrorPx: rangeX,
    isometricWorldAxisError: isometricAxisError,
    sawtoothReversals,
    meanAxialStepPx: meanVerticalStep,
    axialStepDeviationPx: verticalStepDeviation,
    maximumAxialStepPx: Math.max(...verticalSteps.map(Math.abs)),
    maximumScreenStepJerkPx: secondDifferences.length === 0 ? 0 : Math.max(...secondDifferences),
    tolerancePx: SUSTAINED_PIXEL_TOLERANCE,
  };
  report.sustainedMotion.push(result);
  requireCondition(isometricAxisError <= 0.01,
    `${scenario} cardinal input left the isometric ground axis by ${isometricAxisError.toFixed(4)} world units`);
  requireCondition(rangeX <= SUSTAINED_PIXEL_TOLERANCE,
    `${scenario} sustained isometric lateral error reached ${rangeX.toFixed(3)} px`);
  requireCondition(sawtoothReversals === 0,
    `${scenario} sustained player framing reversed direction ${sawtoothReversals} times`);
  requireCondition(result.maximumAxialStepPx <= 2,
    `${scenario} sustained axial screen step reached ${result.maximumAxialStepPx.toFixed(3)} px`);
  requireCondition(verticalStepDeviation <= 0.3,
    `${scenario} sustained axial step deviation reached ${verticalStepDeviation.toFixed(3)} px`);
  requireCondition(result.maximumScreenStepJerkPx <= SUSTAINED_PIXEL_TOLERANCE,
    `${scenario} sustained player framing jerk reached ${result.maximumScreenStepJerkPx.toFixed(3)} px`);
}

function validateSettledWindow(records, scenario) {
  const stable = records.slice(-Math.min(24, records.length));
  requireCondition(stable.length >= 12,
    `${scenario} sampled only ${stable.length} final settled frames`);
  requireCondition(stable.every((record) => record.speed === 0),
    `${scenario} final settled window retained player velocity`);
  const xs = stable.map((record) => record.presentation.player.ndc.x * VIEWPORT.width * 0.5);
  const ys = stable.map((record) => record.presentation.player.ndc.y * VIEWPORT.height * 0.5);
  const rangeX = valueRange(xs);
  const rangeY = valueRange(ys);
  report.settled.push({
    scenario,
    frames: stable.length,
    playerScreenRangePx: { x: rangeX, y: rangeY },
    tolerancePx: SETTLED_PIXEL_TOLERANCE,
  });
  requireCondition(rangeX <= SETTLED_PIXEL_TOLERANCE && rangeY <= SETTLED_PIXEL_TOLERANCE,
    `${scenario} settled framing drifted ${rangeX.toFixed(3)}x${rangeY.toFixed(3)} px`);
}

function validateStopWindow(records, scenario, label) {
  const zeroIndex = records.findIndex((record) => record.speed === 0);
  requireCondition(zeroIndex >= 0, `${scenario}/${label} never reached zero velocity`);
  const afterZeroRecords = records.slice(zeroIndex);
  requireCondition(afterZeroRecords.length >= 12,
    `${scenario}/${label} sampled only ${afterZeroRecords.length} post-zero frames`);
  requireCondition(afterZeroRecords.at(-1).atMs - afterZeroRecords[0].atMs >= 400,
    `${scenario}/${label} observed less than 400 ms after zero velocity`);
  const target = medianScreenPoint(afterZeroRecords.slice(-Math.min(12, afterZeroRecords.length)));
  const afterZero = afterZeroRecords.map((record) => ({
    atMs: record.atMs - afterZeroRecords[0].atMs,
    x: record.presentation.player.ndc.x * VIEWPORT.width * 0.5,
    y: record.presentation.player.ndc.y * VIEWPORT.height * 0.5,
  })).map((sample) => ({
    ...sample,
    driftPx: Math.hypot(sample.x - target.x, sample.y - target.y),
  }));
  const after150 = afterZero.find((sample) => sample.atMs >= 150) ?? afterZero.at(-1);
  const withinTwo = afterZero.find((sample) => sample.driftPx <= 2) ?? null;
  const convergenceViolations = [];
  for (let index = 1; index < afterZero.length; index += 1) {
    const previous = afterZero[index - 1].driftPx;
    const current = afterZero[index].driftPx;
    if (current > SETTLED_PIXEL_TOLERANCE && current > previous + CONVERGENCE_ALLOWANCE_PX) {
      convergenceViolations.push({ atMs: afterZero[index].atMs, previous, current });
    }
  }
  const cumulativeTravel = afterZero.slice(1).reduce((sum, sample, index) => (
    sum + Math.hypot(sample.x - afterZero[index].x, sample.y - afterZero[index].y)
  ), 0);
  const tail = afterZero.filter((sample) => sample.atMs >= 150);
  const tailRange = {
    x: valueRange(tail.map((sample) => sample.x)),
    y: valueRange(tail.map((sample) => sample.y)),
  };
  const result = {
    scenario,
    label,
    velocityZeroAtMs: records[zeroIndex].atMs,
    observedAfterZeroMs: afterZero.at(-1).atMs,
    driftAtZeroPx: afterZero[0].driftPx,
    maximumDriftPx: Math.max(...afterZero.map((sample) => sample.driftPx)),
    driftAfter150MsPx: after150.driftPx,
    withinTwoPixelsAtMs: withinTwo?.atMs ?? null,
    cumulativePostZeroTravelPx: cumulativeTravel,
    tailRangePx: tailRange,
    convergenceAllowancePx: CONVERGENCE_ALLOWANCE_PX,
    convergenceViolations,
  };
  report.stopWindows.push(result);
  requireCondition(result.maximumDriftPx <= 2,
    `${scenario}/${label} rebounded or crept ${result.maximumDriftPx.toFixed(3)} px after velocity zero`);
  requireCondition(after150.driftPx <= SETTLED_PIXEL_TOLERANCE,
    `${scenario}/${label} retained ${after150.driftPx.toFixed(3)} px drift 150 ms after velocity zero`);
  requireCondition(convergenceViolations.length === 0,
    `${scenario}/${label} had ${convergenceViolations.length} post-zero convergence rebounds`);
  requireCondition(tailRange.x <= SETTLED_PIXEL_TOLERANCE && tailRange.y <= SETTLED_PIXEL_TOLERANCE,
    `${scenario}/${label} post-zero tail crept ${tailRange.x.toFixed(3)}x${tailRange.y.toFixed(3)} px`);
  requireCondition(cumulativeTravel <= 2.5,
    `${scenario}/${label} accumulated ${cumulativeTravel.toFixed(3)} px post-zero travel`);
}

async function releaseProductionKeys() {
  if (!page || page.isClosed()) return;
  for (const key of ['KeyW', 'KeyD', 'KeyS']) {
    try {
      await page.keyboard.up(key);
    } catch {
      // Preserve the primary result.
    }
  }
}

async function capture(target) {
  const result = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false,
  });
  await writeFile(target, Buffer.from(result.data, 'base64'));
}

function installErrorListeners(scenario) {
  page.on('console', (message) => {
    if (message.type() === 'error') report.errors.console.push({ scenario, message: message.text() });
  });
  page.on('pageerror', (error) => report.errors.page.push({ scenario, message: String(error) }));
  page.on('requestfailed', (request) => report.errors.request.push({
    scenario,
    url: request.url(),
    error: request.failure()?.errorText ?? 'unknown',
  }));
}

async function readGpuInfo() {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl');
    if (!gl) return { available: false, vendor: null, renderer: null };
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      available: true,
      vendor: extension ? gl.getParameter(extension.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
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

function validateViewport(viewport) {
  requireCondition(viewport.innerWidth === VIEWPORT.width
      && viewport.innerHeight === VIEWPORT.height
      && viewport.devicePixelRatio === 1
      && viewport.canvasWidth === VIEWPORT.width
      && viewport.canvasHeight === VIEWPORT.height,
  `expected exact 1600x900 CSS/canvas at DPR1, observed ${JSON.stringify(viewport)}`);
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
  if (!value) throw new Error('ARDENT_URL is required for walking-camera acceptance');
  const parsed = new URL(value);
  if (!['127.0.0.1', 'localhost'].includes(parsed.hostname)) {
    throw new Error(`ARDENT_URL must point to local Vite, received ${parsed.origin}`);
  }
  return parsed.href;
}

function lerpPoint(previous, current, alpha) {
  return {
    x: previous.x + (current.x - previous.x) * alpha,
    y: previous.y + (current.y - previous.y) * alpha,
    z: previous.z + (current.z - previous.z) * alpha,
  };
}

function addPoints(left, right) {
  return { x: left.x + right.x, y: left.y + right.y, z: left.z + right.z };
}

function pointError(left, right) {
  return Math.max(
    Math.abs(left.x - right.x),
    Math.abs(left.y - right.y),
    Math.abs(left.z - right.z),
  );
}

function valueRange(values) {
  return values.length === 0 ? 0 : Math.max(...values) - Math.min(...values);
}

function medianScreenPoint(records) {
  const xs = records
    .map((record) => record.presentation.player.ndc.x * VIEWPORT.width * 0.5)
    .sort((left, right) => left - right);
  const ys = records
    .map((record) => record.presentation.player.ndc.y * VIEWPORT.height * 0.5)
    .sort((left, right) => left - right);
  return { x: median(xs), y: median(ys) };
}

function median(values) {
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 0
    ? (values[middle - 1] + values[middle]) * 0.5
    : values[middle];
}

function mean(values) {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values, average = mean(values)) {
  if (values.length === 0) return 0;
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function addFailure(code, message) {
  report.failures.push({ code, message });
}
