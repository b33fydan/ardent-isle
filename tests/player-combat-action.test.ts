// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import { createEnemyStrikeHitVolume, GroundedEncounterController } from '../src/combat/index.ts';
import { createGrappleAnchorRecord } from '../src/grapple/index.ts';
import { ProductionPlayerMotor } from '../src/player/DebugPlayerMotor.ts';
import { PlayerActionController } from '../src/player/action/index.ts';
import { CINDER_ROAD_ENCOUNTER } from '../src/world/cinderRoadEncounter.ts';

const DT = 1 / 60;
const IDLE_MOVE = Object.freeze({ screenX: 0, screenY: 0, active: false });
const IDLE_DIGITAL = Object.freeze({ held: false, pressed: false, released: false });
const COURT_RESET = Object.freeze({ x: 10, y: 0, z: 10 });

function combatSocket(overrides = {}) {
  const telegraphUpdate = overrides.telegraphUpdate ?? 6;
  const socket = overrides.socket ?? { x: 0, y: 1.35, z: 3 };
  return Object.freeze({
    kind: 'fixed-combat-socket',
    id: 'fixture-enemy:ward',
    encounterId: 'fixture-encounter',
    encounterDigest: 'fixture-v1:00000001',
    enemyId: 'fixture-enemy',
    digest: 'combat-socket-v1:00000001',
    ownerChunk: Object.freeze({ x: 0, z: 0 }),
    maxRange: 7,
    minAimDot: 0.82,
    maximumSocketAbove: 8,
    maximumSocketBelow: 3,
    enabled: true,
    telegraphUpdate,
    windowFirstUpdate: 6,
    windowLastUpdate: 35,
    ...overrides,
    socket: Object.freeze({ ...socket }),
  });
}

function actionInput({
  move = IDLE_MOVE,
  primary = IDLE_DIGITAL,
  dodge = IDLE_DIGITAL,
  grapple = {},
} = {}) {
  return Object.freeze({
    move,
    grappleAimWorld: Object.freeze({ x: 0, z: 1, active: true }),
    grapple: Object.freeze({
      held: grapple.held ?? false,
      pressed: grapple.pressed ?? false,
      released: grapple.released ?? false,
      forcedRelease: grapple.forcedRelease ?? 'none',
    }),
    primary: Object.freeze({ ...IDLE_DIGITAL, ...primary }),
    dodge: Object.freeze({ ...IDLE_DIGITAL, ...dodge }),
    source: 'keyboard',
    gamepadConnected: false,
  });
}

