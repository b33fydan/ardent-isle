// @ts-nocheck -- Executable source contract for the production fixed-update wiring.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/app/ArdentIsleApp.ts', import.meta.url), 'utf8');

test('durable Archive truth flushes once before presentation and receipt consumers', () => {
  const updateStart = source.indexOf('private update(fixedSeconds: number): void');
  const coordinatorPlan = source.indexOf('const encounterPlan = this.encounterCoordinator.plan({', updateStart);
  const archivePlan = source.indexOf('this.currentArchivePlan = this.archiveController.plan({', coordinatorPlan);
  const playerCommit = source.indexOf('this.actionSnapshot = this.action.update(', archivePlan);
  const encounterCommit = source.indexOf('const encounterStep = this.encounterCoordinator.commit({', playerCommit);
  const archiveCommit = source.indexOf('const archiveStep = this.archiveController.commit({', encounterCommit);
  const archiveWrite = source.indexOf('writeArchiveFirstNightPersistentState(', archiveCommit);
  const persistenceDecision = source.indexOf(
    'const persistenceIssue = shouldPersistWorldState',
    archiveWrite,
  );
  const flush = source.indexOf('? persistWorldState(this.stateStore)', persistenceDecision);
  const archivePresentation = source.indexOf('this.updateArchivePresentationEvents()', flush);
  const combatReceipt = source.indexOf('this.updateCombatEncounterReceipt(', archivePresentation);
  const updateEnd = source.indexOf('\n    const facingRadians', combatReceipt);

  assert.ok(
    updateStart < coordinatorPlan
      && coordinatorPlan < archivePlan
      && archivePlan < playerCommit
      && playerCommit < encounterCommit
      && encounterCommit < archiveCommit
      && archiveCommit < archiveWrite
      && archiveWrite < persistenceDecision
      && persistenceDecision < flush
      && flush < archivePresentation
      && archivePresentation < combatReceipt
      && combatReceipt < updateEnd,
    'fixed-update authority must close and flush before presentation or receipt work',
  );
  assert.equal(
    source.slice(updateStart, updateEnd).match(/persistWorldState\(this\.stateStore\)/g)?.length,
    1,
    'a durable fixed update performs at most one browser-storage flush',
  );
});
