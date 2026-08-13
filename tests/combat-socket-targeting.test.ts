// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from "node:assert/strict";
import test from "node:test";

import {
  COMBAT_SOCKET_REVALIDATION_FAILURE_REASONS,
  COMBAT_SOCKET_TARGETING_DEFAULTS,
  COMBAT_SOCKET_TARGET_REJECTION_REASONS,
  arbitrateGrappleTarget,
  createLockedCombatCable,
  evaluateCombatSocketTarget,
  revalidateLockedCombatCable,
} from "../src/combat/index.ts";
import { sampleLockedCableFlight } from "../src/grapple/index.ts";

const PLAYER_CHEST = Object.freeze({ x: 0, y: 1.35, z: 0 });
const AIM_EAST = Object.freeze({ x: 1, z: 0 });
const EMPTY_OCCUPANCY = Object.freeze({ isSolidVoxel: () => false });

function combatSocket(overrides = {}) {
  return {
    kind: "fixed-combat-socket",
    id: "cinder-warden:ward",
    encounterId: "cinder-court",
    encounterDigest: "cinder-court-v1:a015d63f",
    enemyId: "cinder-warden",
    digest: "combat-socket-v1:416f7e5b",
    socket: { x: 7, y: 1.35, z: 0 },
    ownerChunk: { x: -3, z: -3 },
    maxRange: 7,
    minAimDot: 0.82,
    maximumSocketAbove: 8,
    maximumSocketBelow: 3,
    enabled: true,
    telegraphUpdate: 6,
    windowFirstUpdate: 6,
    windowLastUpdate: 35,
    ...overrides,
  };
}

function encounter(overrides = {}) {
  const enemy = {
    id: "cinder-warden",
    phase: "Telegraph",
    phaseUpdate: 6,
    position: { x: 7, y: 0, z: 0 },
    facing: { x: -1, z: 0 },
    health: 3,
    maxHealth: 3,
    attackSequenceId: 1,
    contactConsumed: false,
    defeated: false,
    ...(overrides.enemy ?? {}),
  };
  return {
    encounterId: "cinder-court",
    definitionDigest: "cinder-court-v1:a015d63f",
    fixedUpdate: 100,
    resident: true,
    entryEligible: false,
    hitstopActive: false,
    hitstopRemainingUpdates: 0,
    enemy,
    enemyContact: null,
    combatSocket: Object.hasOwn(overrides, "combatSocket")
      ? overrides.combatSocket
      : combatSocket(),
    stateDigest: "combat-runtime-v1:8b7f",
    ...overrides,
    enemy,
  };
}

function evaluate(encounterSnapshot = encounter(), overrides = {}) {
  return evaluateCombatSocketTarget({
    playerChest: PLAYER_CHEST,
    aimWorld: AIM_EAST,
    occupancy: EMPTY_OCCUPANCY,
    encounter: encounterSnapshot,
    ...overrides,
  });
}

test("combat socket defaults and closed reason vocabularies are exact", () => {
  assert.deepEqual(COMBAT_SOCKET_TARGETING_DEFAULTS, {
    maximumHorizontalRange: 7,
    minimumAimDot: 0.82,
    maximumSocketAbove: 8,
    maximumSocketBelow: 3,
    lineOfSightStep: 0.25,
  });
  assert.deepEqual(COMBAT_SOCKET_TARGET_REJECTION_REASONS, [
    "no-window",
    "disabled",
    "target-unavailable",
    "out-of-range",
    "outside-cone",
    "vertical-out-of-range",
    "occluded",
  ]);
  assert.deepEqual(COMBAT_SOCKET_REVALIDATION_FAILURE_REASONS, [
    "none",
    "target-unavailable",
    "occluded",
  ]);
  assert.equal(
    new Set(COMBAT_SOCKET_TARGET_REJECTION_REASONS).size,
    COMBAT_SOCKET_TARGET_REJECTION_REASONS.length,
  );
});

