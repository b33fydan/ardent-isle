// @ts-nocheck -- Node 22 runs stripped TypeScript; the browser bundle does not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Mesh } from 'three';

import { PlayerView } from '../src/player/PlayerView.ts';
import { CuboidGeometryCache, createVoxelMaterials } from '../src/style/index.ts';

test('Wayfarer silhouette uses only strict cuboids and shared resources', () => {
  const cache = new CuboidGeometryCache();
  const materials = createVoxelMaterials();
  const player = new PlayerView({ material: materials.voxel, geometryCache: cache });
  let meshCount = 0;

  player.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    meshCount += 1;
    assert.equal(child.geometry.type, 'BoxGeometry');
    assert.equal(child.material, materials.voxel);
    assert.equal(child.userData.strictVoxel, true);
  });

  assert.ok(meshCount >= 12, 'silhouette should read as a constructed figure');
  assert.ok(cache.size < meshCount, 'geometry roles should be shared between parts');
  assert.equal(player.getObjectByName('Ardent/Wayfarer/LeftArmPivot')?.children.length, 1);

  player.dispose();
  assert.ok(cache.size > 0, 'the caller-owned cache remains caller-owned');
  cache.dispose();
  materials.dispose();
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
