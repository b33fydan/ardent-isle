// @ts-nocheck -- Node 22 strips test types; browser Storage is represented by a tiny fake.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ACCESSIBILITY_STORAGE_KEY,
  getGrapplePromptText,
  loadAccessibilitySettings,
  saveAccessibilitySettings,
} from '../src/app/AccessibilitySettings.ts';

class MemoryStorage {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

test('accessibility defaults are restrained and OS reduced motion seeds only clean storage', () => {
  const cleanStorage = new MemoryStorage();
  assert.deepEqual(loadAccessibilitySettings(cleanStorage, false), {
    grappleMode: 'hold',
    muted: false,
    reduceCameraMotion: false,
    grapplePromptSeen: false,
  });
  assert.deepEqual(loadAccessibilitySettings(cleanStorage, true), {
    grappleMode: 'hold',
    muted: false,
    reduceCameraMotion: true,
    grapplePromptSeen: false,
  });
});

test('accessibility settings persist locally, validate malformed values, and preserve a clean first-use proof', () => {
  const storage = new MemoryStorage();
  saveAccessibilitySettings(storage, {
    grappleMode: 'toggle',
    muted: true,
    reduceCameraMotion: true,
    grapplePromptSeen: true,
  });
  assert.deepEqual(loadAccessibilitySettings(storage, false), {
    grappleMode: 'toggle',
    muted: true,
    reduceCameraMotion: true,
    grapplePromptSeen: true,
  });

  storage.setItem(ACCESSIBILITY_STORAGE_KEY, '{"grappleMode":"broken","muted":"yes"}');
  assert.deepEqual(loadAccessibilitySettings(storage, false), {
    grappleMode: 'hold',
    muted: false,
    reduceCameraMotion: false,
    grapplePromptSeen: false,
  });

  const cleanStorage = new MemoryStorage();
  assert.equal(loadAccessibilitySettings(cleanStorage, false).grapplePromptSeen, false);
});

test('the one-line first-use prompt follows both active input source and grapple mode', () => {
  assert.equal(getGrapplePromptText('keyboard', 'hold'), 'Hold Space to retrieve');
  assert.equal(getGrapplePromptText('gamepad', 'hold'), 'Hold R2 to retrieve');
  assert.equal(getGrapplePromptText('keyboard', 'toggle'), 'Press Space to attach · press again to release');
  assert.equal(getGrapplePromptText('gamepad', 'toggle'), 'Press R2 to attach · press again to release');
});