test("a live current socket is deterministic, immutable, JSON-safe, and scored for diagnostics", () => {
  const source = encounter();
  const result = evaluate(source);
  assert.equal(result.eligible, true);
  assert.deepEqual(result.rejectionReasons, []);
  assert.equal(result.targetId, "cinder-warden:ward");
  assert.equal(result.targetDigest, "combat-socket-v1:416f7e5b");
  assert.deepEqual(result.score, [-10_000, 4_900, "cinder-warden:ward"]);
  assert.equal(result.diagnostics.windowOpen, true);
  assert.equal(result.diagnostics.horizontalDistance, 7);
  assert.equal(result.diagnostics.verticalOffset, 0);
  assert.equal(result.diagnostics.lineOfSightStep, 0.25);
  assert.ok(result.diagnostics.lineOfSightSamples > 0);
  assert.ok(Object.isFrozen(result));
  assert.ok(Object.isFrozen(result.definition));
  assert.ok(Object.isFrozen(result.definition.socket));
  assert.ok(Object.isFrozen(result.score));

  const roundTrip = evaluate(JSON.parse(JSON.stringify(source)));
  assert.equal(JSON.stringify(roundTrip), JSON.stringify(result));
  assert.deepEqual(roundTrip, result);
  assert.equal(JSON.stringify(result).includes("isSolidVoxel"), false);

  const reordered = encounter({
    combatSocket: {
      windowLastUpdate: 35,
      telegraphUpdate: 6,
      enabled: true,
      maximumSocketBelow: 3,
      maximumSocketAbove: 8,
      minAimDot: 0.82,
      maxRange: 7,
      ownerChunk: { z: -3, x: -3 },
      socket: { z: 0, y: 1.35, x: 7 },
      digest: "combat-socket-v1:416f7e5b",
      enemyId: "cinder-warden",
      encounterDigest: "cinder-court-v1:a015d63f",
      encounterId: "cinder-court",
      id: "cinder-warden:ward",
      kind: "fixed-combat-socket",
      windowFirstUpdate: 6,
    },
  });
  assert.equal(JSON.stringify(evaluate(reordered)), JSON.stringify(result));
});

test("null window returns only no-window and cannot leak prior target diagnostics", () => {
  const result = evaluate(encounter({
    resident: false,
    enemy: { phase: "Defeated", phaseUpdate: 999, health: 0, defeated: true },
    combatSocket: null,
  }));
  assert.deepEqual(result, {
    definition: null,
    targetId: null,
    targetDigest: null,
    eligible: false,
    rejectionReasons: ["no-window"],
    score: null,
    diagnostics: null,
  });
});

test("range, aim dot, vertical offset, and ward window boundaries are inclusive", () => {
  const aimAtBoundary = { x: 0.82, z: Math.sqrt(1 - 0.82 ** 2) };
  assert.equal(evaluate(encounter(), { aimWorld: aimAtBoundary }).eligible, true);

  for (const update of [6, 35]) {
    const boundary = encounter({
      enemy: { phaseUpdate: update },
      combatSocket: combatSocket({ telegraphUpdate: update }),
    });
    assert.equal(evaluate(boundary).eligible, true, `window update ${update}`);
  }

  const above = encounter({
    combatSocket: combatSocket({ socket: { x: 7, y: PLAYER_CHEST.y + 8, z: 0 } }),
  });
  const below = encounter({
    combatSocket: combatSocket({ socket: { x: 7, y: PLAYER_CHEST.y - 3, z: 0 } }),
  });
  assert.equal(evaluate(above).eligible, true);
  assert.equal(evaluate(below).eligible, true);

  const failures = [
    [
      encounter({
        enemy: { position: { x: 7.000_001, y: 0, z: 0 } },
        combatSocket: combatSocket({ socket: { x: 7.000_001, y: 1.35, z: 0 } }),
      }),
      AIM_EAST,
      "out-of-range",
    ],
    [encounter(), { x: 0.819, z: Math.sqrt(1 - 0.819 ** 2) }, "outside-cone"],
    [
      encounter({
        combatSocket: combatSocket({ socket: { x: 7, y: PLAYER_CHEST.y + 8.000_001, z: 0 } }),
      }),
      AIM_EAST,
      "vertical-out-of-range",
    ],
    [
      encounter({
        combatSocket: combatSocket({ socket: { x: 7, y: PLAYER_CHEST.y - 3.000_001, z: 0 } }),
      }),
      AIM_EAST,
      "vertical-out-of-range",
    ],
  ];
  for (const [snapshot, aimWorld, reason] of failures) {
    const result = evaluate(snapshot, { aimWorld });
    assert.equal(result.eligible, false, reason);
    assert.ok(result.rejectionReasons.includes(reason), reason);
  }

  for (const update of [5, 36]) {
    const staleWindowFact = encounter({
      enemy: { phaseUpdate: update },
      combatSocket: combatSocket({ telegraphUpdate: update }),
    });
    assert.deepEqual(evaluate(staleWindowFact).rejectionReasons, ["target-unavailable"]);
  }
});

