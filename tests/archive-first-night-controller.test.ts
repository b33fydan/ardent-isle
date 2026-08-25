// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ArchiveFirstNightController,
  type ArchiveFirstNightState,
  type ArchiveFirstNightWorldQueries,
} from '../src/archive/ArchiveFirstNightController.ts';
import {
  ARCHIVE_THRESHOLD_DEFINITION,
  FIRST_NIGHT_DEFINITION,
  WARD_EMBER_DEFINITION,
} from '../src/world/archiveFirstNight.ts';

const inactiveInteract = Object.freeze({ held: false, pressed: false, released: false });
const pressedInteract = Object.freeze({ held: true, pressed: true, released: false });

function fact(kind: 'ward-ember' | 'archive-threshold' | 'first-night') {
  const definition = kind === 'ward-ember'
    ? WARD_EMBER_DEFINITION
    : kind === 'archive-threshold'
      ? ARCHIVE_THRESHOLD_DEFINITION
      : FIRST_NIGHT_DEFINITION;
  return Object.freeze({
    kind,
    id: definition.id,
    digest: definition.digest,
    ownerChunk: definition.ownerChunk,
    revisionValid: true,
  });
}

function worldFixture(): ArchiveFirstNightWorldQueries & {
  facts: Map<string, readonly unknown[]>;
  support: Map<string, number>;
  blocked: Set<string>;
  roads: Set<string>;
  blockers: Set<string>;
  landmarks: Set<string>;
} {
  const facts = new Map([
    ['ward-ember', [fact('ward-ember')]],
    ['archive-threshold', [fact('archive-threshold')]],
    ['first-night', [fact('first-night')]],
  ]);
  const support = new Map<string, number>([['-31:-29', 8]]);
  for (let z = 3; z <= 5; z += 1) for (let x = 0; x <= 2; x += 1) support.set(`${x}:${z}`, 5);
  const blocked = new Set<string>();
  const roads = new Set<string>();
  const blockers = new Set<string>();
  const landmarks = new Set<string>();
  return {
    facts,
    support,
    blocked,
    roads,
    blockers,
    landmarks,
    residentFacts: (kind) => facts.get(kind) ?? [],
    supportHeightAt: (cell) => support.get(`${cell.x}:${cell.z}`) ?? null,
    isClearAt: (position) => !blocked.has(`${position.x}:${position.z}`),
    isRoadCell: (cell) => roads.has(`${cell.x}:${cell.z}`),
    hasBlockerAt: (cell) => blockers.has(`${cell.x}:${cell.z}`),
    hasLandmarkAt: (cell) => landmarks.has(`${cell.x}:${cell.z}`),
  };
}

function cinder(state: 'pending' | 'defeated' = 'defeated', digest = WARD_EMBER_DEFINITION.unlockEncounter.digest) {
  return Object.freeze({
    id: WARD_EMBER_DEFINITION.unlockEncounter.id,
    digest,
    state,
    durable: true,
  });
}

function night(state: 'pending' | 'defeated' = 'pending', digest = FIRST_NIGHT_DEFINITION.digest) {
  return Object.freeze({ id: FIRST_NIGHT_DEFINITION.id, digest, state, durable: true });
}

function state(overrides: Partial<ArchiveFirstNightState>): ArchiveFirstNightState {
  return Object.freeze({
    resourceState: 'locked',
    beaconPlaced: false,
    beaconCellX: null,
    beaconCellZ: null,
    cyclePhase: 'day',
    phaseUpdate: 0,
    nightOutcome: 'pending',
    ...overrides,
  });
}

