// @ts-nocheck -- Node 22 strips test types; browser dependencies do not ship @types/node.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Input, resolvePlayerInput } from '../src/player/Input.ts';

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

test('Space press, hold, release, and tap edges are consumed exactly once', () => {
  const { input, target } = createAttachedInput();
  dispatchKey(target, 'keydown', 'Space');
  assert.deepEqual(input.sample().grapple, { held: true, pressed: true, released: false, forcedRelease: 'none' });
  assert.deepEqual(input.sample().grapple, { held: true, pressed: false, released: false, forcedRelease: 'none' });
  dispatchKey(target, 'keyup', 'Space');
  assert.deepEqual(input.sample().grapple, { held: false, pressed: false, released: true, forcedRelease: 'none' });
  assert.deepEqual(input.sample().grapple, { held: false, pressed: false, released: false, forcedRelease: 'none' });

  dispatchKey(target, 'keydown', 'Space');
  dispatchKey(target, 'keyup', 'Space');
  assert.deepEqual(input.sample().grapple, { held: false, pressed: true, released: true, forcedRelease: 'none' });
  assert.equal(input.sample().grapple.pressed, false);
  assert.equal(input.sample().grapple.released, false);
  input.detach(target as unknown as Window);
});

test('KeyJ and KeyK expose one-shot primary and dodge hold, press, release, and tap edges', () => {
  const { input, target } = createAttachedInput();

  const primaryDown = dispatchKey(target, 'keydown', 'KeyJ');
  assert.equal(primaryDown.defaultPrevented, true);
  assert.deepEqual(input.sample().primary, { held: true, pressed: true, released: false });
  assert.deepEqual(input.sample().primary, { held: true, pressed: false, released: false });
  const primaryUp = dispatchKey(target, 'keyup', 'KeyJ');
  assert.equal(primaryUp.defaultPrevented, true);
  assert.deepEqual(input.sample().primary, { held: false, pressed: false, released: true });
  assert.deepEqual(input.sample().primary, { held: false, pressed: false, released: false });

  dispatchKey(target, 'keydown', 'KeyK');
  dispatchKey(target, 'keyup', 'KeyK');
  const dodgeTap = input.sample();
  assert.deepEqual(dodgeTap.dodge, { held: false, pressed: true, released: true });
  assert.equal(dodgeTap.source, 'keyboard');
  for (let sample = 0; sample < 3; sample += 1) {
    assert.deepEqual(input.sample().dodge, { held: false, pressed: false, released: false });
  }

  input.detach(target as unknown as Window);
});

test('primary and dodge repeat keydowns cannot invent or refresh an action edge', () => {
  const { input, target } = createAttachedInput();

  dispatchKey(target, 'keydown', 'KeyJ', true);
  assert.deepEqual(input.sample().primary, { held: false, pressed: false, released: false });

  dispatchKey(target, 'keydown', 'KeyK');
  assert.equal(input.sample().dodge.pressed, true);
  dispatchKey(target, 'keydown', 'KeyK', true);
  assert.deepEqual(input.sample().dodge, { held: true, pressed: false, released: false });
  dispatchKey(target, 'keyup', 'KeyK');
  assert.equal(input.sample().dodge.released, true);

  input.detach(target as unknown as Window);
});

test('standard gamepad button 2 maps primary and button 1 maps dodge with exact edges', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const input = new Input({ getGamepads: () => [pad] } as never);
  input.setEnabled(true);

  buttons[2] = { pressed: true, value: 1 };
  buttons[1] = { pressed: false, value: 0.75 };
  const pressed = input.sample();
  assert.deepEqual(pressed.primary, { held: true, pressed: true, released: false });
  assert.deepEqual(pressed.dodge, { held: true, pressed: true, released: false });
  assert.equal(pressed.source, 'gamepad');

  const held = input.sample();
  assert.deepEqual(held.primary, { held: true, pressed: false, released: false });
  assert.deepEqual(held.dodge, { held: true, pressed: false, released: false });

  buttons[2] = { pressed: false, value: 0 };
  const partialRelease = input.sample();
  assert.deepEqual(partialRelease.primary, { held: false, pressed: false, released: true });
  assert.deepEqual(partialRelease.dodge, { held: true, pressed: false, released: false });

  buttons[1] = { pressed: false, value: 0 };
  assert.deepEqual(input.sample().dodge, { held: false, pressed: false, released: true });
});