function combatFixture({ blocker = () => false, anchors = true } = {}) {
  let activeBlocker = blocker;
  const terrain = {
    getHeight: () => 0,
    resolveHorizontalMove: (_from, desired) => ({ x: desired.x, y: 0, z: desired.z }),
  };
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawn(0, 0);
  const anchor = createGrappleAnchorRecord({
    id: 'fixture-anchor',
    routeId: 'combat-action-test',
    socket: { x: 0, y: 1.1, z: 4 },
    landing: { x: 0, y: 0, z: 4 },
    ownerChunk: { x: 0, z: 0 },
    maxRange: 12,
    priority: 0,
    enabled: true,
  });
  const environment = {
    getGrappleAnchors: () => anchors ? [anchor] : [],
    isSolidVoxel: (x, y, z) => y < 0 || activeBlocker(x, y, z),
    sampleSupport: (position) => ({
      supported: Math.abs(position.y) <= 0.12,
      groundY: 0,
      clear: true,
      inRecovery: false,
    }),
    findRecoveryVolume: () => null,
  };
  const controller = new PlayerActionController(motor, environment, { x: 0, y: 0, z: 0 });
  let fixedUpdate = 0;

  function threat({
    hitstopActive = false,
    enemyContact = null,
    combatSocket: socketFact = null,
    enemyPosition = socketFact === null
      ? { x: 0, y: 0, z: -1 }
      : { x: socketFact.socket.x, y: 0, z: socketFact.socket.z },
    enemyFacing = { x: 0, z: 1 },
    enemyPhase = enemyContact ? 'Active' : socketFact === null ? 'Alert' : 'Telegraph',
    enemyPhaseUpdate = enemyContact ? 2 : socketFact?.telegraphUpdate ?? 0,
    resident = true,
  } = {}) {
    return Object.freeze({
      encounterId: 'fixture-encounter',
      definitionDigest: 'fixture-v1:00000001',
      fixedUpdate,
      resident,
      entryEligible: false,
      hitstopActive,
      hitstopRemainingUpdates: hitstopActive ? 1 : 0,
      enemy: Object.freeze({
        id: 'fixture-enemy',
        phase: enemyPhase,
        phaseUpdate: enemyPhaseUpdate,
        position: Object.freeze({ ...enemyPosition }),
        facing: Object.freeze({ ...enemyFacing }),
        health: 3,
        maxHealth: 3,
        attackSequenceId: enemyContact?.sequenceId ?? 0,
        contactConsumed: false,
        defeated: false,
      }),
      enemyContact,
      combatSocket: socketFact,
      stateDigest: `fixture-state:${fixedUpdate}`,
    });
  }

  return {
    controller,
    motor,
    anchor,
    setBlocker(value) { activeBlocker = value; },
    frame(input = actionInput(), options = {}) {
      const frameThreat = threat(options);
      const snapshot = controller.update(input, DT, {
        threat: frameThreat,
        courtResetPoint: COURT_RESET,
      });
      fixedUpdate += 1;
      return snapshot;
    },
    contactOptions({
      enemyPosition = { x: 0, y: 0, z: -1 },
      enemyFacing = { x: 0, z: 1 },
      sequenceId = fixedUpdate + 1,
    } = {}) {
      return {
        enemyPosition,
        enemyFacing,
        enemyContact: Object.freeze({
          sourceId: 'fixture-enemy',
          sequenceId,
          activeUpdate: 2,
          volume: createEnemyStrikeHitVolume(enemyPosition, enemyFacing),
        }),
      };
    },
  };
}

function pressPrimary() {
  return actionInput({ primary: { held: true, pressed: true } });
}

function pressDodge(move = IDLE_MOVE) {
  return actionInput({ move, dodge: { held: true, pressed: true } });
}

function advanceUntil(run, predicate, limit = 120) {
  for (let index = 0; index < limit; index += 1) {
    const snapshot = run.frame();
    if (predicate(snapshot)) return snapshot;
  }
  assert.fail('combat fixture did not reach the requested state');
}

function grappleInput(pressed = false, released = false) {
  return actionInput({ grapple: { held: !released, pressed, released } });
}

function lockCombatSocket(run, firstTelegraphUpdate = 6) {
  const seeking = run.frame(grappleInput(true), {
    combatSocket: combatSocket({ telegraphUpdate: firstTelegraphUpdate }),
  });
  assert.equal(seeking.state, 'Seeking');
  let snapshot = seeking;
  for (let offset = 1; offset <= 3; offset += 1) {
    snapshot = run.frame(grappleInput(), {
      combatSocket: combatSocket({ telegraphUpdate: firstTelegraphUpdate + offset }),
    });
  }
  assert.equal(snapshot.state, 'Firing');
  return snapshot;
}

test('primary and dodge use exact three-update buffers and dodge wins Grounded priority', () => {
  const buffered = combatFixture();
  assert.equal(buffered.frame(pressPrimary(), { hitstopActive: true }).primaryBufferUpdates, 2);
  assert.equal(buffered.frame(actionInput(), { hitstopActive: true }).primaryBufferUpdates, 1);
  const consumed = buffered.frame();
  assert.equal(consumed.state, 'AttackWindup', 'the current plus two later updates retain the edge');
  assert.equal(consumed.primaryBufferUpdates, 0);

  const expired = combatFixture();
  expired.frame(pressPrimary(), { hitstopActive: true });
  expired.frame(actionInput(), { hitstopActive: true });
  assert.equal(expired.frame(actionInput(), { hitstopActive: true }).primaryBufferUpdates, 0);
  assert.equal(expired.frame().state, 'Grounded', 'a fourth update cannot consume an expired edge');

  const priority = combatFixture();
  const simultaneous = actionInput({
    primary: { held: true, pressed: true },
    dodge: { held: true, pressed: true },
  });
  const dodging = priority.frame(simultaneous);
  assert.equal(dodging.state, 'Dodging');
  assert.equal(dodging.attackSequenceId, null);
  assert.equal(dodging.primaryBufferUpdates, 2);
});