function step(
  controller: ArchiveFirstNightController,
  update: number,
  options: {
    interact?: typeof inactiveInteract;
    source?: 'none' | 'keyboard' | 'gamepad';
    pre?: { x: number; y: number; z: number };
    post?: { x: number; y: number; z: number };
    world?: ReturnType<typeof worldFixture>;
    startedAction?: null | 'primary' | 'dodge' | 'grapple' | 'forced-response';
    beforeState?: string;
    afterState?: string;
    lockedGrappleTargetId?: string | null;
    cycle?: Partial<{ playableExploration: boolean; inputEnabled: boolean; visibleTerrainComplete: boolean; pageSuspended: boolean }>;
    cinder?: ReturnType<typeof cinder>;
    night?: ReturnType<typeof night>;
    clearBuffer?: 'input-disabled' | 'input-disconnected' | 'blur' | 'page-suspended' | null;
  } = {},
) {
  const world = options.world ?? worldFixture();
  const pre = options.pre ?? { x: 0.5, y: 5, z: 0.5 };
  const plan = controller.plan({
    fixedUpdate: update,
    interact: options.interact ?? inactiveInteract,
    inputSource: options.source ?? 'none',
    playerPosition: pre,
    world,
    clearBuffer: options.clearBuffer,
  });
  const result = controller.commit({
    plan,
    postPlayerPosition: options.post ?? pre,
    action: {
      beforeState: options.beforeState ?? 'Grounded',
      afterState: options.afterState ?? 'Grounded',
      startedAction: options.startedAction ?? null,
      lockedGrappleTargetId: options.lockedGrappleTargetId ?? null,
    },
    cycle: {
      playableExploration: true,
      inputEnabled: true,
      visibleTerrainComplete: true,
      pageSuspended: false,
      ...options.cycle,
    },
    outcomes: {
      cinder: options.cinder ?? cinder(),
      firstNight: options.night ?? night(),
    },
    world,
  });
  return { plan, result };
}

test('an interaction press locks one immutable non-null target for exactly three fixed updates', () => {
  const controller = new ArchiveFirstNightController(state({ resourceState: 'available' }));
  const world = worldFixture();
  const ember = { x: -30.5, y: 8.55, z: -28.5 };

  const pressed = step(controller, 10, { interact: pressedInteract, source: 'keyboard', pre: ember, world });
  assert.equal(pressed.plan.lockedTarget?.key, WARD_EMBER_DEFINITION.id);
  assert.equal(pressed.plan.lockUpdatesRemaining, 3);

  const second = step(controller, 11, { pre: { x: 0.5, y: 5, z: 4.3 }, world });
  assert.equal(second.plan.lockedTarget?.key, WARD_EMBER_DEFINITION.id, 'the lock cannot silently retarget after collection');
  assert.equal(second.plan.lockUpdatesRemaining, 2);
  const third = step(controller, 12, { pre: { x: 2.5, y: 5, z: 5.3 }, world });
  assert.equal(third.plan.lockedTarget?.key, WARD_EMBER_DEFINITION.id);
  assert.equal(third.plan.lockUpdatesRemaining, 1);
  const expired = step(controller, 13, { pre: { x: 0.5, y: 5, z: 4.3 }, world });
  assert.equal(expired.plan.lockedTarget, null);
  assert.equal(expired.plan.lockUpdatesRemaining, 0);
});

test('Night pulse planning belongs to archive truth and validates the persisted Beacon cell', () => {
  const controller = new ArchiveFirstNightController(state({
    resourceState: 'spent',
    beaconPlaced: true,
    beaconCellX: 0,
    beaconCellZ: 3,
    cyclePhase: 'night',
  }));
  const threat = Object.freeze({
    encounterId: FIRST_NIGHT_DEFINITION.id,
    definitionDigest: FIRST_NIGHT_DEFINITION.digest,
    fixedUpdate: 12,
    resident: true,
    entryEligible: true,
    hitstopActive: false,
    hitstopRemainingUpdates: 0,
    enemy: Object.freeze({
      id: FIRST_NIGHT_DEFINITION.enemy.id,
      phase: 'Approach',
      phaseUpdate: 0,
      position: Object.freeze({ x: 1.5, y: 5, z: 5.5 }),
      facing: Object.freeze({ x: 0, z: -1 }),
      health: 3,
      maxHealth: 3,
      attackSequenceId: 0,
      contactConsumed: false,
      defeated: false,
    }),
    enemyContact: null,
    combatSocket: null,
    groundingPulseAttempt: Object.freeze({
      sourceId: ARCHIVE_THRESHOLD_DEFINITION.beacon.id,
      sourceDigest: ARCHIVE_THRESHOLD_DEFINITION.digest,
      sourcePosition: Object.freeze({ x: 0.5, y: 5, z: 3.5 }),
      radius: ARCHIVE_THRESHOLD_DEFINITION.beacon.pulseRadius,
      attemptId: 1,
      spent: false,
    }),
    stateDigest: 'first-night:approach:12',
  });
  assert.deepEqual(controller.planGroundingPulse({ fixedUpdate: 12, threat }), {
    kind: 'grounding-pulse',
    fixedUpdate: 12,
    attemptId: 1,
    sourceId: ARCHIVE_THRESHOLD_DEFINITION.beacon.id,
    sourceDigest: ARCHIVE_THRESHOLD_DEFINITION.digest,
    sourcePosition: { x: 0.5, y: 5, z: 3.5 },
    radius: 2.75,
    targetId: FIRST_NIGHT_DEFINITION.enemy.id,
    targetDigest: FIRST_NIGHT_DEFINITION.digest,
  });
  assert.equal(controller.planGroundingPulse({
    fixedUpdate: 12,
    threat: Object.freeze({
      ...threat,
      groundingPulseAttempt: Object.freeze({
        ...threat.groundingPulseAttempt,
        sourcePosition: Object.freeze({ x: 1.5, y: 5, z: 3.5 }),
      }),
    }),
  }), null);
});

