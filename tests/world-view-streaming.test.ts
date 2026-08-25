// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MeshBasicMaterial } from 'three';

import { WorldView } from '../src/app/WorldView.ts';
import { LANDMARKS, landmarkBaseY, worldToChunk } from '../src/world/index.ts';

class WorkerStub {
  onmessage = null;
  onerror = null;

  postMessage(): void {}
  terminate(): void {}
}

function payload(key: string, x: number, z: number, seed = 'prewarm-contract') {
  return {
    id: 1,
    key,
    coord: { x, z },
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    colors: new Float32Array([1, 1, 1, 1, 1, 1, 1, 1, 1]),
    indices: new Uint32Array([0, 1, 2]),
    stats: { solidVoxelCount: 1, exposedFaceCount: 1, triangleCount: 1, vertexCount: 3 },
    digest: `digest-${key}`,
    buildMs: 1,
    ownedLandmarks: LANDMARKS
      .filter((landmark) => {
        const owner = worldToChunk(landmark.anchor.x, landmark.anchor.z);
        return owner.x === x && owner.z === z;
      })
      .map((landmark) => ({
        id: landmark.id,
        ownerChunk: { x, z },
        worldAnchor: {
          x: landmark.anchor.x,
          y: landmarkBaseY(seed, landmark),
          z: landmark.anchor.z,
        },
      })),
  };
}

function player(worldX: number, worldZ: number) {
  return {
    worldX,
    worldY: 4,
    worldZ,
    chunkX: Math.floor(worldX / 12),
    chunkZ: Math.floor(worldZ / 12),
  };
}

function settleDesiredRing(world: WorldView, centerX: number, centerZ: number): void {
  let guard = 500;
  while (world.getStats().desiredChunks !== world.getStats().residentChunks && guard > 0) {
    world.update(centerX, centerZ);
    for (const slot of world.workers) {
      if (!slot.busy || slot.key === null) continue;
      const [x, z] = slot.key.split(':').map(Number);
      world.handleWorkerResult(slot, payload(slot.key, x, z, world.seed));
    }
    world.update(centerX, centerZ);
    guard -= 1;
  }
  assert.ok(guard > 0, 'resident ring settled before the safety guard expired');
  assert.equal(world.getStats().desiredChunks, world.getStats().residentChunks);
}

