// @ts-nocheck -- Node 22 strips test types; this pins an executable harness source contract.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../scripts/grapple-benchmark.mjs', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('grapple benchmark is headed Apple-Metal at exact 1600x900 DPR1 for at least 120 seconds', () => {
  assert.equal(packageJson.scripts['benchmark:grapple'], 'node scripts/grapple-benchmark.mjs');
  assert.match(source, /const VIEWPORT = Object\.freeze\(\{ width: 1600, height: 900 \}\)/);
  assert.match(source, /const DEFAULT_DURATION_MS = 120_000/);
  assert.match(source, /headless: false/);
  assert.match(source, /deviceScaleFactor: 1/);
  assert.match(source, /'--use-gl=angle'/);
  assert.match(source, /'--use-angle=metal'/);
  assert.match(source, /!\/apple\/i\.test\(renderer\) \|\| !\/metal\/i\.test\(renderer\)/);
});

test('grapple benchmark drives only production keyboard actions from fresh spawn', () => {
  assert.match(source, /await browser\.newContext\(/);
  assert.match(source, /await followProductionRoute\(\)/);
  assert.match(source, /await page\.keyboard\.down\(key\)/);
  assert.match(source, /await page\.keyboard\.up\(key\)/);
  assert.doesNotMatch(source, /__ARDENT__\.teleport\s*\(/);
  assert.doesNotMatch(source, /__ARDENT__\.runTraversal\s*\(/);
  assert.doesNotMatch(source, /advanceTime\s*\(/);
  assert.doesNotMatch(source, /dispatchEvent\s*\(\s*new KeyboardEvent/);
  assert.match(source, /window\.__ARDENT__\.resetMetrics\(\)/);
});

test('grapple benchmark schedules exact bounded receipts and does not count overlapping prehistory', () => {
  assert.match(source, /const DEFAULT_SUCCESSFUL_PAIRS = 10/);
  assert.match(source, /expectedReceiptCount: 1 \+ config\.successfulPairs \* 2/);
  assert.match(source, /baselineReceiptIds/);
  assert.match(source, /unexpectedIds/);
  assert.match(source, /sample\.phase !== 'post-press'/);
  assert.match(source, /seenFrames\.has\(sample\.renderedFrame\)/);
  assert.match(source, /thresholdUse: 'reported-literally-but-excluded-from-action-threshold-aggregation'/);
  assert.match(source, /expectedOutcome: 'recovery'/);
  assert.match(source, /expectedOutcome: 'success'/);
  assert.match(source, /\(!success && !receipt\.inputSamples\.some/);
  assert.match(source, /production press edge missing or input source changed/);
  assert.match(source, /sample\.action\.state === 'Grounded'[\s\S]*distanceXZ\(sample\.player, plan\.expectedEnd\) <= 0\.5/);
});

test('grapple benchmark hard-gates exact receipt, integrity, performance, and architecture evidence', () => {
  for (const token of [
    'released-airborne',
    'sourceOwnershipMismatchCount',
    'definitionMismatchCount',
    'digestMismatchCount',
    'residencyMismatchCount',
    'targetQueryP95MsMaximum: 0.25',
    'grappleUpdateP95MsMaximum: 0.5',
    'grappleFramesOver25MsMaximum: 0',
    'drawCallsMaximum: 47',
    'trianglesMaximum: 16_500',
    'liveObjectsMaximum: 100',
    'uniqueMaterialsMaximum: 5',
    'GRAPPLE_TETHER_CAPACITY',
    'new InstancedMesh',
    'new GrappleTetherView',
  ]) assert.ok(source.includes(token), `missing contract token ${token}`);
  assert.match(source, /output', 'grapple-benchmark'/);
  assert.match(source, /finalRollingWindow/);
  assert.match(source, /fullMeasuredRun/);
});