test('first primary has exact 5/4/8 timing, one active intent, locked facing, and no active movement', () => {
  const run = combatFixture();
  const snapshots = [run.frame(pressPrimary())];
  for (let index = 1; index < 17; index += 1) snapshots.push(run.frame());

  assert.equal(snapshots[0].state, 'AttackWindup');
  assert.equal(snapshots[3].state, 'AttackWindup');
  assert.equal(snapshots[4].state, 'AttackActive');
  assert.equal(snapshots[8].state, 'AttackRecovery');
  assert.equal(snapshots[15].state, 'AttackRecovery');
  assert.equal(snapshots[16].state, 'Grounded');

  const strikes = snapshots.flatMap((snapshot) => snapshot.combatIntents)
    .filter((intent) => intent.kind === 'player-strike');
  assert.equal(strikes.length, 1);
  assert.deepEqual(strikes[0], {
    kind: 'player-strike',
    fixedUpdate: 5,
    sequenceId: 1,
    stepIndex: 1,
    origin: { x: 0, y: 0, z: 0 },
    lockedFacing: { x: 0, z: 1 },
  });
  assert.deepEqual(snapshots[0].attackLockedFacing, { x: 0, z: 1 });
  assert.deepEqual(snapshots[5].position, snapshots[8].position, 'Active has no lunge or magnetic translation');
});

test('step two queues only from first Active 1 through Recovery 6 and reuses the sequence ID', () => {
  const legal = combatFixture();
  legal.frame(pressPrimary());
  advanceUntil(legal, (snapshot) => snapshot.state === 'AttackActive');
  legal.frame(); // Active update 0: the queue window has not opened.
  const queued = legal.frame(pressPrimary()); // Active update 1.
  assert.equal(queued.attackChainQueued, true);
  const second = advanceUntil(
    legal,
    (snapshot) => snapshot.state === 'AttackWindup' && snapshot.attackStepIndex === 2,
  );
  assert.equal(second.attackSequenceId, 1);
  assert.equal(second.attackChainQueued, false);
  const secondStrike = advanceUntil(
    legal,
    (snapshot) => snapshot.combatIntents.some((intent) => intent.kind === 'player-strike'),
  ).combatIntents.find((intent) => intent.kind === 'player-strike');
  assert.equal(secondStrike.sequenceId, 1);
  assert.equal(secondStrike.stepIndex, 2);

  const illegal = combatFixture();
  illegal.frame(pressPrimary());
  advanceUntil(illegal, (snapshot) => snapshot.state === 'AttackActive');
  const activeZero = illegal.frame(pressPrimary());
  assert.equal(activeZero.attackChainQueued, false);
  const completed = advanceUntil(illegal, (snapshot) => snapshot.state === 'Grounded');
  assert.equal(completed.attackSequenceId, null);
});

test('Recovery 7 primary and dodge edges cannot leak into Grounded', () => {
  for (const [label, lateInput] of [
    ['primary', pressPrimary()],
    ['dodge', pressDodge()],
  ]) {
    const run = combatFixture();
    run.frame(pressPrimary());
    advanceUntil(
      run,
      (snapshot) => snapshot.state === 'AttackRecovery'
        && snapshot.combatPhaseUpdate === 6,
    );

    const boundary = run.frame(lateInput);
    assert.equal(boundary.state, 'Grounded', `${label} at Recovery 7 cannot cancel recovery`);
    assert.equal(boundary.attackChainQueued, false);
    assert.equal(boundary.primaryBufferUpdates, 0);
    assert.equal(boundary.dodgeBufferUpdates, 0);

    const next = run.frame();
    assert.equal(next.state, 'Grounded', `${label} at Recovery 7 cannot start on the next update`);
    assert.equal(next.attackSequenceId, null);
  }
});

test('terminal noncancellable combat-state edges are cleared before Grounded', () => {
  const run = combatFixture();
  run.frame(pressDodge());
  advanceUntil(
    run,
    (snapshot) => snapshot.state === 'Dodging'
      && snapshot.combatPhaseUpdate === 18,
  );

  const terminal = run.frame(actionInput({
    primary: { held: true, pressed: true },
    dodge: { held: true, pressed: true },
  }));
  assert.equal(terminal.state, 'Grounded');
  assert.equal(terminal.primaryBufferUpdates, 0);
  assert.equal(terminal.dodgeBufferUpdates, 0);
  assert.equal(run.frame().state, 'Grounded');
});

