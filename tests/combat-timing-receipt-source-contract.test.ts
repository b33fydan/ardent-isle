// @ts-nocheck -- Executable source contract for the production fixed-step wiring.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../src/app/ArdentIsleApp.ts', import.meta.url), 'utf8');
const ledgerSource = readFileSync(new URL('../src/perf/CombatReceiptLedger.ts', import.meta.url), 'utf8');

test('encounterUpdate is the sum of plan and commit work, excluding player action work', () => {
  const planStart = appSource.indexOf('const encounterPlanStartedAt = performance.now()');
  const plan = appSource.indexOf('const encounterPlan = this.encounterCoordinator.plan({', planStart);
  const planEnd = appSource.indexOf(
    'const encounterPlanMilliseconds = performance.now() - encounterPlanStartedAt',
    plan,
  );
  const actionStart = appSource.indexOf('const actionStartedAt = performance.now()', planEnd);
  const actionUpdate = appSource.indexOf('this.actionSnapshot = this.action.update(', actionStart);
  const commitStart = appSource.indexOf('const encounterCommitStartedAt = performance.now()', actionUpdate);
  const commit = appSource.indexOf('const encounterStep = this.encounterCoordinator.commit({', commitStart);
  const commitEnd = appSource.indexOf(
    'const encounterCommitMilliseconds = performance.now() - encounterCommitStartedAt',
    commit,
  );
  const combined = appSource.indexOf(
    'const encounterMilliseconds = encounterPlanMilliseconds + encounterCommitMilliseconds',
    commitEnd,
  );
  const perfRecord = appSource.indexOf(
    "this.perf.record('encounterUpdate', encounterMilliseconds)",
    combined,
  );

  assert.ok(
    planStart < plan
      && plan < planEnd
      && planEnd < actionStart
      && actionStart < actionUpdate
      && actionUpdate < commitStart
      && commitStart < commit
      && commit < commitEnd
      && commitEnd < combined
      && combined < perfRecord,
    'the two encounter phases must be measured independently around the intervening PAC update',
  );
  assert.doesNotMatch(
    appSource.slice(planStart, perfRecord),
    /encounterStartedAt/,
    'one wall timer around plan -> PAC -> commit would incorrectly charge player action to encounterUpdate',
  );
});

test('post-defeat reload wiring retains only one-shot worker/commit timing evidence', () => {
  for (const token of [
    'this.updateCombatReloadEvidence(residentIntegrity, nowMs, evidence.worldTimingSamples)',
    'this.combatReceipts.recordPostOutcomeStreamTimings(receiptId, {',
    'timingSamples: worldTimingSamples',
    'recordPostOutcomeStreamTimings(',
    'this.requireDefeatedOutcomeReceipt(receiptId)',
    'source.name !== "workerBuild" && source.name !== "mainThreadCommit"',
    'COMBAT_RECEIPT_TIMING_SAMPLE_CAPACITY',
  ]) {
    assert.ok(appSource.includes(token) || ledgerSource.includes(token), `missing source contract token: ${token}`);
  }

  const postOutcomeMethod = ledgerSource.slice(
    ledgerSource.indexOf('recordPostOutcomeStreamTimings('),
    ledgerSource.indexOf('/** Pins one receipt', ledgerSource.indexOf('recordPostOutcomeStreamTimings(')),
  );
  assert.doesNotMatch(postOutcomeMethod, /receipt\.status\s*=/);
  assert.doesNotMatch(postOutcomeMethod, /receipt\.outcome\.[A-Za-z]+\s*=/);
  assert.doesNotMatch(postOutcomeMethod, /receipt\.fixedUpdates\.[A-Za-z]+\s*=/);
  assert.doesNotMatch(postOutcomeMethod, /receipt\.timestamps\.[A-Za-z]+\s*=/);
  assert.doesNotMatch(postOutcomeMethod, /noteRenderedFrame|renderSubmit|collision/);
});