test('keyboard and gamepad action sources form one union without partial-source edges', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const input = new Input({ getGamepads: () => [pad] } as never);
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setEnabled(true);

  dispatchKey(target, 'keydown', 'KeyJ');
  assert.deepEqual(input.sample().primary, { held: true, pressed: true, released: false });
  buttons[2] = { pressed: true, value: 1 };
  assert.deepEqual(input.sample().primary, { held: true, pressed: false, released: false });
  dispatchKey(target, 'keyup', 'KeyJ');
  assert.deepEqual(input.sample().primary, { held: true, pressed: false, released: false });
  buttons[2] = { pressed: false, value: 0 };
  assert.deepEqual(input.sample().primary, { held: false, pressed: false, released: true });

  dispatchKey(target, 'keydown', 'KeyK');
  buttons[1] = { pressed: true, value: 1 };
  assert.deepEqual(input.sample().dodge, { held: true, pressed: true, released: false });
  assert.deepEqual(input.sample().dodge, { held: true, pressed: false, released: false });
  dispatchKey(target, 'keyup', 'KeyK');
  buttons[1] = { pressed: false, value: 0 };
  assert.deepEqual(input.sample().dodge, { held: false, pressed: false, released: true });
  assert.deepEqual(input.sample().dodge, { held: false, pressed: false, released: false });

  input.detach(target as unknown as Window);
});

test('blur, disable, and detach clear action buttons and pending taps without later re-press', () => {
  const { input, target } = createAttachedInput();

  dispatchKey(target, 'keydown', 'KeyJ');
  assert.equal(input.sample().primary.pressed, true);
  target.dispatchEvent(new Event('blur'));
  assert.deepEqual(input.sample().primary, { held: false, pressed: false, released: false });
  dispatchKey(target, 'keyup', 'KeyJ');
  assert.deepEqual(input.sample().primary, { held: false, pressed: false, released: false });

  dispatchKey(target, 'keydown', 'KeyK');
  dispatchKey(target, 'keyup', 'KeyK');
  input.setEnabled(false);
  dispatchKey(target, 'keydown', 'KeyJ');
  dispatchKey(target, 'keyup', 'KeyJ');
  input.setEnabled(true);
  const reenabled = input.sample();
  assert.deepEqual(reenabled.primary, { held: false, pressed: false, released: false });
  assert.deepEqual(reenabled.dodge, { held: false, pressed: false, released: false });

  dispatchKey(target, 'keydown', 'KeyJ');
  dispatchKey(target, 'keyup', 'KeyJ');
  input.detach(target as unknown as Window);
  const detached = input.sample();
  assert.deepEqual(detached.primary, { held: false, pressed: false, released: false });
  assert.deepEqual(detached.dodge, { held: false, pressed: false, released: false });
});

test('controller loss releases actions once and reconnect-held cannot manufacture a press', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const provider = { pads: [pad], getGamepads() { return this.pads; } };
  const input = new Input(provider as never);
  input.setEnabled(true);

  buttons[2] = { pressed: true, value: 1 };
  buttons[1] = { pressed: true, value: 1 };
  const initial = input.sample();
  assert.equal(initial.primary.pressed, true);
  assert.equal(initial.dodge.pressed, true);

  provider.pads = [];
  const disconnected = input.sample();
  assert.deepEqual(disconnected.primary, { held: false, pressed: false, released: true });
  assert.deepEqual(disconnected.dodge, { held: false, pressed: false, released: true });
  assert.deepEqual(input.sample().primary, { held: false, pressed: false, released: false });

  provider.pads = [pad];
  const reconnectHeld = input.sample();
  assert.deepEqual(reconnectHeld.primary, { held: false, pressed: false, released: false });
  assert.deepEqual(reconnectHeld.dodge, { held: false, pressed: false, released: false });

  buttons[2] = { pressed: false, value: 0 };
  buttons[1] = { pressed: false, value: 0 };
  input.sample();
  buttons[2] = { pressed: true, value: 1 };
  buttons[1] = { pressed: true, value: 1 };
  const freshPress = input.sample();
  assert.equal(freshPress.primary.pressed, true);
  assert.equal(freshPress.dodge.pressed, true);
});

