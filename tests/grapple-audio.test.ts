// @ts-nocheck -- Node test environment deliberately has no Web Audio globals.
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  GrappleAudio,
  resolveGrappleAudioTransition,
  type CombatAudioEvent,
  type ArchiveAudioEvent,
} from '../src/audio/GrappleAudio.ts';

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

test('combat cues require explicit unlock and reuse the existing context and master action bus', () => {
  const context = new FakeAudioContext();
  let factoryCalls = 0;
  const audio = new GrappleAudio(() => {
    factoryCalls += 1;
    return context as unknown as AudioContext;
  });

  audio.playCombat('telegraph', 'tell:1');
  assert.equal(factoryCalls, 0, 'first combat observation cannot cold-create a context');

  audio.play('fire');
  assert.equal(factoryCalls, 1, 'existing grapple API preserves its lazy context behavior');
  assert.equal(context.gains.length, 2, 'one master bus and one grapple event voice exist');
  audio.playCombat('attack', 'attack:pre-unlock');
  assert.equal(context.oscillators.length, 1, 'an existing context is still combat-locked before unlock');

  audio.unlock();
  assert.equal(factoryCalls, 1, 'unlock reuses the already-created action context');
  audio.playCombat('attack', 'attack:pre-unlock');
  assert.equal(context.oscillators.length, 1, 'a pre-unlock cue token is consumed rather than replayed stale');
  audio.playCombat('attack', 'attack:1');
  assert.equal(context.oscillators.length, 2);
  assert.equal(context.gains[0].connections[0], context.destination, 'all voices share one action bus');
  assert.equal(context.gains[2].connections[0], context.gains[0]);

  audio.dispose();
});

test('all combat beats are distinct, keyed idempotently, and mute-authoritative', () => {
  const context = new FakeAudioContext();
  const audio = new GrappleAudio(() => context as unknown as AudioContext);
  const events: readonly CombatAudioEvent[] = [
    'telegraph',
    'attack',
    'hit',
    'dodge',
    'ward-block',
    'interrupt',
    'defeat',
  ];
  audio.unlock();

  for (const [index, event] of events.entries()) {
    audio.playCombat(event, `${event}:${index}`);
    audio.playCombat(event, `${event}:${index}`);
  }
  assert.equal(context.oscillators.length, events.length, 'render-frame repeats emit one voice per gameplay cue');
  assert.equal(new Set(context.oscillators.map((voice) => voice.frequency.values[0])).size, events.length);
  assert.equal(new Set(context.oscillators.map((voice) => voice.type)).size >= 4, true);

  const actionBus = context.gains[0];
  audio.setMuted(true);
  assert.equal(actionBus.gain.value, 0, 'mute closes the shared action bus immediately');
  audio.playCombat('hit', 'hit:muted');
  assert.equal(context.oscillators.length, events.length);
  audio.setMuted(false);
  assert.equal(actionBus.gain.value, 1);
  audio.playCombat('hit', 'hit:muted');
  assert.equal(context.oscillators.length, events.length, 'unmute cannot replay a cue consumed while muted');
  audio.playCombat('hit', 'hit:next');
  assert.equal(context.oscillators.length, events.length + 1);

  audio.dispose();
});

test('Archive-loop cues share the unlocked bus and consume tokens while muted', () => {
  const context = new FakeAudioContext();
  const audio = new GrappleAudio(() => context as unknown as AudioContext);
  const events: readonly ArchiveAudioEvent[] = [
    'collect',
    'dusk',
    'placement',
    'pulse',
    'night-threat',
    'first-dawn',
  ];
  audio.unlock();
  for (const [index, event] of events.entries()) {
    audio.playArchive(event, `${event}:${index}`);
    audio.playArchive(event, `${event}:${index}`);
  }
  assert.equal(context.oscillators.length, events.length);
  assert.equal(new Set(context.oscillators.map((voice) => voice.frequency.values[0])).size, events.length);

  audio.setMuted(true);
  audio.playArchive('pulse', 'pulse:muted');
  audio.setMuted(false);
  audio.playArchive('pulse', 'pulse:muted');
  assert.equal(context.oscillators.length, events.length);
  audio.playArchive('pulse', 'pulse:next');
  assert.equal(context.oscillators.length, events.length + 1);
  audio.dispose();
});

class FakeAudioParam {
  value = 0.0001;
  readonly values: number[] = [];
  setValueAtTime(value: number): void { this.value = value; this.values.push(value); }
  exponentialRampToValueAtTime(value: number): void { this.value = value; this.values.push(value); }
  linearRampToValueAtTime(value: number): void { this.value = value; this.values.push(value); }
  cancelScheduledValues(): void {}
}

class FakeOscillator {
  readonly frequency = new FakeAudioParam();
  type = 'sine';
  started = 0;
  stopped = 0;

  connect(destination: unknown): unknown { return destination; }
  start(): void { this.started += 1; }
  stop(): void { this.stopped += 1; }
}

class FakeGain {
  readonly gain = new FakeAudioParam();
  readonly connections: unknown[] = [];
  connect(destination: unknown): FakeGain { this.connections.push(destination); return this; }
}

class FakeAudioContext {
  readonly state = 'running';
  readonly currentTime = 1;
  readonly destination = {};
  readonly oscillators: FakeOscillator[] = [];
  readonly gains: FakeGain[] = [];
  closed = 0;

  createOscillator(): FakeOscillator {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }

  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  close(): Promise<void> { this.closed += 1; return Promise.resolve(); }
  resume(): Promise<void> { return Promise.resolve(); }
}
