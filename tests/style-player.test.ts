// @ts-nocheck -- Node 22 runs stripped TypeScript; the browser bundle does not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GreaterDepth, Mesh } from 'three';

import {
  PlayerView,
  WAYFARER_PRESENTATION_SCALE,
} from '../src/player/PlayerView.ts';
import { CuboidGeometryCache, createVoxelMaterials } from '../src/style/index.ts';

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

  player.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    meshCount += 1;
    assert.equal(child.geometry.type, 'BoxGeometry');
    assert.equal(child.userData.strictVoxel, true);
    if (child.userData.occlusionCue === 'greater-depth-only') {
      cueCount += 1;
      assert.equal(child.material, materials.occludedWayfarer);
      assert.equal(child.castShadow, false);
      assert.equal(child.receiveShadow, false);
      assert.equal(child.renderOrder, 1_000);
    } else {
      assert.equal(child.material, materials.voxel);
    }
  });

  assert.ok(meshCount >= 12, 'silhouette should read as a constructed figure');
  assert.equal(cueCount, 4, 'only mask, torso, and both boots receive depth cues');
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
  assert.equal(cues.length, 4);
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
