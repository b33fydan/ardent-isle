// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  GRAPPLE_FIRST_CONTACT_RADIUS,
  resolveGrappleFirstUsePrompt,
  resolveGrapplePresentationTruth,
  resolvePresentedGrappleAnchorId,
} from '../src/app/GrapplePresentationTruth.ts';

const selected = { anchorId: 'live-anchor' };

function snapshot(state) {
  return {
    state,
    selection: { selected, evaluations: [] },
    lockedTargetId: 'locked-anchor',
  };
}

test('grounded and seeking present current eligibility', () => {
  for (const state of ['Grounded', 'Seeking']) {
    assert.equal(resolveGrapplePresentationTruth(state), 'dynamic');
    assert.equal(resolvePresentedGrappleAnchorId(snapshot(state)), 'live-anchor');
  }
});

test('firing and pulling present only immutable locked truth', () => {
  for (const state of ['Firing', 'Pulling']) {
    assert.equal(resolveGrapplePresentationTruth(state), 'locked');
    assert.equal(resolvePresentedGrappleAnchorId(snapshot(state)), 'locked-anchor');
  }
});

test('landing, falling, and recovering hide actionable target truth', () => {
  for (const state of ['Landing', 'Falling', 'Recovering']) {
    assert.equal(resolveGrapplePresentationTruth(state), 'hidden');
    assert.equal(resolvePresentedGrappleAnchorId(snapshot(state)), null);
  }
});

const FIRST_CONTACT = Object.freeze({ x: -20, z: -15 });

function prompt(overrides = {}) {
  return resolveGrappleFirstUsePrompt({
    promptSeen: false,
    state: 'Grounded',
    player: FIRST_CONTACT,
    contactPoint: FIRST_CONTACT,
    outboundResident: true,
    outboundVisible: true,
    outboundAnchorId: 'retrieval-span:far',
    selectedAnchorId: null,
    invalidHoldSeconds: 0,
    ...overrides,
  });
}

test('the first-use line is gated by contact plus a resident visible outbound fork', () => {
  assert.equal(prompt(), 'visible');
  assert.equal(prompt({ outboundResident: false }), 'hidden');
  assert.equal(prompt({ outboundVisible: false }), 'hidden');
  assert.equal(prompt({ promptSeen: true }), 'hidden');
  assert.equal(prompt({
    player: { x: FIRST_CONTACT.x + GRAPPLE_FIRST_CONTACT_RADIUS + 0.01, z: FIRST_CONTACT.z },
  }), 'hidden');
  assert.equal(prompt({ selectedAnchorId: 'retrieval-span:far' }), 'valid');
  assert.equal(prompt({ selectedAnchorId: 'retrieval-span:return' }), 'visible');
});

test('an invalid hold contracts the same line for one bounded 150 ms window', () => {
  assert.equal(prompt({ state: 'Seeking', invalidHoldSeconds: 0.149 }), 'visible');
  assert.equal(prompt({ state: 'Seeking', invalidHoldSeconds: 0.15 }), 'invalid');
  assert.equal(prompt({ state: 'Seeking', invalidHoldSeconds: 0.299 }), 'invalid');
  assert.equal(prompt({ state: 'Seeking', invalidHoldSeconds: 0.3 }), 'visible');
  assert.equal(prompt({ state: 'Pulling', invalidHoldSeconds: 0.2 }), 'hidden');
});
