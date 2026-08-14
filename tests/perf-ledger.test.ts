// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import { PerfMonitor } from '../src/perf/PerfMonitor.ts';

function rendererStub() {
  return {
    info: {
      render: { calls: 4, triangles: 120, points: 3, lines: 2 },
      memory: { geometries: 7, textures: 1 },
      programs: [{}, {}],
    },
  };
}

test('performance ledger separates warmup, rolling frame percentiles, and cumulative thresholds', () => {
  const originalWindow = globalThis.window;
  globalThis.window = {};
  try {
    const monitor = new PerfMonitor(rendererStub());
    monitor.reset();
    let now = performance.now();
    for (let index = 0; index < 120; index += 1) monitor.frame(now += 16);
    assert.equal(monitor.snapshot().warmupFramesRemaining, 0);

    for (const interval of [16, 17, 26, 34, 51]) monitor.frame(now += interval);
    monitor.setSceneCounts({
      objects: 8,
      meshes: 5,
      instancedMeshes: 1,
      visibleInstanceCapacity: 96,
      usedInstances: 7,
      uniqueMaterials: 3,
    });
    monitor.setCollisionWalkCellCount(5);
    const beforeActivity = monitor.getActivityTotals();
    monitor.recordCollisionActivity(15, true);
    monitor.record('collision', 0.125);
    const afterActivity = monitor.getActivityTotals();
    const snapshot = monitor.snapshot();

    assert.equal(snapshot.measuredFrameCount, 5);
    assert.equal(snapshot.framesOver16_7Ms, 4);
    assert.equal(snapshot.framesOver25Ms, 3);
    assert.equal(snapshot.framesOver33Ms, 2);
    assert.equal(snapshot.framesOver50Ms, 1);
    assert.deepEqual(snapshot.renderer, {
      calls: 4,
      triangles: 120,
      points: 3,
      lines: 2,
      geometries: 7,
      textures: 1,
      programs: 2,
      programsStatus: 'measured',
    });
    assert.equal(snapshot.scene.usedInstances, 7);
    assert.equal(snapshot.collision.totalQueries, 15);
    assert.equal(snapshot.collision.corrections, 1);
    assert.equal(snapshot.collision.proxyCount, null);
    assert.deepEqual(beforeActivity, {
      collisionQueries: 0,
      collisionCorrections: 0,
      collisionMilliseconds: 0,
    });
    assert.deepEqual(afterActivity, {
      collisionQueries: 15,
      collisionCorrections: 1,
      collisionMilliseconds: 0.125,
    });
  } finally {
    globalThis.window = originalWindow;
  }
});
