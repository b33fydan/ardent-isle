// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  Color,
  InstancedMesh,
  Matrix4,
  Vector3,
} from 'three';

import {
  ARDENT_PALETTE,
  GROUNDED_ENEMY_INSTANCE_CAPACITY,
  GROUNDED_ENEMY_PALETTE_ROLES,
  GROUNDED_ENEMY_PART_INDEX,
  GroundedEnemyView,
  createVoxelMaterials,
} from '../src/style/index.ts';

const ENCOUNTER_ID = 'cinder-court';
const ENCOUNTER_DIGEST = 'cinder-court-v1:a015d63f';

function combatSocket(telegraphUpdate = 12, x = -31.5, y = 9.35, z = -28.5) {
  return {
    kind: 'fixed-combat-socket',
    id: 'cinder-court:watcher:ward',
    encounterId: ENCOUNTER_ID,
    encounterDigest: ENCOUNTER_DIGEST,
    enemyId: 'cinder-court:watcher',
    digest: 'combat-socket-v1:ward',
    socket: { x, y, z },
    ownerChunk: { x: -3, z: -3 },
    maxRange: 7,
    minAimDot: 0.82,
    maximumSocketAbove: 8,
    maximumSocketBelow: 3,
    enabled: true,
    telegraphUpdate,
    windowFirstUpdate: 6,
    windowLastUpdate: 35,
  };
}

function encounterSnapshot(
  phase,
  phaseUpdate = 0,
  socket = null,
  options = {},
) {
  return {
    encounterId: ENCOUNTER_ID,
    definitionDigest: ENCOUNTER_DIGEST,
    active: phase !== 'Dormant' && phase !== 'Defeated',
    enemy: {
      id: 'cinder-court:watcher',
      phase,
      phaseUpdate,
      position: options.position ?? { x: -31.5, y: 8, z: -28.5 },
      facing: options.facing ?? { x: 0, z: 1 },
      health: options.health ?? (phase === 'Defeated' ? 0 : 3),
      maxHealth: 3,
      attackSequenceId: 4,
      contactConsumed: false,
      defeated: phase === 'Defeated',
    },
    combatSocket: socket,
    hitstopRemainingUpdates: options.hitstopRemainingUpdates ?? 0,
    persistence: {
      status: phase === 'Defeated' ? 'matched' : 'fresh',
      defeated: phase === 'Defeated',
      quarantinedDigest: null,
    },
    stateDigest: `state:${phase}:${phaseUpdate}`,
  };
}

function transformAt(view, index) {
  const matrix = new Matrix4();
  view.mesh.getMatrixAt(index, matrix);
  return {
    matrix,
    position: new Vector3(matrix.elements[12], matrix.elements[13], matrix.elements[14]),
    scale: new Vector3(
      Math.abs(matrix.elements[0]),
      Math.abs(matrix.elements[5]),
      Math.abs(matrix.elements[10]),
    ),
  };
}

function colorAt(view, index) {
  const color = new Color();
  view.mesh.getColorAt(index, color);
  return color;
}