test('face buttons held across blur or disable require release before a fresh press', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const input = new Input({ getGamepads: () => [pad] } as never);
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setEnabled(true);

  buttons[2] = { pressed: true, value: 1 };
  target.dispatchEvent(new Event('blur'));
  assert.deepEqual(input.sample().primary, { held: false, pressed: false, released: false });
  buttons[2] = { pressed: false, value: 0 };
  input.sample();
  buttons[2] = { pressed: true, value: 1 };
  assert.equal(input.sample().primary.pressed, true);

  input.setEnabled(false);
  buttons[1] = { pressed: true, value: 1 };
  input.setEnabled(true);
  assert.deepEqual(input.sample().dodge, { held: false, pressed: false, released: false });
  buttons[1] = { pressed: false, value: 0 };
  input.sample();
  buttons[1] = { pressed: true, value: 1 };
  assert.equal(input.sample().dodge.pressed, true);

  input.detach(target as unknown as Window);
});

test('pure gamepad snapshot maps sticks, D-pad, R2, and disconnect release', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  buttons[7] = { pressed: true, value: 1 };
  buttons[15] = { pressed: true, value: 1 };
  const first = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: false,
    keyboardReleased: false,
    gamepad: { connected: true, axes: [0, 0, 1, 0], buttons },
    previousGamepadGrappleHeld: false,
    previousGrappleHeld: false,
    forcedRelease: 'none',
  });
  assert.deepEqual(first.snapshot.move, { screenX: 1, screenY: 0, active: true });
  assert.ok(Math.abs(first.snapshot.grappleAimWorld.x - Math.SQRT1_2) < 1e-12);
  assert.ok(Math.abs(first.snapshot.grappleAimWorld.z + Math.SQRT1_2) < 1e-12);
  assert.deepEqual(first.snapshot.grapple, { held: true, pressed: true, released: false, forcedRelease: 'none' });
  assert.equal(first.snapshot.source, 'gamepad');

  const disconnected = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: false,
    keyboardReleased: false,
    gamepad: null,
    previousGamepadGrappleHeld: true,
    previousGrappleHeld: true,
    forcedRelease: 'input-disconnected',
  });
  assert.deepEqual(disconnected.snapshot.grapple, { held: false, pressed: false, released: true, forcedRelease: 'input-disconnected' });
});

test('keyboard and R2 form one grapple union with no partial-source release', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  buttons[7] = { pressed: true, value: 1 };
  const stillHeld = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: false,
    keyboardReleased: true,
    gamepad: { connected: true, axes: [0, 0, 0, 0], buttons },
    previousGamepadGrappleHeld: true,
    previousGrappleHeld: true,
    forcedRelease: 'none',
  }).snapshot.grapple;
  assert.deepEqual(stillHeld, { held: true, pressed: false, released: false, forcedRelease: 'none' });

  buttons[7] = { pressed: false, value: 0 };
  const keyboardContinues = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: true,
    keyboardPressed: false,
    keyboardReleased: false,
    gamepad: { connected: true, axes: [0, 0, 0, 0], buttons },
    previousGamepadGrappleHeld: true,
    previousGrappleHeld: true,
    forcedRelease: 'none',
  }).snapshot.grapple;
  assert.deepEqual(keyboardContinues, { held: true, pressed: false, released: false, forcedRelease: 'none' });

  const unionReleased = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: false,
    keyboardReleased: true,
    gamepad: { connected: true, axes: [0, 0, 0, 0], buttons },
    previousGamepadGrappleHeld: false,
    previousGrappleHeld: true,
    forcedRelease: 'none',
  }).snapshot.grapple;
  assert.deepEqual(unionReleased, { held: false, pressed: false, released: true, forcedRelease: 'none' });
});

