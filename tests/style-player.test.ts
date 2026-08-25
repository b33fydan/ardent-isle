// @ts-nocheck -- Node 22 runs stripped TypeScript; the browser bundle does not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GreaterDepth, InstancedMesh, Mesh } from 'three';

import {
  PlayerView,
  WAYFARER_PRESENTATION_SCALE,
} from '../src/player/PlayerView.ts';
import {
  ARDENT_PALETTE,
  CuboidGeometryCache,
  createVoxelMaterials,
} from '../src/style/index.ts';

test('Wayfarer silhouette uses only strict cuboids and shared resources', () => {
  assert.equal(WAYFARER_PRESENTATION_SCALE, 1.3);
  const cache = new CuboidGeometryCache();
  const materials = createVoxelMaterials();
  const player = new PlayerView({
    material: materials.voxel,
    occlusionMaterial: materials.occludedWayfarer,
    geometryCache: cache,
  });
  let meshCount = 0;
  let cueCount = 0;
  let representedCuePartCount = 0;

  player.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    meshCount += 1;
    assert.equal(child.geometry.type, 'BoxGeometry');
    assert.equal(child.userData.strictVoxel, true);
    if (child.userData.occlusionCue === 'greater-depth-only') {
      cueCount += 1;
      representedCuePartCount += child instanceof InstancedMesh ? child.count : 1;
      assert.equal(child.material, materials.occludedWayfarer);
      assert.equal(child.castShadow, false);
      assert.equal(child.receiveShadow, false);
      assert.equal(child.renderOrder, 1_000);
    } else {
      assert.equal(child.material, materials.voxel);
    }
  });

  assert.ok(meshCount >= 12, 'silhouette should read as a constructed figure');
  assert.equal(cueCount, 3, 'mask, torso, and the boot batch receive depth cues');
  assert.equal(representedCuePartCount, 4, 'the batched cue still represents both boots');
  const boots = player.getObjectByName('Ardent/Wayfarer/Boots');
  assert.ok(boots instanceof InstancedMesh);
  assert.equal(boots.count, 2);
  assert.ok(cache.size < meshCount, 'geometry roles should be shared between parts');
  assert.equal(player.getObjectByName('Ardent/Wayfarer/LeftArmPivot')?.children.length, 1);

  player.dispose();
  assert.ok(cache.size > 0, 'the caller-owned cache remains caller-owned');
  cache.dispose();
  materials.dispose();
});

test('Wayfarer occlusion cues are depth-only clones with caller-owned resources', () => {
  const cache = new CuboidGeometryCache();
  const materials = createVoxelMaterials();
  const player = new PlayerView({
    material: materials.voxel,
    occlusionMaterial: materials.occludedWayfarer,
    geometryCache: cache,
  });

  assert.equal(materials.occludedWayfarer.depthTest, true);
  assert.equal(materials.occludedWayfarer.depthWrite, false);
  assert.equal(materials.occludedWayfarer.depthFunc, GreaterDepth);
  assert.equal(materials.occludedWayfarer.transparent, true);
  assert.equal(materials.occludedWayfarer.polygonOffset, true);
  assert.equal(materials.occludedWayfarer.polygonOffsetFactor, -32);
  assert.equal(materials.occludedWayfarer.polygonOffsetUnits, -32);

  const cues: Mesh[] = [];
  player.traverse((child) => {
    if (child instanceof Mesh && child.userData.occlusionCue === 'greater-depth-only') cues.push(child);
  });
  assert.equal(cues.length, 3);
  assert.equal(cues.reduce(
    (count, cue) => count + (cue instanceof InstancedMesh ? cue.count : 1),
    0,
  ), 4);
  for (const cue of cues) {
    const sourceName = cue.name.replace('/OcclusionCue', '');
    const source = player.getObjectByName(sourceName);
    assert.ok(source instanceof Mesh, `${sourceName} source should exist`);
    assert.equal(cue.geometry, source.geometry, 'cue must share source geometry');
    assert.notEqual(cue.material, source.material, 'cue must not mutate the normal material');
  }

  let materialDisposeCount = 0;
  materials.occludedWayfarer.addEventListener('dispose', () => {
    materialDisposeCount += 1;
  });
  player.dispose();
  assert.equal(materialDisposeCount, 0, 'PlayerView does not own the shared cue material');
  assert.ok(cache.size > 0, 'PlayerView does not own the shared cuboid cache');
  cache.dispose();
  materials.dispose();
  assert.equal(materialDisposeCount, 1, 'the shared material set disposes the cue once');
});

