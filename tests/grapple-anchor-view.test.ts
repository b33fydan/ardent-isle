// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';

import { Color, MeshBasicMaterial, Matrix4, Quaternion, Vector3 } from 'three';

import {
  GRAPPLE_ANCHOR_INSTANCE_CAPACITY,
  GRAPPLE_ANCHOR_PRESENTATION,
  GRAPPLE_LANDING_PUNCTUATION,
  GrappleAnchorView,
} from '../src/style/index.ts';
import { ARDENT_PALETTE } from '../src/style/palette.ts';
import { RETRIEVAL_SPAN } from '../src/world/index.ts';

test('anchor brackets use one fixed-capacity shared instanced submission', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const view = new GrappleAnchorView(material);
  view.update({
    anchors: RETRIEVAL_SPAN.anchors,
    selectedId: null,
    selectedValid: false,
    elapsedSeconds: 0,
  });

  assert.equal(view.mesh.material, material);
  assert.equal(view.mesh.instanceMatrix.count, GRAPPLE_ANCHOR_INSTANCE_CAPACITY);
  assert.equal(view.activeCount, 16);
  assert.equal(view.mesh.count, 16);
  assert.equal(view.mesh.frustumCulled, true);
  assert.notEqual(view.mesh.boundingSphere, null);
  assert.deepEqual(view.mesh.userData.anchorIds, [
    'retrieval-span:far',
    'retrieval-span:return',
  ]);
  view.dispose();
  material.dispose();
});

test('anchor batch recomputes its instance bounds when resident anchors move', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const view = new GrappleAnchorView(material);
  const anchor = RETRIEVAL_SPAN.anchors[0];
  view.update({
    anchors: [anchor],
    selectedId: null,
    selectedValid: false,
    elapsedSeconds: 0,
  });
  const before = view.mesh.boundingSphere?.clone();
  assert.notEqual(before, undefined);
  const shiftedAnchor = {
    ...anchor,
    id: `${anchor.id}:shifted`,
    socket: { ...anchor.socket, x: anchor.socket.x + 100 },
    landing: { ...anchor.landing, x: anchor.landing.x + 100 },
  };
  view.update({
    anchors: [shiftedAnchor],
    selectedId: null,
    selectedValid: false,
    elapsedSeconds: 0,
  });
  const after = view.mesh.boundingSphere;
  assert.notEqual(after, null);
  assertClose(after.center.x - before.center.x, 100);
  assertClose(after.radius, before.radius);
  assert.equal(view.mesh.count, 8);
  assert.equal(view.mesh.frustumCulled, true);
  view.dispose();
  material.dispose();
});

test('valid selection separates the fork without reallocating geometry or material', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const view = new GrappleAnchorView(material);
  const geometry = view.mesh.geometry;
  view.update({
    anchors: RETRIEVAL_SPAN.anchors,
    selectedId: null,
    selectedValid: false,
    elapsedSeconds: 0,
  });
  const before = matrixPosition(view.mesh, 8);
  view.update({
    anchors: RETRIEVAL_SPAN.anchors,
    selectedId: 'retrieval-span:return',
    selectedValid: true,
    elapsedSeconds: 0.125,
  });
  const after = matrixPosition(view.mesh, 8);

  assert.equal(view.mesh.geometry, geometry);
  assert.equal(view.mesh.material, material);
  assert.ok(
    before.x - after.x >= GRAPPLE_ANCHOR_PRESENTATION.selectedSeparationMin,
    'left prong should open by the strong eligible-selection minimum',
  );
  assert.equal(view.activeCount, 16);
  view.dispose();
  material.dispose();
});

test('only the outbound instructional fork breathes before selection', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const view = new GrappleAnchorView(material);
  view.update({
    anchors: RETRIEVAL_SPAN.anchors,
    selectedId: null,
    selectedValid: false,
    instructionalId: 'retrieval-span:far',
    elapsedSeconds: 0,
  });
  const farBefore = matrixPosition(view.mesh, 0);
  const farLandingBefore = matrixPosition(view.mesh, 4);
  const returnBefore = matrixPosition(view.mesh, 8);
  const returnLandingBefore = matrixPosition(view.mesh, 12);
  view.update({
    anchors: RETRIEVAL_SPAN.anchors,
    selectedId: null,
    selectedValid: false,
    instructionalId: 'retrieval-span:far',
    elapsedSeconds: 0.125,
  });
  const farAfter = matrixPosition(view.mesh, 0);
  const farLandingAfter = matrixPosition(view.mesh, 4);
  const returnAfter = matrixPosition(view.mesh, 8);
  const returnLandingAfter = matrixPosition(view.mesh, 12);

  assert.notEqual(farAfter.x, farBefore.x);
  assert.notEqual(farLandingAfter.x, farLandingBefore.x);
  assert.equal(returnAfter.x, returnBefore.x);
  assert.equal(returnLandingAfter.x, returnLandingBefore.x);
  assert.equal(view.mesh.material, material);
  assert.equal(view.mesh.instanceMatrix.count, GRAPPLE_ANCHOR_INSTANCE_CAPACITY);
  assert.equal(view.activeCount, 16);
  view.dispose();
  material.dispose();
});

