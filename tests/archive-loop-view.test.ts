// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, Matrix4, MeshBasicMaterial, Vector3 } from 'three';

import {
  ARCHIVE_PULSE_PART_COUNT,
  ArchiveLoopView,
} from '../src/style/ArchiveLoopView.ts';
import { ARDENT_PALETTE } from '../src/style/palette.ts';

const base = {
  wardEmber: { visible: false, position: { x: -30.5, y: 8.55, z: -28.5 } },
  carried: {
    visible: false,
    playerPosition: { x: 0.5, y: 5, z: 0.5 },
    playerFacing: { x: 0, z: 1 },
  },
  preview: null,
  beacon: null,
  pulse: null,
};

test('archive loop uses one fixed-capacity strict-cuboid batch', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const view = new ArchiveLoopView(material);
  try {
    assert.equal(view.capacity, 32);
    assert.strictEqual(view.mesh.material, material);
    assert.equal(view.mesh.userData.strictVoxel, true);
    assert.equal(view.mesh.userData.axisAlignedCuboids, true);
    view.update({ ...base, wardEmber: { ...base.wardEmber, visible: true } });
    assert.equal(view.activeCount, 3);
    assert.equal(view.mesh.visible, true);
    view.clear();
    assert.equal(view.activeCount, 0);
  } finally {
    view.dispose();
    material.dispose();
  }
});

test('Beacon, preview, carried Ember, and pulse stay within the 32-part budget', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const view = new ArchiveLoopView(material);
  try {
    view.update({
      ...base,
      carried: { ...base.carried, visible: true },
      preview: { position: { x: 0.5, y: 5, z: 3.5 }, valid: true },
      beacon: { position: { x: 1.5, y: 5, z: 4.5 } },
      pulse: { position: { x: 1.5, y: 5, z: 4.5 }, progress: 0.5 },
    });
    assert.equal(view.activeCount, 20);
    assert.equal(view.mesh.userData.previewValid, true);
    assert.equal(view.mesh.userData.beaconVisible, true);
    assert.equal(view.mesh.userData.pulseVisible, true);
    assert.equal(view.mesh.userData.pulsePartCount, ARCHIVE_PULSE_PART_COUNT);
  } finally {
    view.dispose();
    material.dispose();
  }
});

test('pulse is four warm cardinal bars with no corner clutter or resource replacement', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const view = new ArchiveLoopView(material);
  try {
    const mesh = view.mesh;
    const geometry = mesh.geometry;
    const matrixBuffer = mesh.instanceMatrix.array;
    view.update({
      ...base,
      pulse: { position: { x: 1.5, y: 5, z: 4.5 }, progress: 0.5 },
    });
    const colorBuffer = mesh.instanceColor?.array;

    assert.equal(view.activeCount, ARCHIVE_PULSE_PART_COUNT);
    assert.equal(ARCHIVE_PULSE_PART_COUNT, 4);
    assert.equal(mesh.userData.pulsePartCount, 4);
    const matrix = new Matrix4();
    const position = new Vector3();
    const scale = new Vector3();
    const color = new Color();
    const positions = [];
    for (let index = 0; index < ARCHIVE_PULSE_PART_COUNT; index += 1) {
      mesh.getMatrixAt(index, matrix);
      position.setFromMatrixPosition(matrix);
      scale.setFromMatrixScale(matrix);
      positions.push(position.clone());
      mesh.getColorAt(index, color);
      assert.equal(color.getHex(), ARDENT_PALETTE.beacon);
      assert.ok(
        scale.x > scale.z * 20 || scale.z > scale.x * 20,
        'each pulse part must be one thin cardinal bar',
      );
    }
    assert.ok(positions[0].z < 4.5 && positions[1].z > 4.5);
    assert.ok(positions[2].x < 1.5 && positions[3].x > 1.5);

    view.update({
      ...base,
      pulse: { position: { x: 1.5, y: 5, z: 4.5 }, progress: 1 },
    });
    assert.equal(view.mesh, mesh);
    assert.equal(view.mesh.geometry, geometry);
    assert.equal(view.mesh.instanceMatrix.array, matrixBuffer);
    assert.equal(view.mesh.instanceColor?.array, colorBuffer);
  } finally {
    view.dispose();
    material.dispose();
  }
});