test('Wayfarer gait articulates pivots and follows an absolute heading', () => {
  const materials = createVoxelMaterials();
  const player = new PlayerView({ material: materials.voxel });
  const leftArm = player.getObjectByName('Ardent/Wayfarer/LeftArmPivot');
  const rightArm = player.getObjectByName('Ardent/Wayfarer/RightArmPivot');
  assert.ok(leftArm);
  assert.ok(rightArm);

  for (let frame = 0; frame < 12; frame += 1) {
    player.update(1 / 60, { moveSpeed: 4.2, facingRadians: Math.PI * 0.25 });
  }

  assert.equal(player.rotation.y, Math.PI * 0.25);
  assert.notEqual(leftArm.rotation.x, 0);
  assert.equal(Math.sign(leftArm.rotation.x), -Math.sign(rightArm.rotation.x));

  player.dispose();
  materials.dispose();
});

test('Wayfarer grapple states remain strict-cuboid poses with distinct silhouettes', () => {
  const materials = createVoxelMaterials();
  const player = new PlayerView({ material: materials.voxel });
  const leftArm = player.getObjectByName('Ardent/Wayfarer/LeftArmPivot');
  const leftLeg = player.getObjectByName('Ardent/Wayfarer/LeftLegPivot');
  assert.ok(leftArm);
  assert.ok(leftLeg);

  player.update(1 / 60, {
    moveSpeed: 0,
    facingRadians: 0,
    grounded: false,
    actionState: 'pulling',
    actionProgress: 0.5,
  });
  assert.ok(leftArm.rotation.x < -1);
  assert.ok(leftLeg.rotation.x < -0.3);

  player.update(1 / 60, {
    moveSpeed: 0,
    facingRadians: 0,
    grounded: true,
    actionState: 'landing',
    actionProgress: 1,
  });
  assert.ok(leftLeg.rotation.x > 0.4);

  player.traverse((child) => {
    if (child instanceof Mesh) assert.equal(child.userData.strictVoxel, true);
  });
  player.dispose();
  materials.dispose();
});