test('a press without a target is rejected instead of armed', () => {
  const controller = new ArchiveFirstNightController();
  const { plan, result } = step(controller, 0, {
    interact: pressedInteract,
    source: 'keyboard',
    cinder: cinder('pending'),
  });
  assert.equal(plan.lockedTarget, null);
  assert.equal(result.events.at(-1)?.type, 'interaction-rejected');
  assert.equal(result.events.at(-1)?.reason, 'no-target');
});

test('collection uses same-target post-action revalidation and never retargets the press', () => {
  const world = worldFixture();
  const ember = { x: -30.5, y: 8.55, z: -28.5 };
  const controller = new ArchiveFirstNightController(state({ resourceState: 'available' }));
  const rejectedMove = step(controller, 0, {
    interact: pressedInteract,
    source: 'keyboard',
    pre: ember,
    post: { x: -27, y: 8, z: -28.5 },
    world,
  }).result;
  assert.equal(rejectedMove.snapshot.resourceState, 'available');
  assert.equal(rejectedMove.events.at(-1)?.reason, 'out-of-range');
  assert.equal(
    rejectedMove.snapshot.lockedTarget?.key,
    WARD_EMBER_DEFINITION.id,
    'post-action rejection consumes the press without silently changing the exact three-update target lock',
  );

  const carried = new ArchiveFirstNightController(state({
    resourceState: 'carried',
    cyclePhase: 'dusk-return',
  }));
  const lockedCell = step(carried, 0, {
    interact: pressedInteract,
    source: 'gamepad',
    pre: { x: 0.5, y: 5, z: 4.3 },
    post: { x: 2.5, y: 5, z: 5.3 },
    world,
  });
  assert.deepEqual(lockedCell.plan.lockedTarget?.cell, { x: 0, z: 4 });
  assert.equal(lockedCell.result.events.at(-1)?.reason, 'out-of-range');
  assert.equal(lockedCell.result.snapshot.resourceState, 'carried');
  assert.equal(lockedCell.result.snapshot.beaconPlaced, false);
});

test('higher-priority player actions and explicit input resets consume the interaction buffer', () => {
  const world = worldFixture();
  const ember = { x: -30.5, y: 8.55, z: -28.5 };
  const controller = new ArchiveFirstNightController(state({ resourceState: 'available' }));
  const priority = step(controller, 0, {
    interact: pressedInteract,
    source: 'keyboard',
    pre: ember,
    world,
    startedAction: 'primary',
  }).result;
  assert.equal(priority.snapshot.resourceState, 'available');
  assert.equal(priority.snapshot.lockedTarget, null);
  assert.deepEqual(priority.events.map((event) => event.type), [
    'interaction-rejected',
    'interaction-buffer-cleared',
  ]);

  const resetController = new ArchiveFirstNightController(state({ resourceState: 'available' }));
  const plan = resetController.plan({
    fixedUpdate: 0,
    interact: pressedInteract,
    inputSource: 'keyboard',
    playerPosition: ember,
    world,
  });
  resetController.commit({
    plan,
    postPlayerPosition: ember,
    action: { beforeState: 'Grounded', afterState: 'Grounded', startedAction: null, lockedGrappleTargetId: null },
    cycle: { playableExploration: true, inputEnabled: true, visibleTerrainComplete: true, pageSuspended: false },
    outcomes: { cinder: cinder(), firstNight: night() },
    world,
  });
  for (const [index, reason] of ['blur', 'input-disabled', 'input-disconnected', 'page-suspended'].entries()) {
    const reset = step(resetController, index + 1, { world, clearBuffer: reason }).result;
    assert.equal(reset.snapshot.lockedTarget, null);
    assert.equal(reset.events[0]?.type, 'interaction-buffer-cleared');
    assert.equal(reset.events[0]?.reason, reason);
  }
});

