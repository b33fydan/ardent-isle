// @ts-nocheck -- Executable regression for the production Archive receipt opening path.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/app/ArdentIsleApp.ts', import.meta.url), 'utf8');

test('a durable current available Ember opens the page-session receipt exactly once', () => {
  const methodStart = source.indexOf('private openArchiveReceiptForAvailableWardEmber(');
  const methodEnd = source.indexOf('\n  private updateArchiveLoopReceiptMeasurements(', methodStart);
  const method = source.slice(methodStart, methodEnd);
  for (const token of [
    "this.archiveReceipts.getStatus() !== 'idle'",
    "this.archiveSnapshot.resourceState !== 'available'",
    'const facts = this.getLiveArchiveFactEvidence()',
    'evidence.definition === null || issues.length > 0',
    'this.archiveReceipts.beginAtWardEmberReveal({',
    'fixedUpdate: this.fixedUpdateIndex',
    'valid: true',
    "stage: 'reveal'",
  ]) {
    assert.ok(method.includes(token), `missing current-available receipt guard: ${token}`);
  }
  assert.equal(method.match(/beginAtWardEmberReveal\(/g)?.length, 1);
});

test('current-state opening runs before event consumers and terminal states cannot reopen it', () => {
  const presentationStart = source.indexOf('private updateArchivePresentationEvents(): void');
  const currentStateOpen = source.indexOf(
    'this.openArchiveReceiptForAvailableWardEmber(nowMs, stateDigest)',
    presentationStart,
  );
  const eventLoop = source.indexOf('for (const event of this.archiveEvents)', presentationStart);
  assert.ok(presentationStart < currentStateOpen && currentStateOpen < eventLoop);

  const methodStart = source.indexOf('private openArchiveReceiptForAvailableWardEmber(');
  const methodEnd = source.indexOf('\n  private updateArchiveLoopReceiptMeasurements(', methodStart);
  const method = source.slice(methodStart, methodEnd);
  assert.doesNotMatch(method, /resourceState\s*!==\s*'(?:carried|spent)'/);
  assert.doesNotMatch(method, /event\.type|event\.from|event\.to/);
});

test('initial current-state opening is sampled as the receipt-open update', () => {
  const updateStart = source.indexOf('private update(fixedSeconds: number): void');
  const before = source.indexOf(
    'const archiveReceiptStatusBeforePresentation = this.archiveReceipts.getStatus()',
    updateStart,
  );
  const presentation = source.indexOf('this.updateArchivePresentationEvents()', before);
  const opened = source.indexOf(
    "const archiveReceiptOpenedThisUpdate = archiveReceiptStatusBeforePresentation === 'idle'",
    presentation,
  );
  const measurements = source.indexOf('this.updateArchiveLoopReceiptMeasurements({', opened);
  assert.ok(updateStart < before && before < presentation && presentation < opened && opened < measurements);
  assert.doesNotMatch(
    source.slice(updateStart, measurements),
    /const archiveRevealThisUpdate =/,
  );
});
