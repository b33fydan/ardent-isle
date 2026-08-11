export interface MoveInput {
  screenX: number;
  screenY: number;
  active: boolean;
}

const MOVEMENT_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
]);

// A tap can begin and end between two fixed updates. Keeping its edge alive for
// three samples makes that tap observable for roughly 50 ms at 60 Hz without
// adding release lag to a key that has already been sampled while held.
const MINIMUM_TAP_SAMPLES = 3;

export class Input {
  private readonly held = new Set<string>();
  private readonly bufferedSamples = new Map<string, number>();
  private enabled = false;
  private fullscreenHandler: (() => void) | null = null;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.clearMovement();
  }

  onFullscreen(handler: () => void): void {
    this.fullscreenHandler = handler;
  }

  getMove(): MoveInput {
    if (!this.enabled) return { screenX: 0, screenY: 0, active: false };

    const left = this.isActive('KeyA') || this.isActive('ArrowLeft');
    const right = this.isActive('KeyD') || this.isActive('ArrowRight');
    const up = this.isActive('KeyW') || this.isActive('ArrowUp');
    const down = this.isActive('KeyS') || this.isActive('ArrowDown');
    let x = Number(right) - Number(left);
    let y = Number(up) - Number(down);
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }

    this.consumeBufferedSample();
    return { screenX: x, screenY: y, active: length > 0 };
  }

  attach(target: Window = window): void {
    target.addEventListener('keydown', this.onKeyDown, { passive: false });
    target.addEventListener('keyup', this.onKeyUp, { passive: false });
    target.addEventListener('blur', this.onBlur);
  }

  detach(target: Window = window): void {
    target.removeEventListener('keydown', this.onKeyDown);
    target.removeEventListener('keyup', this.onKeyUp);
    target.removeEventListener('blur', this.onBlur);
    this.clearMovement();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (MOVEMENT_KEYS.has(event.code)) {
      event.preventDefault();
      if (this.enabled) {
        const wasHeld = this.held.has(event.code);
        this.held.add(event.code);
        if (!event.repeat && !wasHeld) {
          // Reset, rather than accumulate, so rapid taps remain bounded.
          this.bufferedSamples.set(event.code, MINIMUM_TAP_SAMPLES);
        }
      }
    }
    if (event.code === 'KeyF' && !event.repeat) {
      event.preventDefault();
      this.fullscreenHandler?.();
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (MOVEMENT_KEYS.has(event.code)) {
      event.preventDefault();
      this.held.delete(event.code);
    }
  };

  private readonly onBlur = (): void => {
    this.clearMovement();
  };

  private isActive(code: string): boolean {
    return this.held.has(code) || (this.bufferedSamples.get(code) ?? 0) > 0;
  }

  private consumeBufferedSample(): void {
    for (const [code, remaining] of this.bufferedSamples) {
      if (remaining <= 1) this.bufferedSamples.delete(code);
      else this.bufferedSamples.set(code, remaining - 1);
    }
  }

  private clearMovement(): void {
    this.held.clear();
    this.bufferedSamples.clear();
  }
}
