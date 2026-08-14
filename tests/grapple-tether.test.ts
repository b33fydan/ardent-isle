// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import { Color, Matrix4, Vector3 } from 'three';
import {
  ARDENT_PALETTE,
  GRAPPLE_COMBAT_TETHER_PRESENTATION,
  GrappleTetherView,
  GRAPPLE_TETHER_CAPACITY,
  GRAPPLE_TETHER_PRESENTATION,
  createVoxelMaterials,
} from '../src/style/index.ts';

function assertMatrixScale(
  matrix: Matrix4,
  expected: readonly [number, number, number],
): void {
  const actual = [matrix.elements[0], matrix.elements[5], matrix.elements[10]];
  for (let axis = 0; axis < 3; axis += 1) {
    assert.ok(Math.abs(actual[axis] - expected[axis]) < 1e-6);
  }
}

function assertColorClose(actual: Color, expected: number): void {
  const reference = new Color(expected);
  assert.ok(Math.abs(actual.r - reference.r) < 1e-6);
  assert.ok(Math.abs(actual.g - reference.g) < 1e-6);
  assert.ok(Math.abs(actual.b - reference.b) < 1e-6);
}

test('grapple tether uses one bounded strict-cuboid instance pool', () => {
  const materials = createVoxelMaterials();
  const tether = new GrappleTetherView(materials.voxel);
  assert.equal(tether.capacity, 24);
  assert.equal(tether.mesh.instanceMatrix.count, GRAPPLE_TETHER_CAPACITY);
  assert.equal(tether.mesh.userData.strictVoxel, true);
  assert.equal(tether.activeCount, 0);
  assert.equal(tether.mesh.count, 0);
  assert.equal(tether.mesh.material, materials.voxel);
  assert.ok(tether.mesh.instanceColor, 'instance color buffer is allocated at construction');

  assert.deepEqual(GRAPPLE_TETHER_PRESENTATION, {
    targetSpacing: 0.38,
    quantization: 0.12,
    bodyScale: { x: 0.22, y: 0.18, z: 0.22 },
    headScale: { x: 0.46, y: 0.54, z: 0.46 },
    validBodyTone: ARDENT_PALETTE.saltFoam,
    validHeadTone: ARDENT_PALETTE.beacon,
    invalidTone: ARDENT_PALETTE.ember,
  });

  const meshIdentity = tether.mesh;
  const geometryIdentity = tether.mesh.geometry;
  const materialIdentity = tether.mesh.material;
  const instanceColorIdentity = tether.mesh.instanceColor;

  tether.update({
    visible: true,
    start: new Vector3(0, 1, 0),
    end: new Vector3(9, 5, -6),
    progress: 1,
    valid: true,
  });
  assert.equal(tether.activeCount, GRAPPLE_TETHER_CAPACITY);
  assert.equal(tether.mesh.count, GRAPPLE_TETHER_CAPACITY);
  const matrix = new Matrix4();
  tether.mesh.getMatrixAt(0, matrix);
  assert.ok(matrix.elements.every(Number.isFinite));
  assertMatrixScale(matrix, [0.22, 0.18, 0.22]);
  const color = new Color();
  tether.mesh.getColorAt(0, color);
  assertColorClose(color, ARDENT_PALETTE.saltFoam);

  tether.mesh.getMatrixAt(GRAPPLE_TETHER_CAPACITY - 1, matrix);
  assertMatrixScale(matrix, [0.46, 0.54, 0.46]);
  tether.mesh.getColorAt(GRAPPLE_TETHER_CAPACITY - 1, color);
  assertColorClose(color, ARDENT_PALETTE.beacon);

  tether.update({
    visible: true,
    start: new Vector3(-1, 2, 1),
    end: new Vector3(2, 3, -1),
    progress: 1,
    valid: false,
  });
  tether.mesh.getColorAt(0, color);
  assertColorClose(color, ARDENT_PALETTE.ember);
  tether.mesh.getColorAt(tether.activeCount - 1, color);
  assertColorClose(color, ARDENT_PALETTE.ember);
  assert.equal(tether.mesh, meshIdentity);
  assert.equal(tether.mesh.geometry, geometryIdentity);
  assert.equal(tether.mesh.material, materialIdentity);
  assert.equal(tether.mesh.instanceColor, instanceColorIdentity);

  tether.clear();
  assert.equal(tether.activeCount, 0);
  assert.equal(tether.mesh.visible, false);
  tether.dispose();
  materials.dispose();
});

test('combat emphasis and interrupt confirmation reuse the traversal tether pool', () => {
  const materials = createVoxelMaterials();
  const tether = new GrappleTetherView(materials.voxel);
  const mesh = tether.mesh;
  const geometry = tether.mesh.geometry;
  const material = tether.mesh.material;
  const matrixBuffer = tether.mesh.instanceMatrix.array;
  const colorBuffer = tether.mesh.instanceColor.array;
  const start = new Vector3(0, 1, 0);
  const end = new Vector3(4, 2, -2);
  const matrix = new Matrix4();
  const color = new Color();

  assert.deepEqual(GRAPPLE_COMBAT_TETHER_PRESENTATION, {
    bodyScale: { x: 0.30, y: 0.24, z: 0.30 },
    headScale: { x: 0.62, y: 0.70, z: 0.62 },
    interruptBodyTone: ARDENT_PALETTE.beacon,
    interruptHeadTone: ARDENT_PALETTE.saltFoam,
  });

  tether.update({ visible: true, start, end, progress: 1, valid: true, mode: 'combat' });
  tether.mesh.getMatrixAt(0, matrix);
  assertMatrixScale(matrix, [0.30, 0.24, 0.30]);
  tether.mesh.getColorAt(0, color);
  assertColorClose(color, ARDENT_PALETTE.saltFoam);
  tether.mesh.getMatrixAt(tether.activeCount - 1, matrix);
  assertMatrixScale(matrix, [0.62, 0.70, 0.62]);
  tether.mesh.getColorAt(tether.activeCount - 1, color);
  assertColorClose(color, ARDENT_PALETTE.beacon);

  tether.update({ visible: true, start, end, progress: 1, valid: true, mode: 'interrupt' });
  tether.mesh.getColorAt(0, color);
  assertColorClose(color, ARDENT_PALETTE.beacon);
  tether.mesh.getColorAt(tether.activeCount - 1, color);
  assertColorClose(color, ARDENT_PALETTE.saltFoam);

  tether.update({ visible: true, start, end, progress: 1, valid: true, mode: 'traversal' });
  tether.mesh.getMatrixAt(0, matrix);
  assertMatrixScale(matrix, [0.22, 0.18, 0.22]);
  tether.mesh.getMatrixAt(tether.activeCount - 1, matrix);
  assertMatrixScale(matrix, [0.46, 0.54, 0.46]);
  assert.equal(tether.mesh, mesh);
  assert.equal(tether.mesh.geometry, geometry);
  assert.equal(tether.mesh.material, material);
  assert.equal(tether.mesh.instanceMatrix.array, matrixBuffer);
  assert.equal(tether.mesh.instanceColor.array, colorBuffer);

  tether.dispose();
  materials.dispose();
});