test('matching durable Watcher truth reveals once and collection enters Dusk Return at update zero', () => {
  const controller = new ArchiveFirstNightController();
  const wrong = step(controller, 0, {
    cinder: cinder('defeated', 'cinder-court-v1:wrong'),
  }).result;
  assert.equal(wrong.snapshot.resourceState, 'locked');

  const revealed = step(controller, 1).result;
  assert.equal(revealed.snapshot.resourceState, 'available');
  assert.equal(revealed.events[0]?.type, 'resource-changed');
  assert.equal(revealed.events[0]?.cause, 'watcher-defeated');

  const ember = { x: -30.5, y: 8.55, z: -28.5 };
  const collected = step(controller, 2, {
    interact: pressedInteract,
    source: 'gamepad',
    pre: ember,
  }).result;
  assert.equal(collected.snapshot.resourceState, 'carried');
  assert.equal(collected.snapshot.cyclePhase, 'dusk-return');
  assert.equal(collected.snapshot.phaseUpdate, 0);
  assert.equal(collected.snapshot.carriedCount, 1);
  assert.equal(collected.snapshot.conservedResourceCount, 1);
});

test('Beacon planning scores horizontal distance then z then x and commits one atomic spend', () => {
  const world = worldFixture();
  const controller = new ArchiveFirstNightController(state({
    resourceState: 'carried',
    cyclePhase: 'dusk-return',
  }));
  const tie = { x: 1, y: 5, z: 4 };
  const { plan, result } = step(controller, 0, {
    interact: pressedInteract,
    source: 'keyboard',
    pre: tie,
    world,
  });
  assert.deepEqual(plan.previewTarget?.cell, { x: 0, z: 3 });
  assert.equal(plan.previewTarget?.eligible, true);
  assert.equal(result.snapshot.resourceState, 'spent');
  assert.equal(result.snapshot.beaconPlaced, true);
  assert.deepEqual(result.snapshot.beaconCell, { x: 0, z: 3 });
  assert.equal(result.snapshot.cyclePhase, 'dusk-arming');
  assert.equal(result.snapshot.phaseUpdate, 0);
  assert.equal(result.snapshot.carriedCount, 0);
  assert.equal(result.snapshot.availablePickupCount, 0);
  assert.equal(result.snapshot.placedBeaconCount, 1);
  assert.equal(result.snapshot.conservedResourceCount, 1);
  assert.deepEqual(result.events.map((event) => event.type), [
    'resource-changed',
    'beacon-placed',
    'cycle-phase-changed',
  ]);
});

test('placement validation exposes support, road, blocker, landmark, clearance, and duplicate evidence failures', () => {
  const cases = [
    ['unsupported', (world) => world.support.delete('0:4')],
    ['road-cell', (world) => world.roads.add('0:4')],
    ['blocked', (world) => world.blockers.add('0:4')],
    ['landmark-cell', (world) => world.landmarks.add('0:4')],
    ['not-resident', (world) => world.facts.set('archive-threshold', [fact('archive-threshold'), fact('archive-threshold')])],
  ];
  for (const [reason, arrange] of cases) {
    const world = worldFixture();
    arrange(world);
    const controller = new ArchiveFirstNightController(state({
      resourceState: 'carried',
      cyclePhase: 'dusk-return',
    }));
    const result = step(controller, 0, {
      interact: pressedInteract,
      source: 'keyboard',
      pre: { x: 0.5, y: 5, z: 4.3 },
      world,
    }).result;
    assert.equal(result.events.at(-1)?.reason, reason);
    assert.equal(result.snapshot.resourceState, 'carried');
  }

  const clearanceController = new ArchiveFirstNightController(state({
    resourceState: 'carried',
    cyclePhase: 'dusk-return',
  }));
  const clearance = step(clearanceController, 0, {
    interact: pressedInteract,
    source: 'keyboard',
    pre: { x: 0.5, y: 5, z: 4.5 },
  });
  assert.equal(clearance.plan.previewTarget?.invalidReason, 'player-clearance');
  assert.equal(clearance.result.events.at(-1)?.reason, 'player-clearance');
});

