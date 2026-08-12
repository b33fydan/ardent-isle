// @ts-nocheck -- Node 22 runs stripped TypeScript; the browser bundle does not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  TALL_LANDMARK_CAMERA,
  resolveTallLandmarkCameraLift,
} from '../src/camera/IsoFollowCamera.ts';

test('Gate-scale landmarks preserve the established camera composition', () => {
  for (const distance of [0, 6, 12, 18, 23.999, 24]) {
    assert.equal(resolveTallLandmarkCameraLift(8, distance), 0);
  }
});

test('Cinder Crown height eases into deterministic destination headroom', () => {
  assert.deepEqual(TALL_LANDMARK_CAMERA, {
    baselineDy: 8,
    fullLiftDistance: 12,
    cutoffDistance: 24,
    liftPerExtraDy: 1.6,
    maxLift: 3.2,
  });
  assert.equal(resolveTallLandmarkCameraLift(10, 24), 0);
  assert.equal(resolveTallLandmarkCameraLift(10, 18), 1.6);
  assert.equal(resolveTallLandmarkCameraLift(10, 13), 3.2 * (11 / 12));
  assert.equal(resolveTallLandmarkCameraLift(10, 12), 3.2);
  assert.equal(resolveTallLandmarkCameraLift(10, 2.8), 3.2);
});

test('tall-landmark framing is continuous at the cutoff and safely bounded', () => {
  const justInside = resolveTallLandmarkCameraLift(10, 24 - 1e-6);
  assert.ok(justInside > 0 && justInside < 1e-6);
  assert.equal(resolveTallLandmarkCameraLift(100, 0), 3.2);
  assert.equal(resolveTallLandmarkCameraLift(Number.NaN, 0), 0);
  assert.equal(resolveTallLandmarkCameraLift(10, Number.POSITIVE_INFINITY), 0);
});