test('toggle mode maps two physical Space presses to the same logical attach and detach edges', () => {
  const first = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: true,
    keyboardReleased: true,
    gamepad: null,
    previousGamepadGrappleHeld: false,
    previousGrappleHeld: false,
    forcedRelease: 'none',
    grappleMode: 'toggle',
  });
  assert.deepEqual(first.snapshot.grapple, { held: true, pressed: true, released: false, forcedRelease: 'none' });

  const idle = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: false,
    keyboardReleased: false,
    gamepad: null,
    previousGamepadGrappleHeld: false,
    previousGrappleHeld: true,
    forcedRelease: 'none',
    grappleMode: 'toggle',
  });
  assert.deepEqual(idle.snapshot.grapple, { held: true, pressed: false, released: false, forcedRelease: 'none' });

  const second = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: true,
    keyboardReleased: true,
    gamepad: null,
    previousGamepadGrappleHeld: false,
    previousGrappleHeld: true,
    forcedRelease: 'none',
    grappleMode: 'toggle',
  });
  assert.deepEqual(second.snapshot.grapple, { held: false, pressed: false, released: true, forcedRelease: 'none' });
});

test('toggle R2 matches keyboard, simultaneous presses toggle once, and forced release remains authoritative', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  buttons[7] = { pressed: true, value: 1 };
  const r2 = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: false,
    keyboardReleased: false,
    gamepad: { connected: true, axes: [0, 0, 0, 0], buttons },
    previousGamepadGrappleHeld: false,
    previousGrappleHeld: false,
    forcedRelease: 'none',
    grappleMode: 'toggle',
  });
  assert.deepEqual(r2.snapshot.grapple, { held: true, pressed: true, released: false, forcedRelease: 'none' });
  assert.equal(r2.snapshot.source, 'gamepad');

  const simultaneous = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: true,
    keyboardPressed: true,
    keyboardReleased: false,
    gamepad: { connected: true, axes: [0, 0, 0, 0], buttons },
    previousGamepadGrappleHeld: false,
    previousGrappleHeld: false,
    forcedRelease: 'none',
    grappleMode: 'toggle',
  });
  assert.deepEqual(simultaneous.snapshot.grapple, { held: true, pressed: true, released: false, forcedRelease: 'none' });

  const disconnected = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: false,
    keyboardReleased: false,
    gamepad: null,
    previousGamepadGrappleHeld: false,
    previousGrappleHeld: true,
    forcedRelease: 'input-disconnected',
    grappleMode: 'toggle',
  });
  assert.deepEqual(disconnected.snapshot.grapple, {
    held: false,
    pressed: false,
    released: true,
    forcedRelease: 'input-disconnected',
  });
});

test('changing grapple mode while logically attached yields one safe forced release', () => {
  const { input, target } = createAttachedInput();
  input.setGrappleMode('toggle');
  dispatchKey(target, 'keydown', 'Space');
  dispatchKey(target, 'keyup', 'Space');
  assert.deepEqual(input.sample().grapple, { held: true, pressed: true, released: false, forcedRelease: 'none' });

  input.setGrappleMode('hold');
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: true,
    forcedRelease: 'input-disabled',
  });
  assert.equal(input.sample().grapple.released, false);
  input.detach(target as unknown as Window);
});

test('a toggle owned by R2 disconnects safely after the physical trigger was released', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const provider = { pads: [pad], getGamepads() { return this.pads; } };
  const input = new Input(provider as never);
  input.setGrappleMode('toggle');
  input.setEnabled(true);

  buttons[7] = { pressed: true, value: 1 };
  assert.deepEqual(input.sample().grapple, { held: true, pressed: true, released: false, forcedRelease: 'none' });
  buttons[7] = { pressed: false, value: 0 };
  assert.deepEqual(input.sample().grapple, { held: true, pressed: false, released: false, forcedRelease: 'none' });

  provider.pads = [];
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: true,
    forcedRelease: 'input-disconnected',
  });
});

