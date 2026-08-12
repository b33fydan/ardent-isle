// @ts-nocheck -- Node 22 strips test types; this pins an executable harness source contract.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../scripts/slice2a-semantic-acceptance.mjs', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('semantic acceptance is fresh headed system Chrome at exact 1600x900 DPR1', () => {
  assert.equal(packageJson.scripts['acceptance:grapple'], 'node scripts/slice2a-semantic-acceptance.mjs');
  assert.match(source, /const VIEWPORT = Object\.freeze\(\{ width: 1600, height: 900 \}\)/);
  assert.match(source, /headless: false/);
  assert.match(source, /await browser\.newContext\(\{/);
  assert.match(source, /deviceScaleFactor: 1/);
  assert.match(source, /freshContext: true/);
  assert.match(source, /output', 'playwright', 'slice2a-semantic-acceptance'/);
});

test('semantic acceptance uses UI toggle, UI entry, production keys, and an honest focus probe', () => {
  for (const token of [
    "page.locator('#toggle-grapple')",
    "page.locator('.accessibility-panel > summary').click()",
    "page.locator('#enter-btn').click()",
    'await followProductionRoute()',
    'await navigateProductionPoints(',
    "await page.keyboard.down(key)",
    "await page.keyboard.up(key)",
    "import { execFile } from 'node:child_process'",
    "execFileAsync('/usr/bin/osascript'",
    "tell application \"Finder\" to activate",
    "tell application \"Google Chrome\" to activate",
    'focusLoss = await transferFocusFromChrome()',
    "await transferFocusToChrome()",
    "waitForDocumentFocus(false, 'Finder application focus takeover')",
    "waitForDocumentFocus(true, 'Google Chrome game focus restoration')",
    "method: 'macos-application-focus'",
    "reason: 'automated-chrome-retains-document-focus'",
    'document.hasFocus()',
    'EXPECTED_SPACE_PRESS_COUNT = 8',
    'EXPECTED_RECEIPT_COUNT = 5',
  ]) assert.ok(source.includes(token), `missing production schedule token ${token}`);
  assert.doesNotMatch(source, /auxiliaryPage/);
  assert.doesNotMatch(source, /dispatchEvent\s*\(\s*new Event\s*\(\s*['"]blur/);
  assert.doesNotMatch(source, /dispatchEvent\s*\(\s*new KeyboardEvent/);
  assert.doesNotMatch(source, /newCDPSession|Input\.dispatch|Target\.activateTarget/);
});

test('native focus proof is explicitly blocked rather than emulated when Chrome retains focus', () => {
  assert.match(source, /process\.platform === 'darwin'/);
  assert.match(source, /status: 'blocked'/);
  assert.match(source, /reason: `macos-application-focus-unavailable-on-\$\{process\.platform\}`/);
  assert.match(source, /throw new Error\(`macos-application-focus is blocked on \$\{process\.platform\}`\)/);
  assert.match(source, /async function runBlockedBlurProbe\(\)/);
  assert.match(source, /receiptIdsBefore = receiptIdSet\(await readGrappleLedger\(\)\)/);
  assert.match(source, /sameStringSet\(\[\.\.\.receiptIdsBefore\], \[\.\.\.receiptIdsAfter\]\)/);
  assert.match(source, /scenario\.status = 'blocked'/);
  assert.match(source, /scenario\.receiptId = null|receiptId: null/);
  assert.match(source, /actualFocusLoss: observedAfterAttempt\.hasFocus === false/);
  assert.match(source, /actualFocusGain: restoredFocus\.game\.hasFocus === true/);
});

test('semantic acceptance calls only read-only Ardent APIs and never synthetic time', () => {
  const ardentCalls = [...source.matchAll(/__ARDENT__\.([A-Za-z]+)\s*\(/g)]
    .map((match) => match[1]);
  assert.deepEqual([...new Set(ardentCalls)].sort(), ['getInstrumentation', 'getState']);
  assert.doesNotMatch(source, /window\.advanceTime\s*\(/);
  assert.doesNotMatch(source, /__ARDENT__\.(?:teleport|startPlaying|runTraversal|resetMetrics)\s*\(/);
  assert.doesNotMatch(source, /__ARDENT__\.[A-Za-z]+\s*=/);
});

test('semantic schedule pins failure truth and one-press toggle receipt semantics', () => {
  for (const token of [
    "runScenario('no-candidate'",
    "reason: 'no-candidate'",
    "runScenario('released-before-latch'",
    "reason: 'released-before-latch'",
    'await runBlockedBlurProbe()',
    "runScenario('toggle-outbound-one-press'",
    "runScenario('authored-occlusion-witness'",
    "reason: 'occluded'",
    "runScenario('toggle-return-one-press'",
    "!receipt.inputSamples.some((sample) => sample.released)",
    "allowedInputSources: ['keyboard']",
    "['seeking', 'fire', 'latch', 'pull', 'release', 'landing']",
  ]) assert.ok(source.includes(token), `missing receipt contract token ${token}`);
  assert.match(source, /\['Seeking', 'Firing', 'Pulling'\]\.includes\(sample\.action\.state\)/);
  assert.match(source, /distanceXZ\(sample\.player, expectedEnd\) <= 0\.45/);
});

test('the serializable Crown witness is exercised through adaptive production keys', () => {
  for (const token of [
    "id: 'retrieval-span:occlusion-witness'",
    "stance: Object.freeze({ x: -25.5, y: 8, z: -20.5 })",
    "aimWorld: Object.freeze({ x: -1.5, z: 0.5 })",
    "blockerCell: Object.freeze({ x: -27, y: 10, z: -21 })",
    'const direction = chooseProductionDirection(dx, dz)',
    'await holdKeys(direction.keys, pulseMs',
    "consideredFar.rejectionReasons[0] === 'occluded'",
    "report.coverage.authoredObstruction.status = 'passed'",
    "report.coverage.authoredObstruction.receiptId = receipt.id",
    'OCCLUSION_RETURN_WAYPOINTS',
  ]) assert.ok(source.includes(token), `missing authored occlusion token ${token}`);
});

test('hardware and native blur closure gates remain honest while obstruction must pass', () => {
  assert.match(source, /status: 'blocked',\n\s+reason: 'physical-controller-absent'/);
  assert.match(source, /syntheticEvidenceAccepted: false/);
  assert.match(source, /report\.scenarios\.length !== 6/);
  assert.match(source, /runnableScenarios\.length !== 5/);
  assert.match(source, /blurScenario\?\.status !== 'blocked'/);
  assert.match(source, /report\.coverage\.authoredObstruction\.status !== 'passed'/);
  assert.match(source, /sliceClosureStatus: 'blocked'/);
});
