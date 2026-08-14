// @ts-nocheck
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('app integration locks receipt truth, snapshots endpoints, records release, and closes before teleport', () => {
  const source = readFileSync(new URL('../src/app/ArdentIsleApp.ts', import.meta.url), 'utf8');
  assert.match(source, /lockTarget:\s*\{/);
  assert.doesNotMatch(source, /\n\s*selection:\s*selected\s*\?/);
  assert.match(source, /resolveGrappleReceiptPhases\(/);
  assert.match(source, /phase === 'latch' \|\| phase === 'landing'/);
  assert.match(source, /captureGrappleChunkSnapshot\(\)/);
  assert.match(source, /recordTargetQueryMilliseconds: \(milliseconds\) => this\.perf\.record\('targetQuery'/);
  assert.match(source, /radius:\s*0\.34/);
  assert.match(source, /this\.previousActionState === 'Grounded'/);
  assert.match(source, /this\.actionSnapshot\.state === 'Seeking'/);
  assert.match(source, /this\.input\.acknowledgeActionSettled\(\)/);
  assert.match(source, /const promptTarget = this\.grapplePresentationFrames\.resolve\(/);
  assert.match(source, /promptTarget\?\.kind === 'fixed-anchor'/);
  assert.match(source, /this\.actionSnapshot\.state === 'Seeking' \|\| lockedThisUpdate/);
  assert.match(source, /lockedTargetId: grapplePresentation === 'locked'/);

  const finalize = source.indexOf("this.finalizeActiveGrappleAttempt(performance.now(), 'debug-teleport')");
  const reset = source.indexOf('this.action.reset({ x: worldX, y: height, z: worldZ });');
  assert.ok(finalize >= 0 && reset >= 0 && finalize < reset);
});

test('accessibility remains presentation/input mapping and never enters target truth', () => {
  const app = readFileSync(new URL('../src/app/ArdentIsleApp.ts', import.meta.url), 'utf8');
  const input = readFileSync(new URL('../src/player/Input.ts', import.meta.url), 'utf8');
  const targeting = readFileSync(new URL('../src/grapple/targeting.ts', import.meta.url), 'utf8');

  assert.match(app, /this\.input\.setGrappleMode\(this\.accessibility\.grappleMode\)/);
  assert.match(app, /this\.camera\.setReducedMotion\(this\.accessibility\.reduceCameraMotion\)/);
  assert.match(app, /this\.grappleAudio\.setMuted\(this\.accessibility\.muted\)/);
  assert.match(app, /getGrapplePromptText\(this\.lastActiveInputSource, this\.accessibility\.grappleMode\)/);
  assert.match(input, /grappleMode/);
  assert.doesNotMatch(targeting, /Accessibility|grappleMode|reduceCameraMotion|muted/);
});
