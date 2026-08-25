// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveCyclePresentation } from '../src/app/CyclePresentation.ts';

test('cycle presentation is fixed-update exact across day, night, and First Dawn', () => {
  const day = resolveCyclePresentation({ phase: 'day', phaseUpdate: 0 });
  const dusk = resolveCyclePresentation({ phase: 'dusk-return', phaseUpdate: 120 });
  const night = resolveCyclePresentation({ phase: 'night', phaseUpdate: 0 });
  const dawn = resolveCyclePresentation({ phase: 'first-dawn', phaseUpdate: 240 });
  assert.equal(day.duskBlend, 0);
  assert.equal(dusk.duskBlend, 0.5);
  assert.equal(night.nightBlend, 1);
  assert.equal(dawn.dawnBlend, 1);
  assert.equal(dawn.nightBlend, 0);
  assert.notEqual(day.background, night.background);
  assert.notEqual(night.background, dawn.background);
  assert.throws(
    () => resolveCyclePresentation({ phase: 'night', phaseUpdate: -1 }),
    /nonnegative safe integer/,
  );
});

test('dusk arming reaches night values only at its fixed boundary', () => {
  assert.equal(resolveCyclePresentation({ phase: 'dusk-arming', phaseUpdate: 0 }).nightBlend, 0);
  assert.equal(resolveCyclePresentation({ phase: 'dusk-arming', phaseUpdate: 479 }).nightBlend, 479 / 480);
  assert.equal(resolveCyclePresentation({ phase: 'dusk-arming', phaseUpdate: 480 }).nightBlend, 1);
});