test("disabled, resident, source, digest, and current enemy snapshot gates are explicit", () => {
  const cases = [
    [encounter({ combatSocket: combatSocket({ enabled: false }) }), ["disabled"]],
    [encounter({ resident: false }), ["target-unavailable"]],
    [
      encounter({ combatSocket: combatSocket({ encounterId: "other-court" }) }),
      ["target-unavailable"],
    ],
    [
      encounter({ combatSocket: combatSocket({ encounterDigest: "stale-digest" }) }),
      ["target-unavailable"],
    ],
    [
      encounter({ combatSocket: combatSocket({ enemyId: "other-enemy" }) }),
      ["target-unavailable"],
    ],
    [encounter({ enemy: { phase: "Active" } }), ["target-unavailable"]],
    [encounter({ enemy: { phaseUpdate: 7 } }), ["target-unavailable"]],
    [
      encounter({ enemy: { health: 0, defeated: true } }),
      ["target-unavailable"],
    ],
    [
      encounter({
        combatSocket: combatSocket({ socket: { x: 6.9, y: 1.35, z: 0 } }),
      }),
      ["target-unavailable"],
    ],
    [encounter({ combatSocket: combatSocket({ maxRange: 8 }) }), ["target-unavailable"]],
  ];
  for (const [snapshot, expected] of cases) {
    const result = evaluate(snapshot);
    assert.equal(result.eligible, false);
    assert.deepEqual(result.rejectionReasons, expected);
  }
});

test("LOS uses the shared 0.25 maximum step and reports deterministic occlusion", () => {
  const blocked = Object.freeze({
    isSolidVoxel: (x, y, z) => x === 3 && y === 1 && z === 0,
  });
  const first = evaluate(encounter(), { occupancy: blocked });
  const second = evaluate(JSON.parse(JSON.stringify(encounter())), { occupancy: blocked });
  assert.equal(first.eligible, false);
  assert.deepEqual(first.rejectionReasons, ["occluded"]);
  assert.equal(first.diagnostics.lineOfSightStep, 0.25);
  assert.deepEqual(first.diagnostics.blockedVoxel, { x: 3, y: 1, z: 0 });
  assert.equal(JSON.stringify(first), JSON.stringify(second));
});

test("eligible combat is categorical priority and every ineligible result preserves fixed identity", () => {
  const fixed = Object.freeze({
    failureReason: "none",
    selected: Object.freeze({ anchorId: "span-return" }),
    evaluations: Object.freeze([]),
  });
  const fixedBytes = JSON.stringify(fixed);
  const selected = arbitrateGrappleTarget(fixed, evaluate());
  assert.notStrictEqual(selected, fixed);
  assert.equal(selected.kind, "fixed-combat-socket");
  assert.equal(selected.definition.id, "cinder-warden:ward");

  for (const rejected of [
    evaluate(encounter({ combatSocket: null })),
    evaluate(encounter({ resident: false })),
    evaluate(encounter(), { aimWorld: { x: -1, z: 0 } }),
  ]) {
    const fallback = arbitrateGrappleTarget(fixed, rejected);
    assert.strictEqual(fallback, fixed);
    assert.equal(JSON.stringify(fallback), fixedBytes);
  }
});

