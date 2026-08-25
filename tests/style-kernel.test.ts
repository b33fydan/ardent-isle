// @ts-nocheck -- Node 22 runs stripped TypeScript; the browser bundle does not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  Color,
  Fog,
  Matrix4,
  MeshStandardMaterial,
  Scene,
  Vector3,
} from 'three';

import {
  ARDENT_PALETTE,
  CUBOID_FACE_TINT,
  CuboidGeometryCache,
  VoxelChipPool,
  createIsleLighting,
  createUnitCuboidGeometry,
  createVoxelMaterials,
} from '../src/style/index.ts';

function close(actual: number, expected: number, epsilon = 1e-6): void {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`,
  );
}

test('palette exposes stable maritime and mineral roles', () => {
  assert.equal(ARDENT_PALETTE.deepSea, 0x194447);
  assert.equal(ARDENT_PALETTE.seaGlass, 0x78977a);
  assert.equal(ARDENT_PALETTE.basalt, 0x17272c);
  assert.equal(ARDENT_PALETTE.wetSlate, 0x2c4348);
  assert.equal(ARDENT_PALETTE.quartz, 0xc7c2a8);
  assert.ok(Object.keys(ARDENT_PALETTE).length >= 16);
  assert.deepEqual(CUBOID_FACE_TINT, {
    top: 1,
    x: 0.96,
    z: 0.9,
    bottom: 0.78,
    lowerContact: 0.9,
  });
});

test('strict cuboid geometry obeys the exact face-tint contract', () => {
  const geometry = createUnitCuboidGeometry(ARDENT_PALETTE.granite, { lowerContact: true });
  const base = new Color(ARDENT_PALETTE.granite);
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const colors = geometry.getAttribute('color');

  assert.equal(geometry.type, 'BoxGeometry');
  assert.equal(positions.count, 24);
  assert.equal(colors.count, positions.count);
  assert.equal(geometry.groups.length, 0, 'one material must render the cuboid in one draw');

  for (let index = 0; index < positions.count; index += 1) {
    const nx = normals.getX(index);
    const ny = normals.getY(index);
    let expected: number;
    if (ny > 0.5) expected = CUBOID_FACE_TINT.top;
    else if (ny < -0.5) expected = CUBOID_FACE_TINT.bottom;
    else if (Math.abs(nx) > 0.5) expected = CUBOID_FACE_TINT.x;
    else expected = CUBOID_FACE_TINT.z;
    if (Math.abs(ny) < 0.5 && positions.getY(index) < 0) {
      expected *= CUBOID_FACE_TINT.lowerContact;
    }
    close(colors.getX(index), base.r * expected);
    close(colors.getY(index), base.g * expected);
    close(colors.getZ(index), base.b * expected);
  }

  geometry.dispose();
});

test('cuboid cache shares geometry by role and contact treatment', () => {
  const cache = new CuboidGeometryCache();
  const first = cache.get('wetSlate', { lowerContact: true });
  assert.equal(cache.get('wetSlate', { lowerContact: true }), first);
  assert.notEqual(cache.get('wetSlate'), first);
  assert.notEqual(cache.get('basalt', { lowerContact: true }), first);
  assert.equal(cache.size, 3);
  cache.dispose();
  assert.equal(cache.size, 0);
});

test('shared materials stay matte and vertex-colored', () => {
  const materials = createVoxelMaterials();
  assert.equal(materials.voxel.vertexColors, true);
  assert.equal(materials.voxel.roughness, 0.94);
  assert.equal(materials.voxel.metalness, 0);
  assert.equal(materials.signal.vertexColors, true);
  assert.equal(materials.signal.emissiveIntensity, 0.7);
  materials.dispose();
});

test('lighting rig installs warm key, cool fill, bounded fog, and restores ownership', () => {
  const scene = new Scene();
  const priorFog = new Fog(0x111111, 2, 8);
  scene.fog = priorFog;
  const rig = createIsleLighting(scene, { fogNear: 30, fogFar: 80, shadowRadius: 18 });

  assert.equal(scene.fog, rig.fog);
  assert.equal(rig.fog.near, 30);
  assert.equal(rig.fog.far, 80);
  assert.equal(rig.key.castShadow, true);
  assert.equal(rig.fill.castShadow, false);
  assert.equal(rig.key.shadow.camera.right, 18);
  assert.equal(rig.key.shadow.camera.left, -18);
  assert.ok(rig.key.color.r > rig.key.color.b, 'key should be warm');
  assert.ok(rig.fill.color.b > rig.fill.color.r, 'fill should be cool');

  rig.follow(new Vector3(12, 2, -9));
  assert.deepEqual(rig.group.position.toArray(), [12, 2, -9]);
  rig.dispose();
  assert.equal(scene.fog, priorFog);
  assert.equal(rig.group.parent, null);
});

test('voxel chip pool is fixed-capacity and retires instances', () => {
  const material = new MeshStandardMaterial({ vertexColors: true });
  const pool = new VoxelChipPool({ material, capacity: 2 });
  const position = new Vector3(0, 1, 0);
  const velocity = new Vector3(1, 2, 0);

  assert.equal(pool.mesh.geometry.type, 'BoxGeometry');
  assert.equal(pool.mesh.count, 0);
  assert.equal(pool.mesh.visible, false);
  assert.equal(pool.spawn({ position, velocity, role: 'beacon', lifetime: 0.02 }), true);
  assert.equal(pool.spawn({ position, velocity, role: 'seaGlass', lifetime: 0.02 }), true);
  assert.equal(pool.spawn({ position, velocity, role: 'ember' }), false);
  assert.equal(pool.activeCount, 2);
  assert.equal(pool.mesh.count, 2);
  assert.equal(pool.mesh.visible, true);

  pool.update(0.05);
  assert.equal(pool.activeCount, 0);
  assert.equal(pool.mesh.count, 0);
  assert.equal(pool.mesh.visible, false);
  assert.equal(pool.capacity, 2);
  pool.dispose();
  material.dispose();
});

test('voxel chip retirement compacts holes into the submitted live prefix', () => {
  const material = new MeshStandardMaterial({ vertexColors: true });
  const pool = new VoxelChipPool({ material, capacity: 4 });
  const still = new Vector3();
  assert.equal(pool.spawn({
    position: new Vector3(1, 1, 0), velocity: still, role: 'beacon', lifetime: 0.02,
  }), true);
  assert.equal(pool.spawn({
    position: new Vector3(2, 1, 0), velocity: still, role: 'seaGlass', lifetime: 1,
  }), true);
  assert.equal(pool.spawn({
    position: new Vector3(3, 1, 0), velocity: still, role: 'saltFoam', lifetime: 1,
  }), true);

  pool.update(0.05);
  assert.equal(pool.activeCount, 2);
  assert.equal(pool.mesh.count, 2);
  assert.equal(pool.mesh.userData.submittedInstances, 2);
  const matrix = new Matrix4();
  pool.mesh.getMatrixAt(0, matrix);
  close(matrix.elements[12], 3, 0.00001);
  const movedColor = new Color();
  pool.mesh.getColorAt(0, movedColor);
  assert.equal(movedColor.getHex(), ARDENT_PALETTE.saltFoam);
  pool.mesh.getMatrixAt(2, matrix);
  assert.ok(
    Math.abs(matrix.elements[0]) < 0.00001,
    'the retired tail must be zeroed outside the submitted prefix',
  );

  assert.equal(pool.spawn({
    position: new Vector3(4, 1, 0), velocity: still, role: 'ember', lifetime: 1,
  }), true);
  assert.equal(pool.activeCount, 3);
  assert.equal(pool.mesh.count, 3);
  pool.dispose();
  material.dispose();
});

test('voxel chip active limits trim and bound the submitted prefix without reallocating', () => {
  const material = new MeshStandardMaterial({ vertexColors: true });
  const pool = new VoxelChipPool({ material, capacity: 4 });
  const matrixBuffer = pool.mesh.instanceMatrix.array;
  const colorBuffer = pool.mesh.instanceColor;
  pool.setActiveLimit(2);
  assert.equal(pool.activeLimit, 2);
  assert.equal(pool.burst({ origin: new Vector3(), role: 'beacon', count: 4 }), 2);
  assert.equal(pool.activeCount, 2);
  assert.equal(pool.mesh.count, 2);
  pool.setActiveLimit(1);
  assert.equal(pool.activeCount, 1);
  assert.equal(pool.mesh.count, 1);
  assert.equal(pool.spawn({
    position: new Vector3(), velocity: new Vector3(), role: 'ember',
  }), false);
  pool.setActiveLimit(4);
  assert.equal(pool.burst({ origin: new Vector3(), role: 'saltFoam', count: 5 }), 3);
  assert.equal(pool.activeCount, 4);
  assert.equal(pool.mesh.count, 4);
  assert.equal(pool.mesh.instanceMatrix.array, matrixBuffer);
  assert.equal(pool.mesh.instanceColor, colorBuffer);
  assert.throws(() => pool.setActiveLimit(-1), /integer from 0 to 4/);
  assert.throws(() => pool.setActiveLimit(1.5), /integer from 0 to 4/);
  assert.throws(() => pool.setActiveLimit(5), /integer from 0 to 4/);
  pool.dispose();
  material.dispose();
});

test('voxel chip bursts accept bounded presentation size and lifetime without replacing buffers', () => {
  const material = new MeshStandardMaterial({ vertexColors: true });
  const pool = new VoxelChipPool({ material, capacity: 4 });
  const matrixBuffer = pool.mesh.instanceMatrix.array;
  const colorBuffer = pool.mesh.instanceColor;
  const spawned = pool.burst({
    origin: new Vector3(2, 3, 4),
    role: 'saltFoam',
    seed: 91,
    count: 4,
    force: 1.9,
    baseSize: 0.2,
    sizeJitter: 0,
    baseLifetime: 0.1,
    lifetimeJitter: 0,
  });
  assert.equal(spawned, 4);
  assert.equal(pool.activeCount, 4);
  const matrix = new Matrix4();
  for (let index = 0; index < 4; index += 1) {
    pool.mesh.getMatrixAt(index, matrix);
    close(Math.abs(matrix.elements[0]), 0.2);
    close(Math.abs(matrix.elements[5]), 0.144);
    close(Math.abs(matrix.elements[10]), 0.18);
  }
  assert.equal(pool.mesh.instanceMatrix.array, matrixBuffer);
  assert.equal(pool.mesh.instanceColor, colorBuffer);

  pool.update(0.05);
  assert.equal(pool.activeCount, 4);
  pool.update(0.05);
  assert.equal(pool.activeCount, 0);
  assert.throws(() => pool.burst({
    origin: new Vector3(),
    role: 'ember',
    baseSize: 0,
  }), /base size must be positive/);
  assert.throws(() => pool.burst({
    origin: new Vector3(),
    role: 'ember',
    lifetimeJitter: -1,
  }), /lifetime jitter must be nonnegative/);

  pool.dispose();
  material.dispose();
});
