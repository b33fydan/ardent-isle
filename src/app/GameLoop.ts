export type UpdateCallback = (fixedSeconds: number) => void;
export type RenderCallback = (alpha: number, nowMs: number) => void;

export interface GameLoopOptions {
  fixedSeconds?: number;
  maxFrameSeconds?: number;
  maxCatchUpSteps?: number;
  deterministic?: boolean;
}

export class GameLoop {
  readonly fixedSeconds: number;

  private readonly update: UpdateCallback;
  private readonly render: RenderCallback;
  private readonly maxFrameSeconds: number;
  private readonly maxCatchUpSteps: number;
  private readonly deterministic: boolean;
  private accumulator = 0;
  private lastNow = 0;
  private animationFrame = 0;
  private running = false;

  constructor(update: UpdateCallback, render: RenderCallback, options: GameLoopOptions = {}) {
    this.update = update;
    this.render = render;
    this.fixedSeconds = options.fixedSeconds ?? 1 / 60;
    this.maxFrameSeconds = options.maxFrameSeconds ?? 0.1;
    this.maxCatchUpSteps = options.maxCatchUpSteps ?? 5;
    this.deterministic = options.deterministic ?? false;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastNow = performance.now();
    this.animationFrame = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.animationFrame);
  }

  advanceTime(milliseconds: number): void {
    const boundedMs = Math.max(0, Math.min(milliseconds, 10_000));
    const steps = Math.max(1, Math.round(boundedMs / (this.fixedSeconds * 1000)));
    for (let step = 0; step < steps; step += 1) this.update(this.fixedSeconds);
    const nowMs = Math.max(this.lastNow, performance.now());
    this.lastNow = nowMs;
    this.render(1, nowMs);
  }

  private readonly tick = (nowMs: number): void => {
    if (!this.running) return;
    // A deterministic debug step can render between scheduling and delivery of
    // this RAF. Clamp the callback timestamp to the last submitted time so
    // receipt ledgers never observe a synthetic backwards frame.
    const monotonicNowMs = Math.max(nowMs, this.lastNow);

    if (!this.deterministic) {
      const elapsed = Math.min((monotonicNowMs - this.lastNow) / 1000, this.maxFrameSeconds);
      this.accumulator += Math.max(0, elapsed);
      let steps = 0;
      while (this.accumulator >= this.fixedSeconds && steps < this.maxCatchUpSteps) {
        this.update(this.fixedSeconds);
        this.accumulator -= this.fixedSeconds;
        steps += 1;
      }
      if (steps === this.maxCatchUpSteps) this.accumulator = 0;
    }

    this.lastNow = monotonicNowMs;
    this.render(this.deterministic ? 1 : this.accumulator / this.fixedSeconds, monotonicNowMs);
    this.animationFrame = requestAnimationFrame(this.tick);
  };
}