test('Wayfarer combat states map to distinct readable poses without new scene resources', () => {
  const cache = new CuboidGeometryCache();
  const materials = createVoxelMaterials();
  const player = new PlayerView({
    material: materials.voxel,
    occlusionMaterial: materials.occludedWayfarer,
    geometryCache: cache,
  });
  const motionRoot = player.getObjectByName('Ardent/WayfarerMotion');
  const leftArm = player.getObjectByName('Ardent/Wayfarer/LeftArmPivot');
  const rightArm = player.getObjectByName('Ardent/Wayfarer/RightArmPivot');
  const leftLeg = player.getObjectByName('Ardent/Wayfarer/LeftLegPivot');
  const rightLeg = player.getObjectByName('Ardent/Wayfarer/RightLegPivot');
  assert.ok(motionRoot);
  assert.ok(leftArm);
  assert.ok(rightArm);
  assert.ok(leftLeg);
  assert.ok(rightLeg);

  const objectsBefore = [];
  const geometriesBefore = new Set();
  const materialsBefore = new Set();
  player.traverse((object) => {
    objectsBefore.push(object);
    if (!(object instanceof Mesh)) return;
    geometriesBefore.add(object.geometry);
    materialsBefore.add(object.material);
  });
  const cacheSizeBefore = cache.size;

  for (let update = 0; update < 8; update += 1) {
    player.update(1 / 60, {
      moveSpeed: 0,
      facingRadians: 0,
      actionState: 'attackwindup',
      actionProgress: update / 7,
      attackStep: 1,
      playerHealth: 3,
      combatActive: true,
    });
  }
  assert.ok(rightArm.rotation.x < leftArm.rotation.x - 0.5, 'step one coils the weapon-side arm');
  assert.ok(motionRoot.rotation.x > 0, 'windup leans away from the strike');
  assert.equal(rightArm.scale.y, 1.28, 'windup lengthens only the striking side');
  assert.equal(leftArm.scale.y, 1);
  assert.equal(materials.occludedWayfarer.color.getHex(), ARDENT_PALETTE.ember);

  player.update(1 / 60, {
    moveSpeed: 0,
    facingRadians: 0,
    actionState: 'attackactive',
    actionProgress: 0.5,
    attackStep: 1,
    playerHealth: 3,
    combatActive: true,
  });
  assert.ok(rightArm.rotation.x < -1.4);
  assert.ok(leftArm.rotation.x > 0.4);
  assert.ok(motionRoot.rotation.x < 0, 'active beat commits the center mass forward');
  assert.equal(rightArm.scale.y, 1.52);
  assert.equal(leftArm.scale.y, 1);

  player.update(1 / 60, {
    moveSpeed: 0,
    facingRadians: 0,
    actionState: 'attackactive',
    actionProgress: 0.5,
    attackStep: 2,
    playerHealth: 3,
    combatActive: true,
  });
  assert.ok(leftArm.rotation.x < -1.4, 'step two reverses the readable strike side');
  assert.ok(rightArm.rotation.x > 0.4);
  assert.equal(leftArm.scale.y, 1.52);
  assert.equal(rightArm.scale.y, 1);

  player.update(1 / 60, {
    moveSpeed: 0,
    facingRadians: 0,
    actionState: 'attackrecovery',
    actionProgress: 0.5,
    attackStep: 2,
    playerHealth: 3,
    combatActive: true,
  });
  assert.notEqual(leftLeg.rotation.x, rightLeg.rotation.x);
  assert.equal(leftArm.scale.y, 1.18);

  player.update(1 / 60, {
    moveSpeed: 0,
    facingRadians: 0,
    actionState: 'dodging',
    actionProgress: 0.5,
    playerHealth: 3,
  });
  assert.ok(leftArm.rotation.x > 0.6);
  assert.ok(leftLeg.rotation.x < -0.4);
  assert.ok(motionRoot.position.y < 0, 'dodge compresses the silhouette');

  player.update(1 / 60, {
    moveSpeed: 0,
    facingRadians: 0,
    actionState: 'hitstun',
    actionProgress: 0.5,
    playerHealth: 2,
  });
  assert.ok(leftArm.rotation.z < -0.4);
  assert.ok(rightArm.rotation.z > 0.4);
  assert.ok(motionRoot.rotation.x > 0.25, 'hitstun recoils the center mass');
  assert.deepEqual(motionRoot.scale.toArray(), [1.18, 0.8, 1.1]);
  assert.ok(motionRoot.rotation.z > 0.25);
  assert.ok(motionRoot.position.y < -0.1);
  assert.equal(motionRoot.position.z, 0.18);

  player.update(1 / 60, {
    moveSpeed: 0,
    facingRadians: 0,
    grounded: false,
    actionState: 'recovering',
    actionProgress: 0.5,
    playerHealth: 0,
  });
  assert.ok(motionRoot.position.y < -0.2, 'zero-health court recovery settles low');
  assert.ok(motionRoot.rotation.z >= 0.5, 'zero-health recovery is not the ordinary fall recovery pose');
  assert.deepEqual(motionRoot.scale.toArray(), [1.16, 0.68, 1.08]);

  const zeroHealthRotation = motionRoot.rotation.z;
  player.update(1 / 60, {
    moveSpeed: 0,
    facingRadians: 0,
    grounded: false,
    actionState: 'recovering',
    actionProgress: 0.5,
    playerHealth: 3,
    combatActive: false,
  });
  assert.notEqual(motionRoot.rotation.z, zeroHealthRotation);
  assert.ok(Math.abs(motionRoot.rotation.z) < 0.01, 'ordinary recovery keeps its Slice 2A silhouette');
  assert.deepEqual(motionRoot.scale.toArray(), [1, 1, 1]);
  assert.equal(materials.occludedWayfarer.color.getHex(), ARDENT_PALETTE.beacon);

  const objectsAfter = [];
  const geometriesAfter = new Set();
  const materialsAfter = new Set();
  player.traverse((object) => {
    objectsAfter.push(object);
    if (!(object instanceof Mesh)) return;
    geometriesAfter.add(object.geometry);
    materialsAfter.add(object.material);
    assert.equal(object.userData.strictVoxel, true);
  });
  assert.deepEqual(objectsAfter, objectsBefore, 'pose updates retain the fixed scene-object set');
  assert.deepEqual(geometriesAfter, geometriesBefore, 'pose updates allocate no geometry');
  assert.deepEqual(materialsAfter, materialsBefore, 'pose updates allocate no material');
  assert.equal(cache.size, cacheSizeBefore);

  player.dispose();
  cache.dispose();
  materials.dispose();
});
