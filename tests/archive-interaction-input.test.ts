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

function createButtons(): Array<{ pressed: boolean; value: number }> {
  return Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
}

test('interaction adds no browser listener beyond the existing Input authority', () => {
  class RecordingTarget extends EventTarget {
    readonly listenerTypes: string[] = [];

    override addEventListener(type: string, callback: EventListenerOrEventListenerObject | null, options?: unknown): void {
      this.listenerTypes.push(type);
      super.addEventListener(type, callback, options as never);
    }
  }
  const target = new RecordingTarget();
  const input = new Input();
  input.attach(target as unknown as Window);
  assert.deepEqual(target.listenerTypes, ['keydown', 'keyup', 'blur', 'gamepaddisconnected']);
  input.detach(target as unknown as Window);
});

test('KeyE exposes one interact press/hold/release edge through the existing Input listeners', () => {
  const input = new Input();
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setEnabled(true);

  const down = dispatchKey(target, 'keydown', 'KeyE');
  assert.equal(down.defaultPrevented, true);
  assert.deepEqual(input.sample().interact, { held: true, pressed: true, released: false });
  assert.deepEqual(input.sample().interact, { held: true, pressed: false, released: false });

  dispatchKey(target, 'keydown', 'KeyE', true);
  assert.deepEqual(input.sample().interact, { held: true, pressed: false, released: false });
  const up = dispatchKey(target, 'keyup', 'KeyE');
  assert.equal(up.defaultPrevented, true);
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: true });
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: false });

  input.detach(target as unknown as Window);
});

test('standard gamepad A/button 0 maps to interact with exact edges and source', () => {
  const buttons = createButtons();
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const input = new Input({ getGamepads: () => [pad] } as never);
  input.setEnabled(true);

  buttons[0] = { pressed: false, value: 0.75 };
  const pressed = input.sample();
  assert.deepEqual(pressed.interact, { held: true, pressed: true, released: false });
  assert.equal(pressed.source, 'gamepad');
  assert.deepEqual(input.sample().interact, { held: true, pressed: false, released: false });

  buttons[0] = { pressed: false, value: 0 };
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: true });
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: false });
});

test('keyboard and gamepad interact sources form one union without partial-source edges', () => {
  const buttons = createButtons();
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const input = new Input({ getGamepads: () => [pad] } as never);
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setEnabled(true);

  dispatchKey(target, 'keydown', 'KeyE');
  assert.deepEqual(input.sample().interact, { held: true, pressed: true, released: false });
  buttons[0] = { pressed: true, value: 1 };
  assert.deepEqual(input.sample().interact, { held: true, pressed: false, released: false });
  dispatchKey(target, 'keyup', 'KeyE');
  assert.deepEqual(input.sample().interact, { held: true, pressed: false, released: false });
  buttons[0] = { pressed: false, value: 0 };
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: true });

  input.detach(target as unknown as Window);
});

test('blur, disable, and detach clear interact edges without manufacturing a later press', () => {
  const input = new Input();
  const target = new EventTarget();
  input.attach(target as unknown as Window);
  input.setEnabled(true);

  dispatchKey(target, 'keydown', 'KeyE');
  assert.equal(input.sample().interact.pressed, true);
  target.dispatchEvent(new Event('blur'));
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: false });
  dispatchKey(target, 'keyup', 'KeyE');
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: false });

  dispatchKey(target, 'keydown', 'KeyE');
  dispatchKey(target, 'keyup', 'KeyE');
  input.setEnabled(false);
  input.setEnabled(true);
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: false });

  dispatchKey(target, 'keydown', 'KeyE');
  input.detach(target as unknown as Window);
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: false });
});

test('gamepad disconnect releases interact once and reconnect-held is suppressed until a fresh press', () => {
  const buttons = createButtons();
  const pad = { connected: true, axes: [0, 0, 0, 0], buttons };
  const provider = { pads: [pad], getGamepads() { return this.pads; } };
  const input = new Input(provider as never);
  input.setEnabled(true);

  buttons[0] = { pressed: true, value: 1 };
  assert.equal(input.sample().interact.pressed, true);
  provider.pads = [];
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: true });
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: false });

  provider.pads = [pad];
  assert.deepEqual(input.sample().interact, { held: false, pressed: false, released: false });
  buttons[0] = { pressed: false, value: 0 };
  input.sample();
  buttons[0] = { pressed: true, value: 1 };
  assert.deepEqual(input.sample().interact, { held: true, pressed: true, released: false });
});

test('blur, disable, and disconnect expose one controller buffer-clear reason', () => {
  const input = new Input(null);
  const target = new EventTarget();
  input.setEnabled(true);
  input.attach(target as unknown as Window);
  target.dispatchEvent(new Event('blur'));
  assert.equal(input.consumeInteractionBufferClearReason(), 'blur');
  assert.equal(input.consumeInteractionBufferClearReason(), null);
  input.setEnabled(false);
  assert.equal(input.consumeInteractionBufferClearReason(), 'input-disabled');
  input.setEnabled(true);
  target.dispatchEvent(new Event('gamepaddisconnected'));
  assert.equal(input.consumeInteractionBufferClearReason(), 'input-disconnected');
  input.detach(target as unknown as Window);
});

test('pure resolver attributes KeyE and gamepad A while retaining one union edge', () => {
  const buttons = createButtons();
  buttons[0] = { pressed: true, value: 1 };
  const resolved = resolvePlayerInput({
    keyboardMove: { screenX: 0, screenY: 0, active: false },
    keyboardGrappleHeld: false,
    keyboardPressed: false,
    keyboardReleased: false,
    keyboardInteractHeld: true,
    keyboardInteractPressed: true,
    keyboardInteractReleased: false,
    gamepad: { connected: true, axes: [0, 0, 0, 0], buttons },
    previousGamepadGrappleHeld: false,
    previousGamepadInteractHeld: false,
    previousGrappleHeld: false,
    previousInteractHeld: false,
    forcedRelease: 'none',
  });

  assert.deepEqual(resolved.snapshot.interact, { held: true, pressed: true, released: false });
  assert.equal(resolved.snapshot.source, 'keyboard');
  assert.equal(resolved.gamepadInteractHeld, true);
});
