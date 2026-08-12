// @ts-nocheck -- Node test environment deliberately has no Web Audio globals.
import assert from 'node:assert/strict';
import test from 'node:test';

import { GrappleAudio, resolveGrappleAudioTransition } from '../src/audio/GrappleAudio.ts';

test('grapple audio remains an optional presentation surface without browser audio', () => {
  const audio = new GrappleAudio();
  assert.doesNotThrow(() => audio.setMuted(true));
  assert.doesNotThrow(() => audio.play('candidate-valid'));
  assert.doesNotThrow(() => audio.unlock());
  assert.doesNotThrow(() => audio.dispose());
});

test('audio transition truth follows action-owned tether phases and emits one cue per detach', () => {
  for (const current of ['Grounded', 'Falling', 'Landing']) {
    assert.deepEqual(resolveGrappleAudioTransition('Pulling', current), {
      tensionActive: false,
      detached: true,
    });
  }
  assert.deepEqual(resolveGrappleAudioTransition('Firing', 'Grounded'), {
    tensionActive: false,
    detached: true,
  });
  assert.deepEqual(resolveGrappleAudioTransition('Firing', 'Pulling'), {
    tensionActive: true,
    detached: false,
  });
  assert.deepEqual(resolveGrappleAudioTransition('Seeking', 'Grounded'), {
    tensionActive: false,
    detached: false,
  });
  assert.deepEqual(resolveGrappleAudioTransition('Grounded', 'Grounded'), {
    tensionActive: false,
    detached: false,
  });
});

test('the deterministic tension voice is single-instance, idempotent, and mute-safe', () => {
  const context = new FakeAudioContext();
  const audio = new GrappleAudio(() => context as unknown as AudioContext);

  audio.setTensionActive(true);
  audio.setTensionActive(true);
  assert.equal(context.oscillators.length, 1);
  assert.equal(context.oscillators[0].started, 1);

  audio.setTensionActive(false);
  audio.setTensionActive(false);
  assert.equal(context.oscillators[0].stopped, 1);

  audio.setTensionActive(true);
  assert.equal(context.oscillators.length, 2);
  audio.setMuted(true);
  assert.equal(context.oscillators[1].stopped, 1);
  audio.play('landing');
  assert.equal(context.oscillators.length, 2);

  audio.setMuted(false);
  audio.setTensionActive(true);
  assert.equal(context.oscillators.length, 3);
  audio.dispose();
  assert.equal(context.oscillators[2].stopped, 1);
  assert.equal(context.closed, 1);
});

class FakeAudioParam {
  value = 0.0001;
  setValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
  linearRampToValueAtTime(): void {}
  cancelScheduledValues(): void {}
}

class FakeOscillator {
  readonly frequency = new FakeAudioParam();
  type = 'sine';
  started = 0;
  stopped = 0;

  connect(): FakeOscillator { return this; }
  start(): void { this.started += 1; }
  stop(): void { this.stopped += 1; }
}

class FakeGain {
  readonly gain = new FakeAudioParam();
  connect(): FakeGain { return this; }
}

class FakeAudioContext {
  readonly state = 'running';
  readonly currentTime = 1;
  readonly destination = {};
  readonly oscillators: FakeOscillator[] = [];
  closed = 0;

  createOscillator(): FakeOscillator {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }

  createGain(): FakeGain { return new FakeGain(); }
  close(): Promise<void> { this.closed += 1; return Promise.resolve(); }
  resume(): Promise<void> { return Promise.resolve(); }
}