test('keyboard movement cannot steal ownership from an R2-initiated toggle', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const provider = { pads: [pad], getGamepads() { return this.pads; } };
  const input = new Input(provider as never);
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setGrappleMode('toggle');
  input.setEnabled(true);

  dispatchKey(target, 'keydown', 'KeyW');
  buttons[7] = { pressed: true, value: 1 };
  const attached = input.sample();
  assert.equal(attached.source, 'keyboard', 'movement remains the overall input source');
  assert.deepEqual(attached.grapple, {
    held: true,
    pressed: true,
    released: false,
    forcedRelease: 'none',
  });

  buttons[7] = { pressed: false, value: 0 };
  assert.deepEqual(input.sample().grapple, {
    held: true,
    pressed: false,
    released: false,
    forcedRelease: 'none',
  });

  provider.pads = [];
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: true,
    forcedRelease: 'input-disconnected',
  });
  assert.equal(input.sample().grapple.released, false, 'disconnect release is consumed once');

  dispatchKey(target, 'keyup', 'KeyW');
  input.detach(target as unknown as Window);
});

test('toggle mode browser events stay attached through keyup, detach on second press, and blur safely', () => {
  const { input, target } = createAttachedInput();
  input.setGrappleMode('toggle');

  dispatchKey(target, 'keydown', 'Space');
  assert.deepEqual(input.sample().grapple, { held: true, pressed: true, released: false, forcedRelease: 'none' });
  dispatchKey(target, 'keyup', 'Space');
  assert.deepEqual(input.sample().grapple, { held: true, pressed: false, released: false, forcedRelease: 'none' });
  dispatchKey(target, 'keydown', 'Space');
  assert.deepEqual(input.sample().grapple, { held: false, pressed: false, released: true, forcedRelease: 'none' });
  dispatchKey(target, 'keyup', 'Space');
  assert.equal(input.sample().grapple.released, false);

  dispatchKey(target, 'keydown', 'Space');
  assert.equal(input.sample().grapple.held, true);
  target.dispatchEvent(new Event('blur'));
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: true,
    forcedRelease: 'input-disabled',
  });
  assert.equal(input.sample().grapple.released, false);
  input.detach(target as unknown as Window);
});

test('settled toggle acknowledgement makes the next distinct press a fresh attach', () => {
  const { input, target } = createAttachedInput();
  input.setGrappleMode('toggle');

  dispatchKey(target, 'keydown', 'Space');
  assert.deepEqual(input.sample().grapple, {
    held: true,
    pressed: true,
    released: false,
    forcedRelease: 'none',
  });
  dispatchKey(target, 'keyup', 'Space');
  assert.equal(input.sample().grapple.held, true);

  input.acknowledgeActionSettled();
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: false,
    forcedRelease: 'none',
  });

  dispatchKey(target, 'keydown', 'Space');
  assert.deepEqual(input.sample().grapple, {
    held: true,
    pressed: true,
    released: false,
    forcedRelease: 'none',
  });
  input.detach(target as unknown as Window);
});

test('settled toggle acknowledgement does not fabricate a blur release while Space remains held', () => {
  const { input, target } = createAttachedInput();
  input.setGrappleMode('toggle');
  dispatchKey(target, 'keydown', 'Space');
  assert.equal(input.sample().grapple.pressed, true);

  input.acknowledgeActionSettled();
  target.dispatchEvent(new Event('blur'));
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: false,
    forcedRelease: 'none',
  });

  dispatchKey(target, 'keydown', 'Space');
  assert.equal(input.sample().grapple.pressed, true);
  input.detach(target as unknown as Window);
});

