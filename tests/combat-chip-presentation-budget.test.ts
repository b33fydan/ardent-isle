// @ts-nocheck -- Node 22 runs stripped TypeScript; the browser bundle does not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MeshBasicMaterial, Vector3 } from 'three';

import {
  FIRST_NIGHT_CHIP_ACTIVE_LIMIT,
  FIRST_NIGHT_PULSE_CHIP_ACTIVE_LIMIT,
  FIRST_NIGHT_PULSE_CHIP_COUNTS,
  resolveCombatChipActiveLimit,
} from '../src/app/CombatChipPresentationBudget.ts';
import { VoxelChipPool } from '../src/style/VoxelChipPool.ts';

test('First Night chip budget resolves pulse overlap before its first presentation update', () => {
  assert.equal(resolveCombatChipActiveLimit({
    encounterKind: 'first-night',
    pulsePresentationUpdates: 0,
    events: [],
  }), FIRST_NIGHT_CHIP_ACTIVE_LIMIT);
  assert.equal(resolveCombatChipActiveLimit({
    encounterKind: 'first-night',
    pulsePresentationUpdates: 1,
    events: [],
  }), FIRST_NIGHT_PULSE_CHIP_ACTIVE_LIMIT);
  assert.equal(resolveCombatChipActiveLimit({
    encounterKind: 'first-night',
    pulsePresentationUpdates: 0,
    events: [{ kind: 'enemy-damaged' }, { kind: 'grounding-pulse' }],
  }), FIRST_NIGHT_PULSE_CHIP_ACTIVE_LIMIT);
  assert.equal(
    FIRST_NIGHT_PULSE_CHIP_COUNTS.source + FIRST_NIGHT_PULSE_CHIP_COUNTS.target,
    FIRST_NIGHT_PULSE_CHIP_ACTIVE_LIMIT,
  );
});

test('First Night limits compact existing hits for pulse overlap while Cinder stays full capacity', () => {
  const material = new MeshBasicMaterial({ vertexColors: true });
  const pool = new VoxelChipPool({ material, capacity: 96 });
  const origin = new Vector3();

  const cinderLimit = resolveCombatChipActiveLimit({
    encounterKind: 'cinder',
    pulsePresentationUpdates: 24,
    events: [{ kind: 'grounding-pulse' }],
  });
  assert.equal(cinderLimit, null);
  pool.setActiveLimit(cinderLimit ?? pool.capacity);
  assert.equal(pool.burst({ origin, role: 'ember', count: 14 }), 14);
  assert.equal(pool.mesh.count, 14, 'Cinder keeps its inherited burst count');

  pool.clear();
  pool.setActiveLimit(FIRST_NIGHT_CHIP_ACTIVE_LIMIT);
  assert.equal(pool.burst({ origin, role: 'saltFoam', count: 14 }), 8);
  assert.equal(pool.mesh.count, 8);
  pool.setActiveLimit(FIRST_NIGHT_PULSE_CHIP_ACTIVE_LIMIT);
  assert.equal(pool.activeCount, 4, 'an early hit burst is trimmed before pulse submission');
  assert.equal(pool.mesh.count, 4);
  assert.equal(pool.burst({
    origin,
    role: 'beacon',
    count: FIRST_NIGHT_PULSE_CHIP_COUNTS.source,
  }), 0);
  assert.equal(pool.burst({
    origin,
    role: 'saltFoam',
    count: FIRST_NIGHT_PULSE_CHIP_COUNTS.target,
  }), 0);
  assert.equal(pool.mesh.count, FIRST_NIGHT_PULSE_CHIP_ACTIVE_LIMIT);

  pool.setActiveLimit(FIRST_NIGHT_CHIP_ACTIVE_LIMIT);
  assert.equal(pool.burst({ origin, role: 'ochre', count: 18 }), 4);
  assert.equal(pool.mesh.count, FIRST_NIGHT_CHIP_ACTIVE_LIMIT);
  pool.dispose();
  material.dispose();
});
