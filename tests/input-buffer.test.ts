// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Input } from '../src/player/Input.ts';

function keyboardEvent(type: 'keydown' | 'keyup', code: string, repeat = false): Event {
  const event = new Event(type, { cancelable: true });
  Object.defineProperties(event, {
    code: { value: code },
    repeat: { value: repeat },
  });
  return event;
}

function dispatchKey(target: EventTarget, type: 'keydown' | 'keyup', code: string, repeat = false): Event {
  const event = keyboardEvent(type, code, repeat);
  target.dispatchEvent(event);
  return event;
}

function createAttachedInput(): { input: Input; target: EventTarget } {
  const input = new Input();
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setEnabled(true);
  return { input, target };
}

test('a movement tap entirely between fixed updates survives for three bounded samples', () => {
  const { input, target } = createAttachedInput();

  const down = dispatchKey(target, 'keydown', 'KeyW');
  dispatchKey(target, 'keyup', 'KeyW');
  assert.equal(down.defaultPrevented, true);

  for (let sample = 0; sample < 3; sample += 1) {
    assert.deepEqual(input.getMove(), { screenX: 0, screenY: 1, active: true });
  }
  assert.deepEqual(input.getMove(), { screenX: 0, screenY: 0, active: false });

  input.detach(target as unknown as Window);
});

test('held movement is immediate and release has no tail once the tap buffer was sampled', () => {
  const { input, target } = createAttachedInput();

  dispatchKey(target, 'keydown', 'ArrowRight');
  for (let sample = 0; sample < 8; sample += 1) {
    assert.deepEqual(input.getMove(), { screenX: 1, screenY: 0, active: true });
  }

  dispatchKey(target, 'keyup', 'ArrowRight');
  assert.deepEqual(input.getMove(), { screenX: 0, screenY: 0, active: false });

  input.detach(target as unknown as Window);
});

test('repeat keydowns neither refresh nor create a tap latch', () => {
  const { input, target } = createAttachedInput();

  dispatchKey(target, 'keydown', 'KeyD');
  assert.equal(input.getMove().screenX, 1);
  dispatchKey(target, 'keydown', 'KeyD', true);
  dispatchKey(target, 'keyup', 'KeyD');

  assert.equal(input.getMove().screenX, 1);
  assert.equal(input.getMove().screenX, 1);
  assert.deepEqual(input.getMove(), { screenX: 0, screenY: 0, active: false });

  dispatchKey(target, 'keydown', 'ArrowLeft', true);
  dispatchKey(target, 'keyup', 'ArrowLeft');
  assert.deepEqual(input.getMove(), { screenX: 0, screenY: 0, active: false });

  input.detach(target as unknown as Window);
});

test('buffered diagonal taps retain unit-length normalization', () => {
  const { input, target } = createAttachedInput();

  dispatchKey(target, 'keydown', 'KeyW');
  dispatchKey(target, 'keyup', 'KeyW');
  dispatchKey(target, 'keydown', 'KeyD');
  dispatchKey(target, 'keyup', 'KeyD');

  const move = input.getMove();
  assert.equal(move.active, true);
  assert.ok(Math.abs(Math.hypot(move.screenX, move.screenY) - 1) < 1e-12);
  assert.ok(Math.abs(move.screenX - Math.SQRT1_2) < 1e-12);
  assert.ok(Math.abs(move.screenY - Math.SQRT1_2) < 1e-12);

  input.detach(target as unknown as Window);
});

test('disable and blur clear held and buffered movement without accepting disabled input', () => {
  const { input, target } = createAttachedInput();

  dispatchKey(target, 'keydown', 'KeyA');
  dispatchKey(target, 'keyup', 'KeyA');
  input.setEnabled(false);
  dispatchKey(target, 'keydown', 'KeyW');
  dispatchKey(target, 'keyup', 'KeyW');
  input.setEnabled(true);
  assert.deepEqual(input.getMove(), { screenX: 0, screenY: 0, active: false });

  dispatchKey(target, 'keydown', 'ArrowDown');
  target.dispatchEvent(new Event('blur'));
  assert.deepEqual(input.getMove(), { screenX: 0, screenY: 0, active: false });

  input.detach(target as unknown as Window);
});
