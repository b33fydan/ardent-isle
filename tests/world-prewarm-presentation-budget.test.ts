// @ts-nocheck -- Node 22 runs stripped TypeScript; the browser bundle does not ship @types/node.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const APP_SOURCE = readFileSync(
  new URL('../src/app/ArdentIsleApp.ts', import.meta.url),
  'utf8',
);

test('chip presentation suspends prewarm before streaming and rechecks after event bursts', () => {
  const updateStart = APP_SOURCE.indexOf('private update(fixedSeconds: number): void');
  const preStreamSync = APP_SOURCE.indexOf(
    'this.world.setPrewarmSuspended(this.chips.activeCount > 0);',
    updateStart,
  );
  const streamUpdate = APP_SOURCE.indexOf(
    'this.world.update(this.motor.position.x, this.motor.position.z);',
    updateStart,
  );
  const chipUpdate = APP_SOURCE.indexOf('this.chips.update(fixedSeconds);', streamUpdate);
  const preRenderSync = APP_SOURCE.indexOf(
    'this.world.setPrewarmSuspended(this.chips.activeCount > 0);',
    preStreamSync + 1,
  );

  assert.ok(updateStart >= 0);
  assert.ok(preStreamSync > updateStart && preStreamSync < streamUpdate);
  assert.ok(chipUpdate > streamUpdate && preRenderSync > chipUpdate);
});