function assertClose(actual, expected, epsilon = 0.00001) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${actual} should be within ${epsilon} of ${expected}`,
  );
}

test('watcher is exactly one fixed-capacity strict-cuboid batch using caller resources', () => {
  const materials = createVoxelMaterials();
  const view = new GroundedEnemyView(materials.voxel);
  let sceneObjectCount = 0;
  view.object.traverse(() => {
    sceneObjectCount += 1;
  });

  assert.ok(view.mesh instanceof InstancedMesh);
  assert.equal(view.object, view.mesh);
  assert.equal(sceneObjectCount, 1);
  assert.equal(view.capacity, 20);
  assert.equal(GROUNDED_ENEMY_INSTANCE_CAPACITY, 20);
  assert.equal(view.mesh.instanceMatrix.count, 20);
  assert.equal(view.mesh.material, materials.voxel);
  assert.equal(view.mesh.geometry.type, 'BoxGeometry');
  assert.equal(view.mesh.geometry.getAttribute('position').count, 24);
  assert.equal(view.mesh.geometry.groups.length, 0);
  assert.equal(view.mesh.userData.strictVoxel, true);
  assert.equal(view.mesh.userData.axisAlignedCuboids, true);
  assert.ok(view.mesh.instanceColor, 'instance colors must be prewarmed in the constructor');
  assert.equal(view.mesh.instanceColor.count, 20);
  assert.deepEqual(GROUNDED_ENEMY_PALETTE_ROLES, [
    'basalt', 'basalt', 'stormSlate', 'stormSlate', 'stormSlate',
    'stormSlate', 'cinderStone', 'ochre', 'cinderStone', 'ember',
    'granite', 'granite', 'stormSlate', 'weatheredLeather',
    'ochre', 'ember', 'basalt', 'quartz', 'saltFoam', 'beacon',
  ]);

  const geometry = view.mesh.geometry;
  const material = view.mesh.material;
  const instanceColor = view.mesh.instanceColor;
  view.update(encounterSnapshot('Alert'));
  assert.equal(view.mesh.count, 17);
  assert.equal(view.activeCount, 17);
  assert.equal(view.mesh.geometry, geometry);
  assert.equal(view.mesh.material, material);
  assert.equal(view.mesh.instanceColor, instanceColor);

  let materialDisposeCount = 0;
  materials.voxel.addEventListener('dispose', () => {
    materialDisposeCount += 1;
  });
  view.dispose();
  assert.equal(materialDisposeCount, 0, 'view owns its unit geometry, not the shared material');
  materials.dispose();
  assert.equal(materialDisposeCount, 1);
});

test('every combat phase has a distinct, readable axis-aligned silhouette', () => {
  const materials = createVoxelMaterials();
  const view = new GroundedEnemyView(materials.voxel);
  const cases = [
    ['Alert', 0, null],
    ['Approach', 4, null],
    ['Telegraph', 18, combatSocket(18)],
    ['Active', 2, null],
    ['Recovery', 7, null],
    ['Staggered', 5, null],
    ['Defeated', 0, null],
  ];
  const signatures = new Set();

  for (const [phase, phaseUpdate, socket] of cases) {
    view.update(encounterSnapshot(phase, phaseUpdate, socket, {
      facing: { x: 0.6, z: 0.8 },
    }));
    const signature = [];
    for (let index = 0; index < GROUNDED_ENEMY_INSTANCE_CAPACITY; index += 1) {
      const { matrix } = transformAt(view, index);
      signature.push(...matrix.elements);
      assert.equal(matrix.elements[1], 0, `${phase} part ${index} must not rotate`);
      assert.equal(matrix.elements[2], 0, `${phase} part ${index} must not rotate`);
      assert.equal(matrix.elements[4], 0, `${phase} part ${index} must not rotate`);
      assert.equal(matrix.elements[6], 0, `${phase} part ${index} must not rotate`);
      assert.equal(matrix.elements[8], 0, `${phase} part ${index} must not rotate`);
      assert.equal(matrix.elements[9], 0, `${phase} part ${index} must not rotate`);
    }
    signatures.add(signature.join(','));
  }
  assert.equal(signatures.size, cases.length);

  view.update(encounterSnapshot('Alert'));
  const alertTorso = transformAt(view, GROUNDED_ENEMY_PART_INDEX.torso);
  const alertWeaponHead = transformAt(view, GROUNDED_ENEMY_PART_INDEX.strikerHead);
  assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.eye).getHex(), ARDENT_PALETTE.ember);

  view.update(encounterSnapshot('Telegraph', 18, combatSocket(18)));
  const telegraphWeaponHead = transformAt(view, GROUNDED_ENEMY_PART_INDEX.strikerHead);
  assert.ok(telegraphWeaponHead.position.x > alertWeaponHead.position.x + 0.8);
  assert.ok(telegraphWeaponHead.position.y > alertWeaponHead.position.y + 0.5);
  assertClose(telegraphWeaponHead.scale.x, 0.82);
  assertClose(telegraphWeaponHead.scale.y, 0.36);
  assertClose(telegraphWeaponHead.scale.z, 0.46);
  assert.equal(
    colorAt(view, GROUNDED_ENEMY_PART_INDEX.strikerHaft).getHex(),
    ARDENT_PALETTE.ochre,
  );

  view.update(encounterSnapshot('Active', 2));
  const activeWeaponHead = transformAt(view, GROUNDED_ENEMY_PART_INDEX.strikerHead);
  assert.ok(activeWeaponHead.position.z > telegraphWeaponHead.position.z + 1.4);
  const expectedActiveWarmth = new Color(ARDENT_PALETTE.ember)
    .lerp(new Color(ARDENT_PALETTE.beacon), 0.24);
  assert.equal(
    colorAt(view, GROUNDED_ENEMY_PART_INDEX.strikerHead).getHex(),
    expectedActiveWarmth.getHex(),
  );

  view.update(encounterSnapshot('Recovery', 7));
  const recoveryTorso = transformAt(view, GROUNDED_ENEMY_PART_INDEX.torso);
  const recoveryWeaponHead = transformAt(view, GROUNDED_ENEMY_PART_INDEX.strikerHead);
  assert.ok(recoveryTorso.position.y < alertTorso.position.y - 0.15);
  assert.ok(recoveryWeaponHead.position.y < alertWeaponHead.position.y - 0.7);

  view.update(encounterSnapshot('Staggered', 5));
  const staggeredTorso = transformAt(view, GROUNDED_ENEMY_PART_INDEX.torso);
  assert.ok(staggeredTorso.position.y < recoveryTorso.position.y - 0.15);
  assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.chestSeam).getHex(), ARDENT_PALETTE.beacon);

  view.update(encounterSnapshot('Defeated'));
  for (let index = 0; index < 17; index += 1) {
    const part = transformAt(view, index);
    assert.ok(part.position.y + part.scale.y * 0.5 <= 8.5, `collapsed part ${index} must stay low`);
  }
  assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.eye).getHex(), ARDENT_PALETTE.basalt);
  assert.equal(transformAt(view, GROUNDED_ENEMY_PART_INDEX.wardStem).scale.lengthSq(), 0);
  assert.equal(transformAt(view, GROUNDED_ENEMY_PART_INDEX.wardCrossbar).scale.lengthSq(), 0);
  assert.equal(transformAt(view, GROUNDED_ENEMY_PART_INDEX.wardSocket).scale.lengthSq(), 0);

  view.dispose();
  materials.dispose();
});

test('Ash Prowler reuses the one batch as a low broad unwarded silhouette', () => {
  const materials = createVoxelMaterials();
  const view = new GroundedEnemyView(materials.voxel);
  try {
    view.update(encounterSnapshot('Alert'));
    const watcherTorsoMatrix = transformAt(view, GROUNDED_ENEMY_PART_INDEX.torso).matrix.toArray();
    const watcherTorsoColor = colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex();
    const prowler = encounterSnapshot('Alert', 0, null, {
      position: { x: 1.5, y: 5, z: 9.5 },
      facing: { x: 0, z: -1 },
    });
    prowler.encounterId = 'archive-threshold:first-night';
    prowler.definitionDigest = 'first-night-v1:1df916ed';
    prowler.enemy.id = 'archive-threshold:ash-prowler';
    view.update(prowler, null, prowler.enemy, 0, 'ash-prowler');
    const torso = transformAt(view, GROUNDED_ENEMY_PART_INDEX.torso);
    assert.ok(torso.scale.x > torso.scale.y * 2.5, 'Prowler torso must read broad before color');
    assert.ok(torso.position.y < 6.1, 'Prowler silhouette must stay visibly below Watcher height');
    assert.equal(
      colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex(),
      ARDENT_PALETTE.seaGlass,
      'the broad body plane must separate coolly from Night ground and warm Beacon light',
    );
    assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.chestSeam).getHex(), ARDENT_PALETTE.quartz);
    assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.eye).getHex(), ARDENT_PALETTE.ember);
    assert.equal(view.mesh.count, 17);
    assert.equal(view.wardSocketVisible, false);
    assert.equal(view.mesh.userData.profile, 'ash-prowler');

    view.update({ ...prowler, enemy: { ...prowler.enemy, phase: 'Staggered' } }, null, {
      ...prowler.enemy,
      phase: 'Staggered',
    }, 0, 'ash-prowler');
    const staggeredTorso = transformAt(view, GROUNDED_ENEMY_PART_INDEX.torso);
    const staggeredHead = transformAt(view, GROUNDED_ENEMY_PART_INDEX.head);
    assert.ok(staggeredTorso.position.y > 5.7, 'pulse response must brace above the ground plane');
    assert.ok(staggeredHead.position.y > 5.9, 'pulse response head must remain attributable');
    assert.ok(staggeredTorso.scale.x > torso.scale.x, 'pulse response must widen the broad silhouette');
    assert.equal(
      colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex(),
      new Color(ARDENT_PALETTE.seaGlass).lerp(new Color(ARDENT_PALETTE.saltFoam), 0.30).getHex(),
    );
    assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.chestSeam).getHex(), ARDENT_PALETTE.saltFoam);
    assert.notEqual(
      colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex(),
      ARDENT_PALETTE.beacon,
      'cool target response must remain distinct from the warm pulse source',
    );

    view.update(encounterSnapshot('Alert'));
    assert.deepEqual(
      transformAt(view, GROUNDED_ENEMY_PART_INDEX.torso).matrix.toArray(),
      watcherTorsoMatrix,
      'switching profiles must not retain a Prowler pose in the Watcher',
    );
    assert.equal(
      colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex(),
      watcherTorsoColor,
      'switching profiles must preserve the established Watcher palette',
    );
  } finally {
    view.dispose();
    materials.dispose();
  }
});

test('approach motion is deterministic and quantized from fixed phase updates', () => {
  const materials = createVoxelMaterials();
  const view = new GroundedEnemyView(materials.voxel);
  view.update(encounterSnapshot('Approach', 0));
  const firstA = transformAt(view, GROUNDED_ENEMY_PART_INDEX.leftFoot).position.clone();
  const firstB = transformAt(view, GROUNDED_ENEMY_PART_INDEX.rightFoot).position.clone();
  view.update(encounterSnapshot('Approach', 3));
  const heldA = transformAt(view, GROUNDED_ENEMY_PART_INDEX.leftFoot).position.clone();
  view.update(encounterSnapshot('Approach', 4));
  const secondA = transformAt(view, GROUNDED_ENEMY_PART_INDEX.leftFoot).position.clone();
  const secondB = transformAt(view, GROUNDED_ENEMY_PART_INDEX.rightFoot).position.clone();

  assert.deepEqual(heldA.toArray(), firstA.toArray(), 'four updates share one chunky gait pose');
  assert.notEqual(secondA.z, firstA.z);
  assertClose(firstA.z + firstB.z, secondA.z + secondB.z);
  assert.equal(Math.sign(firstA.z - secondA.z), -Math.sign(firstB.z - secondB.z));

  view.update(encounterSnapshot('Approach', 4));
  assert.deepEqual(
    transformAt(view, GROUNDED_ENEMY_PART_INDEX.leftFoot).position.toArray(),
    secondA.toArray(),
    'same snapshot must reproduce the same pose',
  );
  view.dispose();
  materials.dispose();
});

test('ward presentation mirrors immutable socket truth and never retains a stale target', () => {
  const materials = createVoxelMaterials();
  const view = new GroundedEnemyView(materials.voxel);
  const firstSocket = combatSocket(6, -31.4, 9.35, -28.35);
  view.update(encounterSnapshot('Telegraph', 6, firstSocket));

  assert.equal(view.wardSocketVisible, true);
  assert.equal(view.wardSocketId, firstSocket.id);
  assert.equal(view.wardSocketDigest, firstSocket.digest);
  assert.equal(view.wardTelegraphUpdate, 6);
  assert.equal(view.mesh.count, GROUNDED_ENEMY_INSTANCE_CAPACITY);
  assert.equal(view.activeCount, GROUNDED_ENEMY_INSTANCE_CAPACITY);
  const stablePosition = view.wardSocketPosition;
  assert.ok(stablePosition);
  assertClose(stablePosition.x, firstSocket.socket.x);
  assertClose(stablePosition.y, firstSocket.socket.y);
  assertClose(stablePosition.z, firstSocket.socket.z);
  const pin = transformAt(view, GROUNDED_ENEMY_PART_INDEX.wardSocket);
  assertClose(pin.position.x, firstSocket.socket.x);
  assertClose(pin.position.y, firstSocket.socket.y);
  assertClose(pin.position.z, firstSocket.socket.z);
  assert.ok(pin.scale.lengthSq() > 0);
  const stem = transformAt(view, GROUNDED_ENEMY_PART_INDEX.wardStem);
  const crossbar = transformAt(view, GROUNDED_ENEMY_PART_INDEX.wardCrossbar);
  assertClose(stem.position.x, firstSocket.socket.x - 0.62);
  assertClose(stem.position.y, firstSocket.socket.y - 0.164);
  assertClose(stem.scale.x, 0.22);
  assertClose(stem.scale.y, 1.18 / 5);
  assertClose(crossbar.position.x, firstSocket.socket.x - 0.31);
  assertClose(crossbar.position.y, firstSocket.socket.y + 0.82 / 5);
  assertClose(crossbar.scale.x, 1.10);
  assertClose(crossbar.scale.y, 0.24);
  assertClose(pin.scale.x, 0.34 * (0.90 + 1 * 0.22));
  assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.wardStem).getHex(), ARDENT_PALETTE.quartz);
  assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.wardCrossbar).getHex(), ARDENT_PALETTE.saltFoam);
  assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.wardSocket).getHex(), ARDENT_PALETTE.beacon);

  const movedSocket = combatSocket(20, -30.9, 9.35, -27.8);
  view.update(encounterSnapshot('Telegraph', 20, movedSocket));
  assert.equal(view.wardSocketPosition, stablePosition, 'presentation reuses one vector');
  assertClose(stablePosition.x, movedSocket.socket.x);
  assertClose(stablePosition.z, movedSocket.socket.z);

  const alignedPreCommitSocket = combatSocket(6, -32.1, 9.4, -29.1);
  view.update(
    encounterSnapshot('Telegraph', 7, movedSocket),
    alignedPreCommitSocket,
  );
  assert.equal(view.wardTelegraphUpdate, 6, 'explicit targeting truth owns the presented ward update');
  assertClose(stablePosition.x, alignedPreCommitSocket.socket.x);
  assertClose(stablePosition.z, alignedPreCommitSocket.socket.z);

  view.update(encounterSnapshot('Telegraph', 36, movedSocket), null);
  assert.equal(view.wardSocketVisible, false, 'an explicitly closed ward cannot leak post-commit socket truth');

  view.update(encounterSnapshot('Staggered', 0, null));
  assert.equal(view.wardSocketVisible, false);
  assert.equal(view.wardSocketPosition, null);
  assert.equal(view.wardSocketId, null);
  assert.equal(view.wardSocketDigest, null);
  assert.equal(view.wardTelegraphUpdate, -1);
  assert.equal(view.mesh.userData.wardSocketId, null);
  assert.equal(transformAt(view, GROUNDED_ENEMY_PART_INDEX.wardStem).scale.lengthSq(), 0);
  assert.equal(transformAt(view, GROUNDED_ENEMY_PART_INDEX.wardCrossbar).scale.lengthSq(), 0);
  assert.equal(transformAt(view, GROUNDED_ENEMY_PART_INDEX.wardSocket).scale.lengthSq(), 0);

  view.dispose();
  materials.dispose();
});

test('enemy damage confirmation holds an eight-update two-level value flash', () => {
  const materials = createVoxelMaterials();
  const view = new GroundedEnemyView(materials.voxel);
  const base = new Color(ARDENT_PALETTE.cinderStone);
  const flash = new Color(ARDENT_PALETTE.saltFoam);

  view.update(encounterSnapshot('Approach', 0, null), null, undefined, 8);
  assert.equal(
    colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex(),
    base.clone().lerp(flash, 0.75).getHex(),
  );
  view.update(encounterSnapshot('Approach', 0, null), null, undefined, 5);
  assert.equal(
    colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex(),
    base.clone().lerp(flash, 0.75).getHex(),
  );
  view.update(encounterSnapshot('Approach', 0, null), null, undefined, 4);
  assert.equal(
    colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex(),
    base.clone().lerp(flash, 0.40).getHex(),
  );
  view.update(encounterSnapshot('Approach', 0, null), null, undefined, 1);
  assert.equal(
    colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex(),
    base.clone().lerp(flash, 0.40).getHex(),
  );
  view.update(encounterSnapshot('Approach', 0, null), null, undefined, 0);
  assert.equal(colorAt(view, GROUNDED_ENEMY_PART_INDEX.torso).getHex(), base.getHex());

  view.dispose();
  materials.dispose();
});

test('repeated updates reuse the batch, geometry, material, and instance buffers', () => {
  const materials = createVoxelMaterials();
  const view = new GroundedEnemyView(materials.voxel);
  const mesh = view.mesh;
  const geometry = view.mesh.geometry;
  const material = view.mesh.material;
  const matrixBuffer = view.mesh.instanceMatrix.array;
  const colorAttribute = view.mesh.instanceColor;
  const colorBuffer = view.mesh.instanceColor.array;
  const phases = ['Dormant', 'Alert', 'Approach', 'Telegraph', 'Active', 'Recovery', 'Staggered', 'Defeated'];

  for (let update = 0; update < 256; update += 1) {
    const phase = phases[update % phases.length];
    view.update(encounterSnapshot(
      phase,
      update % 42,
      phase === 'Telegraph' ? combatSocket(6 + (update % 30)) : null,
      {
        facing: { x: update % 2 === 0 ? 1 : 0, z: update % 2 === 0 ? 0 : 1 },
        hitstopRemainingUpdates: update % 11 === 0 ? 2 : 0,
      },
    ));
  }

  assert.equal(view.mesh, mesh);
  assert.equal(view.mesh.geometry, geometry);
  assert.equal(view.mesh.material, material);
  assert.equal(view.mesh.instanceMatrix.array, matrixBuffer);
  assert.equal(view.mesh.instanceColor, colorAttribute);
  assert.equal(view.mesh.instanceColor.array, colorBuffer);
  assert.equal(view.mesh.children.length, 0);
  assert.equal(view.mesh.count, 17);
  assert.equal(view.activeCount, 17);

  view.clear();
  assert.equal(view.mesh.visible, false);
  assert.equal(view.mesh.count, 0);
  assert.equal(view.activeCount, 0);
  assert.equal(view.wardSocketPosition, null);
  view.dispose();
  materials.dispose();
});
