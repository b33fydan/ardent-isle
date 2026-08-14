// @ts-nocheck -- This executable source contract pins the browser acceptance surface.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/debug/DebugApi.ts', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../src/app/ArdentIsleApp.ts', import.meta.url), 'utf8');

test('Slice 2B instrumentation exposes the runtime-owned combat ledger and measured timings', () => {
  for (const token of [
    'combat: CombatReceiptLedgerSnapshot;',
    "readonly status: 'measured' | 'pending';",
    "readonly targetQuery: PerfSnapshot['timings'][string] | null;",
    "readonly grappleUpdate: PerfSnapshot['timings'][string] | null;",
    "readonly actionUpdate: PerfSnapshot['timings'][string] | null;",
    "readonly encounterUpdate: PerfSnapshot['timings'][string] | null;",
    "CombatReceiptLedgerSnapshot['gates']['frameP95Ms']",
    "CombatReceiptLedgerSnapshot['gates']['targetQueryP95Ms']",
    "CombatReceiptLedgerSnapshot['gates']['grappleUpdateP95Ms']",
    "CombatReceiptLedgerSnapshot['gates']['encounterUpdateP95Ms']",
    "CombatReceiptLedgerSnapshot['gates']['actionFrameMaximumMs']",
  ]) assert.ok(source.includes(token), `missing combat instrumentation token ${token}`);

  assert.ok(source.includes(
    'getCombatCoordination(receiptId: string): CombatReceiptCoordinationSnapshot;',
  ), 'missing compact combat coordination API');
  assert.ok(appSource.includes(
    'getCombatCoordination: (receiptId) => this.combatReceipts.getCoordination(receiptId)',
  ), 'App must forward compact coordination without rebuilding the full ledger');
});

test('Slice 2B text state carries required player, input, target, and encounter truth', () => {
  for (const token of [
    "health: PlayerActionSnapshot['health'];",
    "maxHealth: PlayerActionSnapshot['maxHealth'];",
    "primaryInput: PlayerInputSnapshot['primary'];",
    "dodgeInput: PlayerInputSnapshot['dodge'];",
    "selectedTargetKind: 'fixed-anchor' | 'fixed-combat-socket' | null;",
    'selectedTargetId: string | null;',
    'selectedTargetDigest: string | null;',
    "lockedTargetKind: PlayerActionSnapshot['lockedTargetKind'];",
    "lockedTargetDigest: PlayerActionSnapshot['lockedTargetDigest'];",
    "combatPhaseUpdate: PlayerActionSnapshot['combatPhaseUpdate'];",
    'resident: boolean;',
    "encounterId: GroundedEncounterSnapshot['encounterId'];",
    "enemyId: GroundedEncounterSnapshot['enemy']['id'];",
    "phase: GroundedEncounterSnapshot['enemy']['phase'];",
    "phaseUpdate: GroundedEncounterSnapshot['enemy']['phaseUpdate'];",
    "enemyPosition: GroundedEncounterSnapshot['enemy']['position'];",
    "enemyFacing: GroundedEncounterSnapshot['enemy']['facing'];",
    "enemyHealth: GroundedEncounterSnapshot['enemy']['health'];",
    "enemyMaxHealth: GroundedEncounterSnapshot['enemy']['maxHealth'];",
    "enemyDefeated: GroundedEncounterSnapshot['enemy']['defeated'];",
    "enemyAttackSequenceId: GroundedEncounterSnapshot['enemy']['attackSequenceId'];",
    "playerAttackSequenceId: PlayerActionSnapshot['attackSequenceId'];",
    "playerAttackStepIndex: PlayerActionSnapshot['attackStepIndex'];",
    "playerAttackChainQueued: PlayerActionSnapshot['attackChainQueued'];",
    "dodgeInvulnerable: PlayerActionSnapshot['dodgeInvulnerable'];",
    'playerAttackHitVolume: DirectionalHitVolume | null;',
    'enemyAttackHitVolume: DirectionalHitVolume | null;',
    'wardWindow:',
    "socketEligible: PlayerActionSnapshot['combatSelection']['eligible'];",
    "socketId: PlayerActionSnapshot['combatSelection']['targetId'];",
    "socketDigest: PlayerActionSnapshot['combatSelection']['targetDigest'];",
    "hitstopRemainingUpdates: GroundedEncounterSnapshot['hitstopRemainingUpdates'];",
    "persistenceStatus: GroundedEncounterSnapshot['persistence']['status'];",
    "stateDigest: GroundedEncounterSnapshot['stateDigest'];",
    'lastEvent: CombatEvent | null;',
  ]) assert.ok(source.includes(token), `missing combat text-state token ${token}`);

  for (const field of [
    'health',
    'maxHealth',
    'primaryInput',
    'dodgeInput',
    'selectedTargetKind',
    'selectedTargetId',
    'selectedTargetDigest',
    'lockedTargetKind',
    'lockedTargetDigest',
    'combatPhaseUpdate',
    'resident',
    'encounterId',
    'enemyId',
    'phase',
    'phaseUpdate',
    'enemyPosition',
    'enemyFacing',
    'enemyHealth',
    'enemyMaxHealth',
    'enemyDefeated',
    'enemyAttackSequenceId',
    'playerAttackSequenceId',
    'playerAttackStepIndex',
    'playerAttackChainQueued',
    'dodgeInvulnerable',
    'playerAttackHitVolume',
    'enemyAttackHitVolume',
    'wardWindow',
    'socketEligible',
    'socketId',
    'socketDigest',
    'hitstopRemainingUpdates',
    'persistenceStatus',
    'stateDigest',
    'lastEvent',
  ]) assert.doesNotMatch(source, new RegExp(`\\b${field}\\?:`), `${field} must be required`);
});