test('dodge pins direction, exact displacement, and invulnerability only on updates 2 through 9', () => {
  const run = combatFixture();
  const snapshots = [run.frame(pressDodge())];
  for (let update = 1; update < 20; update += 1) snapshots.push(run.frame());
  assert.equal(snapshots[0].dodgeInvulnerable, false);
  assert.equal(snapshots[1].dodgeInvulnerable, false);
  assert.equal(snapshots[2].combatPhaseUpdate, 2);
  assert.equal(snapshots[2].dodgeInvulnerable, true);
  assert.equal(snapshots[9].combatPhaseUpdate, 9);
  assert.equal(snapshots[9].dodgeInvulnerable, true);
  assert.equal(snapshots[10].dodgeInvulnerable, false);
  assert.equal(snapshots[19].state, 'Grounded');
  assert.ok(Math.abs(snapshots[19].position.z - 2.48) < 1e-12);
  assert.ok(Math.abs(snapshots[19].position.x) < 1e-12);

  const directional = combatFixture();
  const right = Object.freeze({ screenX: 1, screenY: 0, active: true });
  const first = directional.frame(pressDodge(right));
  const locked = first.dodgeDirection;
  const changedInput = actionInput({ move: { screenX: -1, screenY: 0, active: true } });
  const secondFrame = directional.frame(changedInput);
  assert.deepEqual(secondFrame.dodgeDirection, locked);
});

test('dodge body sweep clamps at the last clear sample but completes on schedule', () => {
  const run = combatFixture({
    blocker: (x, y, z) => x === 0 && z === 1 && (y === 0 || y === 1),
  });
  let snapshot = run.frame(pressDodge());
  for (let update = 1; update < 20; update += 1) snapshot = run.frame();
  assert.equal(snapshot.state, 'Grounded');
  assert.ok(snapshot.position.z < 0.66, 'the radius remains outside the z=1 blocker');
  assert.ok(snapshot.playerSweepSamples > 0);
});

test('enemy contact resolves before outgoing strike, locks hitstun, and applies exact knockback', () => {
  const run = combatFixture();
  run.frame(pressPrimary());
  advanceUntil(run, (snapshot) => snapshot.state === 'AttackActive');
  const before = { ...run.motor.position };
  const hit = run.frame(actionInput(), run.contactOptions({ sequenceId: 41 }));
  assert.equal(hit.health, 2);
  assert.equal(hit.state, 'Hitstun');
  assert.equal(hit.hitstunSourceId, 'fixture-enemy');
  assert.equal(hit.hitstunSequenceId, 41);
  assert.deepEqual(hit.combatIntents.map((intent) => intent.kind), ['enemy-contact-resolution']);
  assert.equal(hit.combatIntents[0].outcome, 'hit');
  assert.ok(Math.abs(hit.position.z - (before.z + 0.18)) < 1e-12);
  assert.equal(hit.attackSequenceId, null, 'same-update outgoing strike is suppressed');

  let settled = hit;
  for (let update = 1; update < 18; update += 1) settled = run.frame();
  assert.equal(settled.state, 'Grounded');
  assert.ok(Math.abs(settled.position.z - (before.z + 1.2)) < 1e-12);

  const coincident = combatFixture();
  const fallback = coincident.frame(
    actionInput(),
    coincident.contactOptions({ enemyPosition: { x: 0, y: 0, z: 0 }, enemyFacing: { x: 1, z: 0 } }),
  );
  assert.ok(Math.abs(fallback.position.x - 0.18) < 1e-12, 'coincident centers use enemy facing');
  assert.ok(Math.abs(fallback.position.z) < 1e-12);
});