test('cycle timing is fixed-update exact and every declared pause condition freezes truth', () => {
  const paused = new ArchiveFirstNightController(state({
    resourceState: 'carried',
    cyclePhase: 'dusk-return',
  }));
  const pauseCases = [
    { playableExploration: false },
    { inputEnabled: false },
    { visibleTerrainComplete: false },
    { pageSuspended: true },
  ];
  for (const [update, cycle] of pauseCases.entries()) {
    assert.equal(step(paused, update, { cycle }).result.snapshot.phaseUpdate, 0);
  }

  const dusk = new ArchiveFirstNightController(state({
    resourceState: 'carried',
    cyclePhase: 'dusk-return',
  }));
  for (let update = 0; update < 241; update += 1) step(dusk, update);
  assert.equal(dusk.snapshot().phaseUpdate, 240, 'Dusk Return blends 240 updates and holds');

  const arming = new ArchiveFirstNightController(state({
    resourceState: 'spent',
    beaconPlaced: true,
    beaconCellX: 0,
    beaconCellZ: 3,
    cyclePhase: 'dusk-arming',
  }));
  for (let update = 0; update < 479; update += 1) step(arming, update);
  assert.equal(arming.snapshot().cyclePhase, 'dusk-arming');
  assert.equal(arming.snapshot().phaseUpdate, 479);
  const enteredNight = step(arming, 479).result;
  assert.equal(enteredNight.snapshot.cyclePhase, 'night');
  assert.equal(enteredNight.snapshot.phaseUpdate, 0);
  assert.equal(enteredNight.snapshot.nightActivationReady, false, 'Night cannot activate on its transition update');

  const dawn = new ArchiveFirstNightController(state({
    resourceState: 'spent',
    beaconPlaced: true,
    beaconCellX: 0,
    beaconCellZ: 3,
    cyclePhase: 'first-dawn',
    nightOutcome: 'defeated',
  }));
  for (let update = 0; update < 241; update += 1) step(dawn, update, { night: night('defeated') });
  assert.equal(dawn.snapshot().phaseUpdate, 240, 'First Dawn blends 240 updates and holds permanently');
});

test('Night activation waits for the next qualifying update and matching defeat enters First Dawn', () => {
  const world = worldFixture();
  const controller = new ArchiveFirstNightController(state({
    resourceState: 'spent',
    beaconPlaced: true,
    beaconCellX: 0,
    beaconCellZ: 3,
    cyclePhase: 'dusk-arming',
    phaseUpdate: 479,
  }));
  const inside = { x: 0.5, y: 5, z: 3.5 };
  const transition = step(controller, 0, { pre: inside, world }).result;
  assert.equal(transition.snapshot.cyclePhase, 'night');
  assert.equal(transition.snapshot.nightActivationReady, false);

  const grappleLocked = step(controller, 1, { pre: inside, world, lockedGrappleTargetId: 'anchor' }).result;
  assert.equal(grappleLocked.snapshot.nightActivationReady, false);
  const ready = step(controller, 2, { pre: inside, world }).result;
  assert.equal(ready.snapshot.nightActivationReady, true);
  assert.equal(ready.events.at(-1)?.type, 'night-activation-ready');

  const wrong = step(controller, 3, { pre: inside, world, night: night('defeated', 'first-night-v1:wrong') }).result;
  assert.equal(wrong.snapshot.cyclePhase, 'night');
  const defeated = step(controller, 4, { pre: inside, world, night: night('defeated') }).result;
  assert.equal(defeated.snapshot.cyclePhase, 'first-dawn');
  assert.equal(defeated.snapshot.phaseUpdate, 0);
  assert.equal(defeated.snapshot.nightOutcome, 'defeated');
});

test('snapshots and events are immutable, serializable scalar truth with zero-or-one conservation', () => {
  const controller = new ArchiveFirstNightController();
  const result = step(controller, 0).result;
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.snapshot), true);
  assert.equal(Object.isFrozen(result.events), true);
  assert.doesNotThrow(() => JSON.stringify(result));
  assert.equal(result.snapshot.availablePickupCount, 1);
  assert.equal(result.snapshot.carriedCount, 0);
  assert.equal(result.snapshot.placedBeaconCount, 0);
  assert.equal(result.snapshot.conservedResourceCount, 1);
  assert.throws(() => new ArchiveFirstNightController(state({
    resourceState: 'spent',
    beaconPlaced: false,
  })));
});
