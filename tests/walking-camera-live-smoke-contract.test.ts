// @ts-nocheck
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../scripts/walking-camera-live-smoke.mjs', import.meta.url), 'utf8');

test('walking-camera smoke uses two fresh production contexts at exact 1600x900 DPR1', () => {
  assert.match(source, /const VIEWPORT = Object\.freeze\(\{ width: 1600, height: 900 \}\)/);
  assert.match(source, /headless: false/);
  assert.match(source, /'--use-angle=metal'/);
  assert.match(source, /id: 'no-preference',[\s\S]*reducedMotion: 'no-preference'/);
  assert.match(source, /id: 'reduced',[\s\S]*reducedMotion: 'reduce'/);
  assert.match(source, /browser\.newContext\(\{[\s\S]*viewport: VIEWPORT,[\s\S]*deviceScaleFactor: 1,[\s\S]*reducedMotion/);
  assert.match(source, /context\.storageState\(\)/);
  assert.match(source, /initialStorage\.cookies\.length === 0 && initialStorage\.origins\.length === 0/);
  assert.match(source, /page\.locator\('#enter-btn'\)\.click\(\)/);
  assert.match(source, /page\.keyboard\.down\('KeyW'\)/);
  assert.match(source, /page\.keyboard\.up\('KeyW'\)/);
  assert.match(source, /page\.keyboard\.down\('KeyD'\)/);
  assert.match(source, /page\.keyboard\.up\('KeyD'\)/);
  assert.match(source, /page\.keyboard\.down\('KeyS'\)/);
  assert.match(source, /page\.keyboard\.up\('KeyS'\)/);
  assert.doesNotMatch(source, /__ARDENT__\.(?:teleport|startPlaying|runTraversal|resetMetrics)\s*\(/);
  assert.doesNotMatch(source, /window\.advanceTime\s*\(/);
  assert.doesNotMatch(source, /dispatchEvent\s*\(/);
});

test('walking-camera smoke proves the OS-seeded reduced-motion setting through passive truth', () => {
  assert.match(source, /window\.matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches/);
  assert.match(source, /document\.querySelector\('#reduce-camera-motion'\)/);
  assert.match(source, /reduceCameraMotionChecked: checkbox instanceof HTMLInputElement \? checkbox\.checked : null/);
  assert.match(source, /accessibilityLabel === 'Reduce camera motion'/);
  assert.match(source, /JSON\.parse\(window\.render_game_to_text\(\)\)/);
  assert.match(source, /truth\.textStateMode === expectedMode/);
  assert.match(source, /truth\.textStateAuthority === 'shared-player-camera-alpha'/);
});

test('walking-camera smoke proves shared alpha and sustained isometric NDC stability', () => {
  assert.match(source, /authority !== 'shared-player-camera-alpha'/);
  assert.match(source, /lerpPoint\(frame\.player\.previous, frame\.player\.current, frame\.alpha\)/);
  assert.match(source, /frame\.camera\.previousOffset/);
  assert.match(source, /frame\.camera\.renderedFocus/);
  assert.match(source, /validateSustainedMotion/);
  assert.match(source, /isometricLateralErrorPx: rangeX/);
  assert.match(source, /isometricWorldAxisError/);
  assert.match(source, /sawtoothReversals/);
  assert.match(source, /axialStepDeviationPx/);
  assert.match(source, /maximumAxialStepPx/);
  assert.match(source, /maximumScreenStepJerkPx/);
  assert.match(source, /SUSTAINED_PIXEL_TOLERANCE = 0\.75/);
});

test('walking-camera smoke rejects post-zero rebound, creep, and non-convergence', () => {
  assert.match(source, /observed less than 400 ms after zero velocity/);
  assert.match(source, /medianScreenPoint/);
  assert.match(source, /maximumDriftPx/);
  assert.match(source, /cumulativePostZeroTravelPx/);
  assert.match(source, /tailRangePx/);
  assert.match(source, /convergenceViolations/);
  assert.match(source, /current > SETTLED_PIXEL_TOLERANCE && current > previous \+ CONVERGENCE_ALLOWANCE_PX/);
  assert.match(source, /SETTLED_PIXEL_TOLERANCE = 0\.75/);
});

test('walking-camera smoke retains exact captures, Metal validation, and error arrays', () => {
  assert.match(source, /Page\.captureScreenshot/);
  assert.match(source, /captureBeyondViewport: false/);
  assert.match(source, /no-preference-01-walking-1600x900\.png/);
  assert.match(source, /reduced-01-walking-1600x900\.png/);
  assert.match(source, /\/metal\/i\.test\(String\(gpu\?\.renderer\)\)/);
  assert.match(source, /errors: \{ console: \[\], page: \[\], request: \[\] \}/);
  assert.match(source, /state\.presentation/);
});