test('enemy contact sees dodge invulnerability at both inclusive boundaries', () => {
  for (const boundary of [2, 9]) {
    const run = combatFixture();
    run.frame(pressDodge()); // update 0
    for (let update = 1; update < boundary; update += 1) run.frame();
    const enemyPosition = { x: run.motor.position.x, y: 0, z: run.motor.position.z - 1 };
    const dodged = run.frame(actionInput(), run.contactOptions({
      enemyPosition,
      sequenceId: 100 + boundary,
    }));
    assert.equal(dodged.combatIntents[0].outcome, 'invulnerable');
    assert.equal(dodged.health, 3);
  }

  const vulnerable = combatFixture();
  vulnerable.frame(pressDodge());
  for (let update = 1; update < 10; update += 1) vulnerable.frame();
  const enemyPosition = {
    x: vulnerable.motor.position.x,
    y: 0,
    z: vulnerable.motor.position.z - 1,
  };
  const hit = vulnerable.frame(actionInput(), vulnerable.contactOptions({ enemyPosition, sequenceId: 110 }));
  assert.equal(hit.combatIntents[0].outcome, 'hit');
  assert.equal(hit.health, 2);
});

test('zero health uses a distinct 27-update court recovery and emits one reset intent', () => {
  const run = combatFixture();
  const takeHit = (sequenceId) => run.frame(actionInput(), run.contactOptions({
    sequenceId,
    enemyPosition: { x: run.motor.position.x, y: 0, z: run.motor.position.z - 1 },
  }));
  takeHit(1);
  takeHit(2);
  const zero = takeHit(3);
  assert.equal(zero.health, 0);
  assert.equal(zero.state, 'Recovering');
  assert.equal(zero.combatRecoveryActive, true);
  assert.equal(zero.recoveryTrigger, 'none');
  assert.equal(zero.failureReason, 'none');

  for (let update = 0; update < 26; update += 1) {
    const held = run.frame();
    assert.equal(held.state, 'Recovering');
    assert.deepEqual(held.combatIntents, []);
  }
  const restored = run.frame();
  assert.equal(restored.state, 'Grounded');
  assert.equal(restored.combatRecoveryActive, false);
  assert.equal(restored.health, 3);
  assert.deepEqual(restored.position, COURT_RESET);
  assert.deepEqual(restored.combatIntents, [{
    kind: 'player-zero-health-reset',
    fixedUpdate: 29,
  }]);
});

test('hitstop freezes only combat truth while buffers age; existing Seeking continues', () => {
  const combat = combatFixture();
  const windup = combat.frame(pressPrimary());
  const frozenPosition = windup.position;
  const frozen = combat.frame(pressPrimary(), { hitstopActive: true });
  assert.equal(frozen.state, 'AttackWindup');
  assert.equal(frozen.combatPhaseUpdate, windup.combatPhaseUpdate);
  assert.deepEqual(frozen.position, frozenPosition);
  assert.equal(frozen.primaryBufferUpdates, 2);

  const traversal = combatFixture();
  assert.equal(traversal.frame(actionInput({ grapple: { held: true, pressed: true } })).state, 'Seeking');
  const queryBefore = traversal.controller.snapshot().selection.selected?.anchorId;
  const advanced = traversal.frame(actionInput({ grapple: { held: true } }), { hitstopActive: true });
  assert.equal(advanced.state, 'Seeking');
  assert.equal(advanced.selection.selected?.anchorId, queryBefore);
});

test('eligible combat has categorical priority, locks on update three, and exposes discriminated truth', () => {
  const run = combatFixture();
  const first = run.frame(grappleInput(true), {
    combatSocket: combatSocket({ telegraphUpdate: 6 }),
  });
  assert.equal(first.state, 'Seeking');
  assert.equal(first.selection.selected?.anchorId, 'fixture-anchor');
  assert.equal(first.combatSelection.eligible, true);
  assert.equal(first.combatSelection.targetId, 'fixture-enemy:ward');
  assert.equal(first.lockedTargetKind, null);

  const one = run.frame(grappleInput(), { combatSocket: combatSocket({ telegraphUpdate: 7 }) });
  const two = run.frame(grappleInput(), { combatSocket: combatSocket({ telegraphUpdate: 8 }) });
  const three = run.frame(grappleInput(), { combatSocket: combatSocket({ telegraphUpdate: 9 }) });
  assert.equal(one.state, 'Seeking');
  assert.equal(two.state, 'Seeking');
  assert.equal(three.state, 'Firing');
  assert.equal(three.lockedTargetKind, 'fixed-combat-socket');
  assert.equal(three.lockedTargetId, 'fixture-enemy:ward');
  assert.equal(three.lockedTargetDigest, 'combat-socket-v1:00000001');
  assert.deepEqual(three.lockedSocket, { x: 0, y: 1.35, z: 3 });
  assert.equal(three.lockedLanding, null);
  assert.equal(three.selection.selected?.anchorId, 'fixture-anchor', 'fixed selection stays untouched');
  assert.equal(three.combatSelection.definition?.telegraphUpdate, 9);
});

