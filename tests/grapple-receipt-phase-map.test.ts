// @ts-nocheck
import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveGrappleReceiptPhases } from '../src/app/GrappleReceiptPhases.ts';

test('successful landing stamps one tether release and ignores later pose-time button-up', () => {
  assert.deepEqual(resolveGrappleReceiptPhases('Landing', 'Pulling', false), ['release', 'landing']);
  assert.deepEqual(resolveGrappleReceiptPhases('Landing', 'Landing', true), []);
  assert.deepEqual(resolveGrappleReceiptPhases('Grounded', 'Landing', true), []);
});

test('early airborne release and failed tether detach each stamp release exactly once', () => {
  assert.deepEqual(resolveGrappleReceiptPhases('Falling', 'Pulling', true), ['release', 'fall']);
  assert.deepEqual(resolveGrappleReceiptPhases('Grounded', 'Firing', false), ['release']);
  assert.deepEqual(resolveGrappleReceiptPhases('Grounded', 'Seeking', true), ['release']);
});

test('ordinary action transitions preserve their closed phase mapping', () => {
  assert.deepEqual(resolveGrappleReceiptPhases('Firing', 'Seeking', false), ['fire']);
  assert.deepEqual(resolveGrappleReceiptPhases('Pulling', 'Firing', false), ['latch', 'pull']);
  assert.deepEqual(resolveGrappleReceiptPhases('Recovering', 'Falling', false), ['recovery']);
});

test('combat-only states never manufacture grapple phases', () => {
  for (const state of ['AttackWindup', 'AttackActive', 'AttackRecovery', 'Dodging', 'Hitstun']) {
    assert.deepEqual(resolveGrappleReceiptPhases(state, 'Grounded', false), []);
  }
});