test('settled R2 toggle suppresses reconnect-held until a physical release and fresh press', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const provider = { pads: [pad], getGamepads() { return this.pads; } };
  const input = new Input(provider as never);
  input.setGrappleMode('toggle');
  input.setEnabled(true);

  buttons[7] = { pressed: true, value: 1 };
  assert.equal(input.sample().grapple.pressed, true);
  input.acknowledgeActionSettled();
  provider.pads = [];
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: false,
    forcedRelease: 'none',
  });

  provider.pads = [pad];
  assert.equal(input.sample().grapple.pressed, false, 'reconnect-held cannot attach');
  buttons[7] = { pressed: false, value: 0 };
  assert.equal(input.sample().grapple.pressed, false);
  buttons[7] = { pressed: true, value: 1 };
  assert.equal(input.sample().grapple.pressed, true, 'fresh R2 press attaches');
});

test('hold R2 cannot reattach after blur until a physical release and fresh press', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const provider = { getGamepads: () => [pad] };
  const input = new Input(provider as never);
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setEnabled(true);

  buttons[7] = { pressed: true, value: 1 };
  assert.equal(input.sample().grapple.pressed, true);
  target.dispatchEvent(new Event('blur'));
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: true,
    forcedRelease: 'input-disabled',
  });
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: false,
    forcedRelease: 'none',
  });

  buttons[7] = { pressed: false, value: 0 };
  assert.equal(input.sample().grapple.pressed, false);
  buttons[7] = { pressed: true, value: 1 };
  assert.equal(input.sample().grapple.pressed, true);
  input.detach(target as unknown as Window);
});

test('hold R2 cannot reattach after disconnect and reconnect-held', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const provider = { pads: [pad], getGamepads() { return this.pads; } };
  const input = new Input(provider as never);
  input.setEnabled(true);

  buttons[7] = { pressed: true, value: 1 };
  assert.equal(input.sample().grapple.pressed, true);
  provider.pads = [];
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: true,
    forcedRelease: 'input-disconnected',
  });
  provider.pads = [pad];
  assert.equal(input.sample().grapple.pressed, false);
  assert.equal(input.sample().grapple.held, false);
  buttons[7] = { pressed: false, value: 0 };
  input.sample();
  buttons[7] = { pressed: true, value: 1 };
  assert.equal(input.sample().grapple.pressed, true);
});

test('hold mode preserves disconnect truth after keyboard hands the union to R2', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const provider = { pads: [pad], getGamepads() { return this.pads; } };
  const input = new Input(provider as never);
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setEnabled(true);

  dispatchKey(target, 'keydown', 'Space');
  assert.equal(input.sample().grapple.pressed, true);
  buttons[7] = { pressed: true, value: 1 };
  assert.equal(input.sample().grapple.held, true);
  dispatchKey(target, 'keyup', 'Space');
  assert.deepEqual(input.sample().grapple, {
    held: true,
    pressed: false,
    released: false,
    forcedRelease: 'none',
  });

  provider.pads = [];
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: true,
    forcedRelease: 'input-disconnected',
  });
  input.detach(target as unknown as Window);
});

test('toggle event disconnect suppresses reconnect-held after R2 was already released', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const provider = { pads: [pad], getGamepads() { return this.pads; } };
  const input = new Input(provider as never);
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setGrappleMode('toggle');
  input.setEnabled(true);

  buttons[7] = { pressed: true, value: 1 };
  assert.equal(input.sample().grapple.pressed, true);
  buttons[7] = { pressed: false, value: 0 };
  assert.equal(input.sample().grapple.held, true);
  provider.pads = [];
  target.dispatchEvent(new Event('gamepaddisconnected'));
  assert.deepEqual(input.sample().grapple, {
    held: false,
    pressed: false,
    released: true,
    forcedRelease: 'input-disconnected',
  });

  buttons[7] = { pressed: true, value: 1 };
  provider.pads = [pad];
  assert.equal(input.sample().grapple.pressed, false);
  assert.equal(input.sample().grapple.held, false);
  buttons[7] = { pressed: false, value: 0 };
  input.sample();
  buttons[7] = { pressed: true, value: 1 };
  assert.equal(input.sample().grapple.pressed, true);
  input.detach(target as unknown as Window);
});