test('ineligible combat preserves the exact fixed-anchor traversal path', () => {
  const run = combatFixture();
  const rejected = (update) => combatSocket({
    telegraphUpdate: update,
    socket: { x: 0, y: 1.35, z: -1 },
  });
  const first = run.frame(grappleInput(true), { combatSocket: rejected(6) });
  assert.equal(first.combatSelection.eligible, false);
  assert.ok(first.combatSelection.rejectionReasons.includes('outside-cone'));
  assert.equal(first.selection.selected?.anchorId, 'fixture-anchor');
  let snapshot = first;
  for (let update = 7; update <= 9; update += 1) {
    snapshot = run.frame(grappleInput(), { combatSocket: rejected(update) });
  }
  assert.equal(snapshot.state, 'Firing');
  assert.equal(snapshot.lockedTargetKind, 'fixed-anchor');
  assert.equal(snapshot.lockedTargetId, 'fixture-anchor');
  assert.equal(snapshot.lockedTargetDigest, run.anchor.expectedDigest);
  assert.deepEqual(snapshot.lockedLanding, run.anchor.definition.landing);

  for (let update = 10; update < 40 && snapshot.state === 'Firing'; update += 1) {
    snapshot = run.frame(grappleInput(), { combatSocket: rejected(update) });
  }
  assert.equal(snapshot.state, 'Pulling');
});

test('combat cable arrival emits one monotonic interrupt and never enters Pulling or moves the player', () => {
  const run = combatFixture();
  lockCombatSocket(run, 6);
  const before = { ...run.motor.position };
  const visited = [];
  let interrupted = null;
  for (let update = 10; update <= 20; update += 1) {
    const snapshot = run.frame(grappleInput(), {
      combatSocket: combatSocket({ telegraphUpdate: update }),
    });
    visited.push(snapshot.state);
    const intent = snapshot.combatIntents.find((value) => value.kind === 'grapple-interrupt');
    if (intent) {
      interrupted = { snapshot, intent };
      break;
    }
  }
  assert.ok(interrupted);
  assert.deepEqual(interrupted.snapshot.position, before);
  assert.equal(interrupted.snapshot.health, 3);
  assert.equal(interrupted.snapshot.state, 'Grounded');
  assert.equal(interrupted.snapshot.pullProgress, 0);
  assert.equal(visited.includes('Pulling'), false);
  assert.deepEqual(interrupted.intent, {
    kind: 'grapple-interrupt',
    fixedUpdate: 7,
    attemptId: 1,
    targetId: 'fixture-enemy:ward',
    targetDigest: 'combat-socket-v1:00000001',
  });

  lockCombatSocket(run, 20);
  let secondIntent = null;
  for (let update = 24; update <= 35; update += 1) {
    const snapshot = run.frame(grappleInput(), {
      combatSocket: combatSocket({ telegraphUpdate: update }),
    });
    secondIntent = snapshot.combatIntents.find((value) => value.kind === 'grapple-interrupt') ?? null;
    if (secondIntent) break;
  }
  assert.ok(secondIntent);
  assert.equal(secondIntent.attemptId, 2);
});

test('locked combat revalidates window, digest, socket, and LOS without retargeting', () => {
  const cases = [
    {
      name: 'window',
      options: { combatSocket: null },
      expected: 'target-unavailable',
    },
    {
      name: 'digest',
      options: { combatSocket: combatSocket({ telegraphUpdate: 10, digest: 'combat-socket-v1:changed' }) },
      expected: 'target-unavailable',
    },
    {
      name: 'socket',
      options: { combatSocket: combatSocket({ telegraphUpdate: 10, socket: { x: 0.25, y: 1.35, z: 3 } }) },
      expected: 'target-unavailable',
    },
    {
      name: 'los',
      options: { combatSocket: combatSocket({ telegraphUpdate: 10 }) },
      expected: 'occluded',
      block: true,
    },
  ];

  for (const scenario of cases) {
    const run = combatFixture();
    lockCombatSocket(run, 6);
    if (scenario.block) {
      run.setBlocker((x, y, z) => x === 0 && y === 1 && z === 1);
    }
    const failed = run.frame(grappleInput(), scenario.options);
    assert.equal(failed.state, 'Grounded', scenario.name);
    assert.equal(failed.failureReason, scenario.expected, scenario.name);
    assert.equal(failed.lockedTargetKind, null, scenario.name);
    assert.equal(failed.lockedTargetId, null, `${scenario.name} cannot retarget the eligible anchor`);
  }
});

