// @ts-nocheck -- Executable source contract for production receipt sampling.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/app/ArdentIsleApp.ts', import.meta.url), 'utf8');

test('archive-loop timing isolates plan and commit from intervening player and encounter work', () => {
  const planStart = source.indexOf('const archivePlanStartedAt = performance.now()');
  const plan = source.indexOf('this.currentArchivePlan = this.archiveController.plan({', planStart);
  const interactionEnd = source.indexOf(
    'const interactionQueryMilliseconds = performance.now() - archivePlanStartedAt',
    plan,
  );
  const playerUpdate = source.indexOf('this.actionSnapshot = this.action.update(', interactionEnd);
  const encounterCommit = source.indexOf('const encounterStep = this.encounterCoordinator.commit({', playerUpdate);
  const archiveCommitStart = source.indexOf('const archiveCommitStartedAt = performance.now()', encounterCommit);
  const archiveCommit = source.indexOf('const archiveStep = this.archiveController.commit({', archiveCommitStart);
  const archiveCommitEnd = source.indexOf(
    'const archiveCommitMilliseconds = performance.now() - archiveCommitStartedAt',
    archiveCommit,
  );
  const combined = source.indexOf(
    'const archiveLoopMilliseconds = interactionQueryMilliseconds',
    archiveCommitEnd,
  );

  assert.ok(
    planStart < plan
      && plan < interactionEnd
      && interactionEnd < playerUpdate
      && playerUpdate < encounterCommit
      && encounterCommit < archiveCommitStart
      && archiveCommitStart < archiveCommit
      && archiveCommit < archiveCommitEnd
      && archiveCommitEnd < combined,
  );
  assert.match(
    source.slice(combined, source.indexOf("this.perf.record('archiveLoopUpdate'", combined)),
    /interactionQueryMilliseconds\s*\+ archivePulseMilliseconds\s*\+ archiveCommitMilliseconds/,
  );
});

test('persistence flush precedes all new archive receipt samples and every declared runtime sample is wired', () => {
  const updateStart = source.indexOf('private update(fixedSeconds: number): void');
  const persistence = source.indexOf('? persistWorldState(this.stateStore)', updateStart);
  const presentation = source.indexOf('this.updateArchivePresentationEvents()', persistence);
  const measurement = source.indexOf('this.updateArchiveLoopReceiptMeasurements({', presentation);
  const updateEnd = source.indexOf('\n    const facingRadians', measurement);
  assert.ok(updateStart < persistence && persistence < presentation && presentation < measurement && measurement < updateEnd);

  const methodStart = source.indexOf('private updateArchiveLoopReceiptMeasurements(');
  const methodEnd = source.indexOf('\n  private updateTetherView()', methodStart);
  const method = source.slice(methodStart, methodEnd);
  for (const token of [
    "name: 'interactionQuery'",
    "name: 'archiveLoopUpdate'",
    "name: 'encounterUpdate'",
    "name: 'collision'",
    'evidence.worldTimingSamples.map',
    'this.archiveReceipts.recordResources({',
    "kind: 'persistence'",
    "kind: 'runtime'",
    'this.archiveOwnerReloadTracker.observe({',
    'this.archiveReceipts.recordOwnerReload({',
  ]) {
    assert.ok(method.includes(token), `missing archive receipt wiring: ${token}`);
  }
  assert.match(method, /this\.fixedUpdateIndex % 60 === 0/);

  const renderStart = source.indexOf('private render(alpha: number, nowMs: number): void');
  const renderSubmit = source.indexOf('this.renderer.render(this.scene, this.camera.camera)', renderStart);
  const archiveRenderTiming = source.indexOf("name: 'renderSubmit'", renderSubmit);
  const renderedFrame = source.indexOf('this.archiveReceipts.noteRenderedFrame({', archiveRenderTiming);
  assert.ok(
    renderStart < renderSubmit
      && renderSubmit < archiveRenderTiming
      && archiveRenderTiming < renderedFrame,
    'archive render timing must measure the real submit before the same rendered-frame evidence',
  );
});