test('resident-ring geometry prewarms without joining the 25-chunk active set', () => {
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView('prewarm-contract', material);

  try {
    world.update(0, 0);

    world.completed.push(payload('0:0', 0, 0));
    world.update(0, 0);
    assert.deepEqual(world.getActiveKeys(), ['0:0']);

    const outerPayload = payload('3:0', 3, 0);
    outerPayload.indices = new Uint32Array([0, 1, 2, 0, 2, 1]);
    outerPayload.stats.triangleCount = 2;
    world.completed.push(outerPayload);
    world.update(0, 0);

    const outer = world.residents.get('3:0');
    const proxy = world.getObjectByName('Ardent/ChunkPrewarm');
    assert.ok(outer);
    assert.ok(proxy);
    assert.equal(outer.visible, false);
    assert.equal(proxy.visible, true);
    assert.equal(proxy.geometry, outer.geometry);
    assert.equal(outer.geometry.index.count, 6);
    assert.deepEqual(outer.geometry.drawRange, { start: 0, count: 3 });
    assert.equal(proxy.userData.submittedTriangles, 1);
    assert.deepEqual(world.getActiveKeys(), ['0:0']);
    assert.equal(world.getStats().residentChunks, 2, 'the proxy is not a resident chunk');
    assert.equal(world.getStats().desiredChunks, 49);
    assert.deepEqual(world.getStats().residentKeys, ['0:0', '3:0']);
    assert.equal(world.getStats().pooledChunks, null);
    assert.equal(world.getStats().pooledStatus, 'not-used');
    assert.equal(world.getStats().retiringChunks, 0);

    world.setPrewarmSuspended(true);
    assert.equal(proxy.visible, false);
    assert.deepEqual(outer.geometry.drawRange, { start: 0, count: Infinity });
    world.update(0, 0);
    assert.equal(proxy.visible, false, 'suspension blocks queued proxy submission');

    world.setPrewarmSuspended(false);
    world.update(0, 0);
    assert.equal(proxy.visible, true, 'the interrupted resident resumes in queue order');
    assert.equal(proxy.geometry, outer.geometry);
    assert.deepEqual(outer.geometry.drawRange, { start: 0, count: 3 });
    proxy.onAfterRender();
    assert.equal(proxy.visible, false);
    assert.deepEqual(outer.geometry.drawRange, { start: 0, count: Infinity });
    assert.equal(proxy.userData.submittedTriangles, 0);

    world.update(12, 0);
    assert.equal(outer.visible, true);
    assert.deepEqual(outer.geometry.drawRange, { start: 0, count: Infinity });
    assert.deepEqual(world.getActiveKeys(), ['0:0', '3:0']);
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});

test('worker-build and main-thread-commit runtime timings are consumed exactly once', () => {
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView('runtime-timing-contract', material);

  try {
    world.update(0, 0);
    const slot = world.workers.find((candidate) => candidate.busy && candidate.key !== null);
    assert.ok(slot?.key);
    const key = slot.key;
    const [x, z] = key.split(':').map(Number);
    const built = payload(key, x, z, world.seed);
    built.buildMs = 2.75;
    world.handleWorkerResult(slot, built);
    world.update(0, 0);

    const observed = world.consumeRuntimeTimingSamples();
    assert.deepEqual(observed.map(({ sequence, name, key: sampleKey, milliseconds }) => ({
      sequence,
      name,
      key: sampleKey,
      milliseconds,
    })), [
      { sequence: 1, name: 'workerBuild', key, milliseconds: 2.75 },
      {
        sequence: 2,
        name: 'mainThreadCommit',
        key,
        milliseconds: observed[1].milliseconds,
      },
    ]);
    assert.ok(observed[1].milliseconds >= 0);
    assert.deepEqual(world.consumeRuntimeTimingSamples(), [], 'sticky stats cannot replay old samples');
    assert.equal(world.getStats().lastWorkerBuildMs, 2.75);
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});

test('runtime transition receipts retain 250 ms of render prehistory and settle for 30 frames', () => {
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView('transition-receipt-contract', material);

  try {
    world.update(0, 0);
    settleDesiredRing(world, 0, 0);
    for (let frame = 0; frame < 20; frame += 1) {
      world.noteRenderedFrame(player(11.5, 0.5), frame * 16.67);
    }

    world.beginChunkTransition('0:0', '1:0', player(11.5, 0.5), player(12.1, 0.5), 333.4);
    world.update(12.1, 0.5);
    settleDesiredRing(world, 12.1, 0.5);
    for (let frame = 0; frame < 30; frame += 1) {
      world.noteRenderedFrame(player(12.1, 0.5), 350.07 + frame * 16.67);
    }

    const ledger = world.getTransitionLedger();
    assert.equal(ledger.status, 'runtime-owned');
    assert.equal(ledger.completedCount, 1);
    assert.equal(ledger.activeReceiptId, null);
    const receipt = ledger.receipts[0];
    assert.equal(receipt.status, 'completed');
    assert.equal(receipt.prehistory.status, 'complete');
    assert.ok(receipt.prehistory.coveredMs >= 250);
    assert.equal(receipt.frameWindow.status, 'completed');
    assert.equal(receipt.frameWindow.crossingToCompletionMs, receipt.frameWindow.postCrossingDurationMs);
    assert.ok(receipt.frameWindow.preCrossingDurationMs >= 250);
    assert.equal(receipt.frameWindow.frameSampleCount, receipt.prehistory.frameCount + 30);
    assert.ok(receipt.frameWindow.sampleCount >= receipt.frameWindow.frameSampleCount - 1);
    assert.ok(receipt.frameWindow.intervalMs.p95 > 0);
    assert.ok(receipt.frameWindow.intervalMs.max >= receipt.frameWindow.intervalMs.p95);
    assert.equal(receipt.stableFrames, 30);
    assert.equal(receipt.target.addedKeys.length, 7);
    assert.equal(receipt.target.removedKeys.length, 7);
    assert.equal(receipt.target.retainedKeys.length, 42);
    assert.equal(receipt.missing.visibleFrames, 0);
    assert.equal(receipt.digests.mismatchCount, 0);
    assert.ok(receipt.digests.equalityCount > 0, 'retained descriptor digests remain equal');
    assert.equal(receipt.digests.revisitEqualityCount, 0, 'a first move is not mislabeled as a revisit');
    assert.equal(receipt.landmarks.duplicateCount, 0);
    assert.equal(receipt.landmarks.transformMismatchCount, 0);
    assert.equal(receipt.landmarks.status, 'live-resident-owned-metadata');
    assert.equal(receipt.landmarks.transformScope, 'live-resident-owned-landmark-metadata');
    assert.equal(receipt.landmarks.inspectedResidentChunks, 49);
    assert.ok(receipt.landmarks.metadataRecordCount > 0);
    assert.equal(receipt.workerBuild.status, 'exact-samples');
    assert.equal(receipt.mainThreadCommit.status, 'exact-samples');
    const residentAtBinding = new Set(receipt.target.residentKeysAtBinding);
    const expectedTimingKeys = receipt.target.desiredKeys.filter((key) => !residentAtBinding.has(key));
    const workerTimingKeys = receipt.workerBuild.samples.map((sample) => sample.key);
    const commitTimingKeys = receipt.mainThreadCommit.samples.map((sample) => sample.key);
    assert.deepEqual([...workerTimingKeys].sort(), [...expectedTimingKeys].sort());
    assert.deepEqual([...commitTimingKeys].sort(), [...expectedTimingKeys].sort());
    assert.equal(new Set(workerTimingKeys).size, workerTimingKeys.length);
    assert.equal(new Set(commitTimingKeys).size, commitTimingKeys.length);
    assert.deepEqual(receipt.issues, []);

    world.beginChunkTransition('1:0', '0:0', player(12.1, 0.5), player(11.5, 0.5), 850.17);
    world.update(11.5, 0.5);
    settleDesiredRing(world, 11.5, 0.5);
    for (let frame = 0; frame < 30; frame += 1) {
      world.noteRenderedFrame(player(11.5, 0.5), 866.84 + frame * 16.67);
    }
    const revisitLedger = world.getTransitionLedger();
    const revisitReceipt = revisitLedger.receipts[1];
    assert.equal(revisitReceipt.status, 'completed');
    assert.ok(revisitReceipt.digests.revisitEqualityCount > 0);
    assert.equal(revisitReceipt.digests.mismatchCount, 0);
    assert.deepEqual(revisitReceipt.issues, []);
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});

test('a later crossing supersedes an unsettled runtime receipt explicitly', () => {
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView('transition-supersede-contract', material);

  try {
    world.update(0, 0);
    settleDesiredRing(world, 0, 0);
    for (let frame = 0; frame < 20; frame += 1) world.noteRenderedFrame(player(11.5, 0.5), frame * 16.67);
    world.beginChunkTransition('0:0', '1:0', player(11.5, 0.5), player(12.1, 0.5), 333.4);
    world.update(12.1, 0.5);
    world.noteRenderedFrame(player(12.1, 0.5), 350.07);
    world.beginChunkTransition('1:0', '2:0', player(12.1, 0.5), player(24.1, 0.5), 366.74);

    const ledger = world.getTransitionLedger();
    assert.equal(ledger.receipts[0].status, 'superseded');
    assert.equal(ledger.receipts[0].supersededBy, 'transition-2');
    assert.equal(ledger.activeReceiptId, 'transition-2');
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});

test('target binding inherits exact worker evidence from completed and in-flight chunks', () => {
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView('transition-inherited-timing-contract', material);

  try {
    world.update(0, 0);
    settleDesiredRing(world, 0, 0);
    for (let frame = 0; frame < 20; frame += 1) world.noteRenderedFrame(player(11.5, 0.5), frame * 16.67);

    const completedKey = '0:1';
    const inflightKey = '1:1';
    for (const key of [completedKey, inflightKey]) {
      const mesh = world.residents.get(key);
      assert.ok(mesh);
      world.remove(mesh);
      mesh.geometry.dispose();
      world.residents.delete(key);
    }
    const completedPayload = payload(completedKey, 0, 1, world.seed);
    completedPayload.workerTimingProvenance = {
      milliseconds: completedPayload.buildMs,
      provenance: 'inherited-inflight',
      receiptId: null,
    };
    world.completed.push(completedPayload);
    const inflightSlot = world.workers[0];
    inflightSlot.busy = true;
    inflightSlot.key = inflightKey;
    world.buildProvenance.set(inflightKey, { receiptId: null, provenance: 'inherited-inflight' });

    world.beginChunkTransition('0:0', '1:0', player(11.5, 0.5), player(12.1, 0.5), 333.4);
    world.update(12.1, 0.5);
    let tracking = world.getTransitionLedger().receipts[0];
    assert.ok(tracking.target.desiredKeys.includes(completedKey));
    assert.ok(tracking.target.desiredKeys.includes(inflightKey));
    assert.ok(!tracking.target.residentKeysAtBinding.includes(completedKey));
    assert.ok(!tracking.target.residentKeysAtBinding.includes(inflightKey));
    assert.equal(
      tracking.workerBuild.samples.find((sample) => sample.key === completedKey)?.provenance,
      'inherited-completed-before-binding',
    );
    assert.equal(tracking.workerBuild.samples.some((sample) => sample.key === inflightKey), false);

    world.handleWorkerResult(inflightSlot, payload(inflightKey, 1, 1, world.seed));
    settleDesiredRing(world, 12.1, 0.5);
    for (let frame = 0; frame < 30; frame += 1) {
      world.noteRenderedFrame(player(12.1, 0.5), 350.07 + frame * 16.67);
    }
    tracking = world.getTransitionLedger().receipts[0];
    const completedSample = tracking.workerBuild.samples.find((sample) => sample.key === completedKey);
    const inflightSample = tracking.workerBuild.samples.find((sample) => sample.key === inflightKey);
    assert.deepEqual(
      { provenance: completedSample?.provenance, builtBeforeBinding: completedSample?.builtBeforeBinding },
      { provenance: 'inherited-completed-before-binding', builtBeforeBinding: true },
    );
    assert.deepEqual(
      { provenance: inflightSample?.provenance, builtBeforeBinding: inflightSample?.builtBeforeBinding },
      { provenance: 'inherited-inflight', builtBeforeBinding: false },
    );
    const residentAtBinding = new Set(tracking.target.residentKeysAtBinding);
    const expectedKeys = tracking.target.desiredKeys.filter((key) => !residentAtBinding.has(key)).sort();
    assert.deepEqual(tracking.workerBuild.samples.map((sample) => sample.key).sort(), expectedKeys);
    assert.deepEqual(tracking.mainThreadCommit.samples.map((sample) => sample.key).sort(), expectedKeys);
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});

test('worker timing evidence preserves duplicate keys for benchmark rejection', () => {
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView('transition-duplicate-evidence-contract', material);

  try {
    world.update(0, 0);
    settleDesiredRing(world, 0, 0);
    for (let frame = 0; frame < 20; frame += 1) world.noteRenderedFrame(player(11.5, 0.5), frame * 16.67);
    world.beginChunkTransition('0:0', '1:0', player(11.5, 0.5), player(12.1, 0.5), 333.4);
    world.update(12.1, 0.5);
    const slot = world.workers.find((candidate) => candidate.busy && candidate.key !== null);
    assert.ok(slot?.key);
    const key = slot.key;
    const [x, z] = key.split(':').map(Number);
    world.handleWorkerResult(slot, payload(key, x, z, world.seed));
    world.handleWorkerResult(slot, payload(key, x, z, world.seed));
    const samples = world.getTransitionLedger().receipts[0].workerBuild.samples;
    assert.equal(samples.filter((sample) => sample.key === key).length, 2);
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});

test('debug teleport policy cancels an active production receipt without inventing a teleport receipt', () => {
  const originalWorker = globalThis.Worker;
  globalThis.Worker = WorkerStub;
  const material = new MeshBasicMaterial({ vertexColors: true });
  const world = new WorldView('transition-teleport-contract', material);

  try {
    world.update(0, 0);
    settleDesiredRing(world, 0, 0);
    for (let frame = 0; frame < 20; frame += 1) world.noteRenderedFrame(player(11.5, 0.5), frame * 16.67);
    world.beginChunkTransition('0:0', '1:0', player(11.5, 0.5), player(12.1, 0.5), 333.4);
    world.update(12.1, 0.5);
    world.cancelActiveTransition('debug-teleport', player(48.1, 0.5));

    const ledger = world.getTransitionLedger();
    assert.equal(ledger.receiptCount, 1);
    assert.equal(ledger.cancelledCount, 1);
    assert.equal(ledger.activeReceiptId, null);
    assert.equal(ledger.receipts[0].status, 'cancelled');
    assert.equal(ledger.receipts[0].cancelledReason, 'debug-teleport');
    assert.equal(ledger.receipts[0].frameWindow.status, 'cancelled');
  } finally {
    world.dispose();
    material.dispose();
    globalThis.Worker = originalWorker;
  }
});