test('rejected relevant combat facts close Seeking with exact isolated failures', () => {
  const cases = [
    {
      expected: 'occluded',
      socket: combatSocket({ telegraphUpdate: 6 }),
      blocker: (x, y, z) => x === 0 && y === 1 && z === 1,
    },
    {
      expected: 'target-unavailable',
      socket: combatSocket({ telegraphUpdate: 6, encounterDigest: 'stale-digest' }),
    },
    {
      expected: 'no-candidate',
      socket: combatSocket({ telegraphUpdate: 6, socket: { x: 0, y: 1.35, z: -1 } }),
    },
  ];
  for (const scenario of cases) {
    const run = combatFixture({ anchors: false, blocker: scenario.blocker });
    run.frame(grappleInput(true), { combatSocket: scenario.socket });
    const nextSocket = combatSocket({
      ...scenario.socket,
      telegraphUpdate: 7,
      socket: scenario.socket.socket,
    });
    const closed = run.frame(grappleInput(false, true), { combatSocket: nextSocket });
    assert.equal(closed.state, 'Grounded');
    assert.equal(closed.failureReason, scenario.expected);
    assert.equal(closed.selection.selected, null);
  }

  const ordinary = combatFixture({ anchors: false });
  ordinary.frame(grappleInput(true));
  const noWindow = ordinary.frame(grappleInput(false, true));
  assert.equal(noWindow.failureReason, 'no-candidate', 'no window retains Slice 2A failure semantics');
});

test('PAC intents commit directly through the authored two-phase encounter order', () => {
  const floorY = CINDER_ROAD_ENCOUNTER.floorY;
  const terrain = {
    getHeight: () => floorY,
    resolveHorizontalMove: (_from, desired) => ({ x: desired.x, y: floorY, z: desired.z }),
  };
  const motor = new ProductionPlayerMotor(terrain);
  motor.spawnAt(CINDER_ROAD_ENCOUNTER.reset);
  const environment = {
    getGrappleAnchors: () => [],
    isSolidVoxel: () => false,
    sampleSupport: () => ({ supported: true, groundY: floorY, clear: true, inRecovery: false }),
    findRecoveryVolume: () => null,
  };
  const player = new PlayerActionController(motor, environment, CINDER_ROAD_ENCOUNTER.reset);
  const encounter = new GroundedEncounterController(CINDER_ROAD_ENCOUNTER);
  let sawAggro = false;
  let contactEvent = null;

  for (let fixedUpdate = 0; fixedUpdate < 240 && contactEvent === null; fixedUpdate += 1) {
    const threat = encounter.planThreat({
      fixedUpdate,
      playerPosition: motor.position,
      playerActionState: player.state,
      resident: true,
    });
    const closeDistance = threat.enemy.phase === 'Telegraph' && threat.enemy.phaseUpdate < 6;
    const action = player.update(actionInput({
      move: closeDistance
        ? { screenX: Math.SQRT1_2, screenY: Math.SQRT1_2, active: true }
        : IDLE_MOVE,
    }), DT, {
      threat,
      courtResetPoint: CINDER_ROAD_ENCOUNTER.reset,
    });
    const step = encounter.commit({
      threat,
      playerPosition: action.position,
      intents: action.combatIntents,
    });
    sawAggro ||= step.events.some((event) => event.kind === 'encounter-aggro');
    contactEvent = step.events.find((event) => event.kind === 'enemy-contact') ?? null;
  }

  assert.equal(sawAggro, true);
  assert.ok(contactEvent);
  assert.equal(contactEvent.outcome, 'hit');
  assert.equal(player.snapshot().health, 2);
  assert.equal(player.state, 'Hitstun');
});