test('each landing uses four low rails inside the pad and points its warm corner at its socket', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const view = new GrappleAnchorView(material);
  view.update({
    anchors: RETRIEVAL_SPAN.anchors,
    selectedId: null,
    selectedValid: false,
    elapsedSeconds: 0,
  });

  for (const [anchorIndex, anchor] of RETRIEVAL_SPAN.anchors.entries()) {
    const firstRail = anchorIndex * 8 + 4;
    const socketSideX = Math.sign(anchor.socket.x - anchor.landing.x);
    const socketSideZ = Math.sign(anchor.socket.z - anchor.landing.z);
    const warmX = matrixTransform(view.mesh, firstRail);
    const warmZ = matrixTransform(view.mesh, firstRail + 1);
    const paleX = matrixTransform(view.mesh, firstRail + 2);
    const paleZ = matrixTransform(view.mesh, firstRail + 3);

    assertClose(warmX.position.x, anchor.landing.x + socketSideX * GRAPPLE_LANDING_PUNCTUATION.sideOffset);
    assertClose(warmX.position.z, anchor.landing.z);
    assertClose(warmZ.position.x, anchor.landing.x);
    assertClose(warmZ.position.z, anchor.landing.z + socketSideZ * GRAPPLE_LANDING_PUNCTUATION.sideOffset);
    assertClose(paleX.position.x, anchor.landing.x - socketSideX * GRAPPLE_LANDING_PUNCTUATION.sideOffset);
    assertClose(paleZ.position.z, anchor.landing.z - socketSideZ * GRAPPLE_LANDING_PUNCTUATION.sideOffset);
    assertClose(warmX.position.y, anchor.landing.y + GRAPPLE_LANDING_PUNCTUATION.railHeight * 0.5);
    assertVectorClose(
      [warmX.scale.x, warmX.scale.y, warmX.scale.z],
      [
        GRAPPLE_LANDING_PUNCTUATION.railThickness,
        GRAPPLE_LANDING_PUNCTUATION.railHeight,
        GRAPPLE_LANDING_PUNCTUATION.railLength,
      ],
    );
    assertVectorClose(
      [warmZ.scale.x, warmZ.scale.y, warmZ.scale.z],
      [
        GRAPPLE_LANDING_PUNCTUATION.railLength,
        GRAPPLE_LANDING_PUNCTUATION.railHeight,
        GRAPPLE_LANDING_PUNCTUATION.railThickness,
      ],
    );
    assertColor(view.mesh, firstRail, ARDENT_PALETTE.ember);
    assertColor(view.mesh, firstRail + 1, ARDENT_PALETTE.ember);
    assertColor(view.mesh, firstRail + 2, ARDENT_PALETTE.quartz);
    assertColor(view.mesh, firstRail + 3, ARDENT_PALETTE.quartz);
  }

  assert.equal(view.mesh.userData.usedInstances, 16);
  view.dispose();
  material.dispose();
});

test('selected fork and landing frame share one pulse without changing world facts', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const view = new GrappleAnchorView(material);
  const routeDigest = RETRIEVAL_SPAN.digest;
  const landingBefore = { ...RETRIEVAL_SPAN.anchors[0].landing };
  const geometry = view.mesh.geometry;

  view.update({
    anchors: RETRIEVAL_SPAN.anchors,
    selectedId: 'retrieval-span:far',
    selectedValid: true,
    elapsedSeconds: 0,
  });
  const lowPulseRail = matrixTransform(view.mesh, 4);
  view.update({
    anchors: RETRIEVAL_SPAN.anchors,
    selectedId: 'retrieval-span:far',
    selectedValid: true,
    elapsedSeconds: 0.125,
  });
  const highPulseRail = matrixTransform(view.mesh, 4);

  assert.equal(view.mesh.geometry, geometry);
  assert.equal(view.mesh.material, material);
  assert.ok(Math.abs(highPulseRail.position.x - RETRIEVAL_SPAN.anchors[0].landing.x)
    > Math.abs(lowPulseRail.position.x - RETRIEVAL_SPAN.anchors[0].landing.x));
  assert.ok(highPulseRail.scale.y > lowPulseRail.scale.y);
  assertColor(view.mesh, 4, ARDENT_PALETTE.beacon);
  assertColor(view.mesh, 6, ARDENT_PALETTE.saltFoam);
  assert.equal(RETRIEVAL_SPAN.digest, routeDigest);
  assert.deepEqual(RETRIEVAL_SPAN.anchors[0].landing, landingBefore);
  assert.equal(view.activeCount, GRAPPLE_ANCHOR_INSTANCE_CAPACITY);
  view.dispose();
  material.dispose();
});

function matrixPosition(view: GrappleAnchorView['mesh'], index: number): Vector3 {
  const matrix = new Matrix4();
  const position = new Vector3();
  view.getMatrixAt(index, matrix);
  position.setFromMatrixPosition(matrix);
  return position;
}

function matrixTransform(view: GrappleAnchorView['mesh'], index: number) {
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  view.getMatrixAt(index, matrix);
  matrix.decompose(position, rotation, scale);
  return { position, scale };
}

function assertColor(view: GrappleAnchorView['mesh'], index: number, expected: number): void {
  const color = new Color();
  view.getColorAt(index, color);
  assert.equal(color.getHex(), expected);
}

function assertClose(actual: number, expected: number, epsilon = 0.00001): void {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} should be within ${epsilon} of ${expected}`);
}

function assertVectorClose(actual: readonly number[], expected: readonly number[]): void {
  assert.equal(actual.length, expected.length);
  for (let index = 0; index < actual.length; index += 1) {
    assertClose(actual[index], expected[index]);
  }
}