test('the debug surface stays JSON-safe and serializes only plain combat truth', () => {
  assert.match(source, /window\.render_game_to_text = \(\) => JSON\.stringify\(api\.getState\(\)\)/);
  assert.doesNotMatch(source, /\b(?:Vector[23]|Map|Set|Object3D)\b/);
});

test('App aligns ward presentation/debug truth and samples only measured runtime work', () => {
  for (const token of [
    'this.world.consumeRuntimeTimingSamples()',
    "this.perf.record('actionUpdate', actionMilliseconds)",
    "this.perf.record('grappleUpdate', actionMilliseconds)",
    "this.perf.record('renderSubmit', renderSubmitMilliseconds)",
    'targetQueryMilliseconds: [...this.currentTargetQueryMilliseconds]',
    'this.combatPresentation.combatSocket',
    'this.combatPresentation.enemy',
    'const enemyAttackHitVolume = this.combatPresentation.enemyAttackHitVolume',
    'const wardWindow = this.combatPresentation.wardWindow',
    'const grappleFrame = this.grapplePresentationFrames.resolve(',
    'tetherPhase: grappleFrame.tetherPhase',
    'resolveEnemyDamagedCameraImpulse(',
    'this.outgoingCombatCameraImpulseUpdates = outgoingImpulse.updates',
    'selectedTargetKind: presentedTarget?.kind ?? null',
    'selectedTargetId: presentedTarget?.id ?? null',
    'selectedTargetDigest: presentedTarget?.digest ?? null',
    'eligible: presentedTarget !== null',
    'combatPhaseUpdate: this.actionSnapshot.combatPhaseUpdate',
    'socketEligible: actionableCombatSocket !== null',
    'if (combatCamera)',
    'this.combatInterruptLatchUpdates = COMBAT_INTERRUPT_LATCH_UPDATES',
    "mode: target.kind === 'fixed-combat-socket'",
    'this.enemyDamageReadabilityUpdates = GROUNDED_ENEMY_PRESENTATION.damageFlashUpdates',
    "stage: 'beforeUnload'",
    "stage: 'afterReload'",
  ]) assert.ok(appSource.includes(token), `missing aligned App runtime token ${token}`);

  const grappleDecision = appSource.slice(
    appSource.indexOf('const grappleWorkRan = ('),
    appSource.indexOf("this.perf.record('encounterUpdate'"),
  );
  assert.doesNotMatch(
    grappleDecision,
    /currentTargetQueryMilliseconds/,
    'ordinary target-query bookkeeping must not label the whole PAC update as grapple work',
  );
  assert.doesNotMatch(appSource, /combatCamera\s*&&\s*!grappleAction/);
  assert.doesNotMatch(
    appSource,
    /enemyContactResolved[\s\S]{0,120}enemyAttackHitVolume/,
    'committing an Active contact must not erase its current hit-volume truth',
  );
});