test("combat cable locks immutable ID/digest/socket and rejects an ineligible evaluation", () => {
  const snapshot = encounter();
  const evaluation = evaluate(snapshot);
  const lock = createLockedCombatCable({
    evaluation,
    start: { x: 0, y: 0, z: 0 },
  });
  assert.equal(lock.targetId, "cinder-warden:ward");
  assert.equal(lock.targetDigest, "combat-socket-v1:416f7e5b");
  assert.equal(lock.flight.targetId, lock.targetId);
  assert.deepEqual(lock.flight.socket, lock.socket);
  assert.ok(Object.isFrozen(lock));
  assert.ok(Object.isFrozen(lock.socket));
  assert.ok(Object.isFrozen(lock.flight));
  assert.deepEqual(sampleLockedCableFlight(lock.flight, 0).position, { x: 0, y: 0, z: 0 });

  snapshot.combatSocket.id = "replacement";
  snapshot.combatSocket.socket.x = 2;
  assert.equal(lock.targetId, "cinder-warden:ward");
  assert.deepEqual(lock.socket, { x: 7, y: 1.35, z: 0 });
  assert.throws(
    () => createLockedCombatCable({
      evaluation: evaluate(encounter({ combatSocket: null })),
      start: PLAYER_CHEST,
    }),
    /eligible current-window/,
  );
});

test("locked revalidation never retargets and returns only unavailable or occluded failures", () => {
  const lock = createLockedCombatCable({
    evaluation: evaluate(),
    start: { x: 0, y: 0, z: 0 },
  });
  assert.equal(revalidateLockedCombatCable({
    lock,
    playerChest: PLAYER_CHEST,
    occupancy: EMPTY_OCCUPANCY,
    encounter: encounter(),
  }).failureReason, "none");

  const nextLegalWindowUpdate = encounter({
    enemy: { phaseUpdate: 7 },
    combatSocket: combatSocket({ telegraphUpdate: 7 }),
  });
  assert.equal(revalidateLockedCombatCable({
    lock,
    playerChest: PLAYER_CHEST,
    occupancy: EMPTY_OCCUPANCY,
    encounter: nextLegalWindowUpdate,
  }).failureReason, "none");

  const unavailable = [
    encounter({ combatSocket: null }),
    encounter({ resident: false }),
    encounter({ combatSocket: combatSocket({ id: "other:ward" }) }),
    encounter({ combatSocket: combatSocket({ digest: "combat-socket-v1:replacement" }) }),
    encounter({
      enemy: { position: { x: 6.5, y: 0, z: 0 } },
      combatSocket: combatSocket({ socket: { x: 6.5, y: 1.35, z: 0 } }),
    }),
    encounter({
      enemy: { phaseUpdate: 36 },
      combatSocket: combatSocket({ telegraphUpdate: 36 }),
    }),
  ];
  for (const current of unavailable) {
    const result = revalidateLockedCombatCable({
      lock,
      playerChest: PLAYER_CHEST,
      occupancy: EMPTY_OCCUPANCY,
      encounter: current,
    });
    assert.deepEqual(result, {
      failureReason: "target-unavailable",
      lineOfSightSamples: 0,
      blockedVoxel: null,
    });
  }

  const occluded = revalidateLockedCombatCable({
    lock,
    playerChest: PLAYER_CHEST,
    occupancy: { isSolidVoxel: (x, y, z) => x === 3 && y === 1 && z === 0 },
    encounter: encounter(),
  });
  assert.equal(occluded.failureReason, "occluded");
  assert.ok(occluded.lineOfSightSamples > 0);
  assert.deepEqual(occluded.blockedVoxel, { x: 3, y: 1, z: 0 });
});
