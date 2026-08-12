export interface MoveInput {
  readonly screenX: number;
  readonly screenY: number;
  readonly active: boolean;
}

export interface WorldAimInput {
  readonly x: number;
  readonly z: number;
  readonly active: boolean;
}

export type PlayerInputSource = 'none' | 'keyboard' | 'gamepad';
export type ForcedGrappleRelease = 'none' | 'input-disabled' | 'input-disconnected';
export type GrappleInteractionMode = 'hold' | 'toggle';

export interface GrappleButtonInput {
  readonly held: boolean;
  readonly pressed: boolean;
  readonly released: boolean;
  readonly forcedRelease: ForcedGrappleRelease;
}

export interface PlayerInputSnapshot {
  readonly move: MoveInput;
  readonly grappleAimWorld: WorldAimInput;
  readonly grapple: GrappleButtonInput;
  readonly source: PlayerInputSource;
  readonly gamepadConnected: boolean;
}

export interface GamepadButtonSnapshot {
  readonly pressed?: boolean;
  readonly value?: number;
}

export interface GamepadSnapshot {
  readonly connected: boolean;
  readonly axes: readonly number[];
  readonly buttons: readonly GamepadButtonSnapshot[];
}

export interface RawPlayerInputSnapshot {
  readonly keyboardMove: MoveInput;
  readonly keyboardGrappleHeld: boolean;
  readonly keyboardPressed: boolean;
  readonly keyboardReleased: boolean;
  readonly gamepad: GamepadSnapshot | null;
  readonly previousGamepadGrappleHeld: boolean;
  readonly previousGrappleHeld: boolean;
  readonly forcedRelease: ForcedGrappleRelease;
  readonly grappleMode?: GrappleInteractionMode;
}

export interface ResolvedPlayerInput {
  readonly snapshot: PlayerInputSnapshot;
  readonly gamepadGrappleHeld: boolean;
}

const MOVEMENT_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
]);
const MINIMUM_TAP_SAMPLES = 3;
const STICK_DEADZONE = 0.35;
const GAMEPAD_R2 = 7;
const GAMEPAD_DPAD_UP = 12;
const GAMEPAD_DPAD_DOWN = 13;
const GAMEPAD_DPAD_LEFT = 14;
const GAMEPAD_DPAD_RIGHT = 15;

interface GamepadProvider {
  getGamepads(): ArrayLike<Gamepad | null>;
}

/** Camera-independent conversion shared by movement, keyboard aim, and sticks. */
export function screenToWorldDirection(screenX: number, screenY: number): WorldAimInput {
  const magnitude = Math.hypot(screenX, screenY);
  if (magnitude < STICK_DEADZONE) return Object.freeze({ x: 0, z: 0, active: false });
  const normalizedX = screenX / magnitude;
  const normalizedY = screenY / magnitude;
  return Object.freeze({
    x: (normalizedX - normalizedY) * Math.SQRT1_2,
    z: (-normalizedX - normalizedY) * Math.SQRT1_2,
    active: true,
  });
}

/** Pure browser-gamepad mapping. Tests pass plain snapshots, never navigator state. */
export function resolvePlayerInput(raw: RawPlayerInputSnapshot): ResolvedPlayerInput {
  const gamepad = raw.gamepad?.connected ? raw.gamepad : null;
  const leftStick = gamepad
    ? deadzoneStick(gamepad.axes[0] ?? 0, -(gamepad.axes[1] ?? 0))
    : inactiveMove();
  const dpad = gamepad ? readDpad(gamepad.buttons) : inactiveMove();
  const gamepadMove = leftStick.active ? leftStick : dpad;
  const keyboardWins = raw.keyboardMove.active;
  const move = keyboardWins ? raw.keyboardMove : gamepadMove;

  const rightStick = gamepad
    ? deadzoneStick(gamepad.axes[2] ?? 0, -(gamepad.axes[3] ?? 0))
    : inactiveMove();
  const aimScreen = rightStick.active ? rightStick : move;
  const gamepadHeld = gamepad ? isButtonHeld(gamepad.buttons[GAMEPAD_R2]) : false;
  const combinedHeld = raw.keyboardGrappleHeld || gamepadHeld;
  const gamepadReleased = !gamepadHeld && raw.previousGamepadGrappleHeld;
  const forced = raw.forcedRelease;
  const grappleMode = raw.grappleMode ?? 'hold';
  const gamepadPressed = gamepadHeld && !raw.previousGamepadGrappleHeld;
  let held: boolean;
  let pressed: boolean;
  let released: boolean;
  if (grappleMode === 'toggle') {
    const physicalPress = raw.keyboardPressed || gamepadPressed;
    held = forced === 'none'
      && (physicalPress ? !raw.previousGrappleHeld : raw.previousGrappleHeld);
    pressed = !raw.previousGrappleHeld && held;
    released = forced !== 'none' || (raw.previousGrappleHeld && !held);
  } else {
    const transientKeyboardTap = raw.keyboardPressed
      && raw.keyboardReleased
      && !raw.previousGrappleHeld
      && !combinedHeld;
    held = forced === 'none' && combinedHeld;
    pressed = forced === 'none'
      && !raw.previousGrappleHeld
      && (combinedHeld || raw.keyboardPressed);
    released = forced !== 'none'
      || (raw.previousGrappleHeld && !combinedHeld)
      || transientKeyboardTap;
  }
  const source: PlayerInputSource = keyboardWins || raw.keyboardGrappleHeld || raw.keyboardPressed || raw.keyboardReleased
    ? 'keyboard'
    : gamepad && (gamepadMove.active || rightStick.active || gamepadHeld || gamepadReleased)
      ? 'gamepad'
      : 'none';

  return Object.freeze({
    gamepadGrappleHeld: gamepadHeld,
    snapshot: Object.freeze({
      move: freezeMove(move),
      grappleAimWorld: screenToWorldDirection(aimScreen.screenX, aimScreen.screenY),
      grapple: Object.freeze({
        held,
        pressed,
        released,
        forcedRelease: forced,
      }),
      source,
      gamepadConnected: gamepad !== null,
    }),
  });
}

export class Input {
  private readonly held = new Set<string>();
  private readonly bufferedSamples = new Map<string, number>();
  private enabled = false;
  private fullscreenHandler: (() => void) | null = null;
  private keyboardGrappleHeld = false;
  private keyboardGrapplePressed = false;
  private keyboardGrappleReleased = false;
  private previousGamepadGrappleHeld = false;
  private previousGrappleHeld = false;
  private forcedRelease: ForcedGrappleRelease = 'none';
  private grappleMode: GrappleInteractionMode = 'hold';
  private grappleOwner: Exclude<PlayerInputSource, 'none'> | null = null;
  private suppressGamepadPressUntilRelease = false;
  private readonly gamepads: GamepadProvider | null;

  constructor(gamepads: GamepadProvider | null = defaultGamepadProvider()) {
    this.gamepads = gamepads;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this.clearAll('input-disabled');
  }

  setGrappleMode(mode: GrappleInteractionMode): void {
    if (mode === this.grappleMode) return;
    this.grappleMode = mode;
    this.clearAll('input-disabled');
  }

  /**
   * Clears a completed toggle action without inventing a device release edge.
   * Physical Space/R2 state is intentionally retained so another action still
   * requires a distinct physical press.
   */
  acknowledgeActionSettled(): void {
    if (this.grappleMode !== 'toggle' || !this.previousGrappleHeld) return;
    if (this.previousGamepadGrappleHeld) this.suppressGamepadPressUntilRelease = true;
    this.previousGrappleHeld = false;
    this.grappleOwner = null;
  }

  onFullscreen(handler: () => void): void {
    this.fullscreenHandler = handler;
  }

  /** One fixed-update sample. Every grapple edge is consumed exactly once here. */
  sample(): PlayerInputSnapshot {
    if (!this.enabled) return disabledSnapshot(this.consumeForcedRelease());
    const keyboardMove = this.readKeyboardMove();
    const gamepad = this.readGamepad();
    const rawGamepadGrappleHeld = gamepad
      ? isButtonHeld(gamepad.buttons[GAMEPAD_R2])
      : false;
    if (this.suppressGamepadPressUntilRelease && gamepad && !rawGamepadGrappleHeld) {
      this.suppressGamepadPressUntilRelease = false;
    }
    const resolvedGamepad = this.suppressGamepadPressUntilRelease && gamepad
      ? withoutGrappleButton(gamepad)
      : gamepad;
    const previousGamepadGrappleHeld = this.previousGamepadGrappleHeld
      || (this.suppressGamepadPressUntilRelease && rawGamepadGrappleHeld);
    const grappleInitiator: Exclude<PlayerInputSource, 'none'> | null = this.keyboardGrapplePressed
      ? 'keyboard'
      : resolvedGamepad && rawGamepadGrappleHeld && !previousGamepadGrappleHeld
        ? 'gamepad'
        : null;
    const gamepadOwnsLogicalHold = this.grappleMode === 'toggle'
      ? this.grappleOwner === 'gamepad'
      : this.previousGamepadGrappleHeld;
    const disconnectedOwnedGrapple = (
      this.previousGrappleHeld
      && gamepadOwnsLogicalHold
      && gamepad === null
      && !this.keyboardGrappleHeld
    );
    if (disconnectedOwnedGrapple) {
      this.suppressGamepadPressUntilRelease = true;
    }
    if (disconnectedOwnedGrapple && this.forcedRelease === 'none') {
      this.forcedRelease = 'input-disconnected';
    }
    const resolved = resolvePlayerInput({
      keyboardMove,
      keyboardGrappleHeld: this.keyboardGrappleHeld,
      keyboardPressed: this.keyboardGrapplePressed,
      keyboardReleased: this.keyboardGrappleReleased,
      gamepad: resolvedGamepad,
      previousGamepadGrappleHeld,
      previousGrappleHeld: this.previousGrappleHeld,
      forcedRelease: this.consumeForcedRelease(),
      grappleMode: this.grappleMode,
    });
    this.previousGamepadGrappleHeld = resolved.gamepadGrappleHeld;
    this.previousGrappleHeld = resolved.snapshot.grapple.held;
    if (resolved.snapshot.grapple.pressed) {
      this.grappleOwner = grappleInitiator;
    }
    if (resolved.snapshot.grapple.released) this.grappleOwner = null;
    this.keyboardGrapplePressed = false;
    this.keyboardGrappleReleased = false;
    this.consumeBufferedSample();
    return resolved.snapshot;
  }

  /** Slice 0/1 compatibility. New integration should call sample() once per update. */
  getMove(): MoveInput {
    return this.sample().move;
  }

  attach(target: Window = window): void {
    target.addEventListener('keydown', this.onKeyDown, { passive: false });
    target.addEventListener('keyup', this.onKeyUp, { passive: false });
    target.addEventListener('blur', this.onBlur);
    target.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
  }

  detach(target: Window = window): void {
    target.removeEventListener('keydown', this.onKeyDown);
    target.removeEventListener('keyup', this.onKeyUp);
    target.removeEventListener('blur', this.onBlur);
    target.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    this.clearAll('input-disabled');
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (MOVEMENT_KEYS.has(event.code)) {
      event.preventDefault();
      if (this.enabled) {
        const wasHeld = this.held.has(event.code);
        this.held.add(event.code);
        if (!event.repeat && !wasHeld) this.bufferedSamples.set(event.code, MINIMUM_TAP_SAMPLES);
      }
    }
    if (event.code === 'Space') {
      event.preventDefault();
      if (this.enabled && !event.repeat && !this.keyboardGrappleHeld) {
        this.keyboardGrappleHeld = true;
        this.keyboardGrapplePressed = true;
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
    if (event.code === 'Space') {
      event.preventDefault();
      if (this.keyboardGrappleHeld || this.keyboardGrapplePressed) {
        this.keyboardGrappleHeld = false;
        this.keyboardGrappleReleased = true;
      }
    }
  };

  private readonly onBlur = (): void => this.clearAll('input-disabled');
  private readonly onGamepadDisconnected = (): void => this.clearGamepad('input-disconnected');

  private readKeyboardMove(): MoveInput {
    const left = this.isActive('KeyA') || this.isActive('ArrowLeft');
    const right = this.isActive('KeyD') || this.isActive('ArrowRight');
    const up = this.isActive('KeyW') || this.isActive('ArrowUp');
    const down = this.isActive('KeyS') || this.isActive('ArrowDown');
    let x = Number(right) - Number(left);
    let y = Number(up) - Number(down);
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    return Object.freeze({ screenX: x, screenY: y, active: length > 0 });
  }

  private readGamepad(): GamepadSnapshot | null {
    const pads = this.gamepads?.getGamepads();
    if (!pads) return null;
    for (let index = 0; index < pads.length; index += 1) {
      const pad = pads[index];
      if (!pad?.connected) continue;
      return { connected: true, axes: [...pad.axes], buttons: pad.buttons.map((button) => ({ pressed: button.pressed, value: button.value })) };
    }
    return null;
  }

  private isActive(code: string): boolean {
    return this.held.has(code) || (this.bufferedSamples.get(code) ?? 0) > 0;
  }

  private consumeBufferedSample(): void {
    for (const [code, remaining] of this.bufferedSamples) {
      if (remaining <= 1) this.bufferedSamples.delete(code);
      else this.bufferedSamples.set(code, remaining - 1);
    }
  }

  private consumeForcedRelease(): ForcedGrappleRelease {
    const reason = this.forcedRelease;
    this.forcedRelease = 'none';
    return reason;
  }

  private clearGamepad(reason: ForcedGrappleRelease): void {
    const gamepadOwnsLogicalHold = this.grappleMode === 'toggle'
      ? this.grappleOwner === 'gamepad'
      : this.previousGamepadGrappleHeld;
    if (this.previousGamepadGrappleHeld || (this.previousGrappleHeld && gamepadOwnsLogicalHold)) {
      this.suppressGamepadPressUntilRelease = true;
    }
    if (
      this.previousGrappleHeld
      && gamepadOwnsLogicalHold
      && !this.keyboardGrappleHeld
    ) {
      this.forcedRelease = reason;
    }
    this.previousGamepadGrappleHeld = false;
  }

  private clearAll(reason: ForcedGrappleRelease): void {
    const grappleWasActive = this.previousGrappleHeld;
    if (this.previousGamepadGrappleHeld) this.suppressGamepadPressUntilRelease = true;
    this.held.clear();
    this.bufferedSamples.clear();
    this.keyboardGrappleHeld = false;
    this.keyboardGrapplePressed = false;
    this.keyboardGrappleReleased = false;
    this.previousGamepadGrappleHeld = false;
    this.previousGrappleHeld = false;
    this.grappleOwner = null;
    if (grappleWasActive) this.forcedRelease = reason;
  }
}

function defaultGamepadProvider(): GamepadProvider | null {
  return typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function' ? navigator : null;
}

function withoutGrappleButton(gamepad: GamepadSnapshot): GamepadSnapshot {
  return {
    connected: gamepad.connected,
    axes: gamepad.axes,
    buttons: gamepad.buttons.map((button, index) => (
      index === GAMEPAD_R2 ? { pressed: false, value: 0 } : button
    )),
  };
}

function isButtonHeld(button: GamepadButtonSnapshot | undefined): boolean {
  return button?.pressed === true || (button?.value ?? 0) >= 0.5;
}

function readDpad(buttons: readonly GamepadButtonSnapshot[]): MoveInput {
  const x = Number(isButtonHeld(buttons[GAMEPAD_DPAD_RIGHT])) - Number(isButtonHeld(buttons[GAMEPAD_DPAD_LEFT]));
  const y = Number(isButtonHeld(buttons[GAMEPAD_DPAD_UP])) - Number(isButtonHeld(buttons[GAMEPAD_DPAD_DOWN]));
  return normalizeMove(x, y);
}

function deadzoneStick(x: number, y: number): MoveInput {
  const magnitude = Math.hypot(x, y);
  if (magnitude < STICK_DEADZONE) return inactiveMove();
  const scaled = Math.min(1, (magnitude - STICK_DEADZONE) / (1 - STICK_DEADZONE));
  return Object.freeze({ screenX: x / magnitude * scaled, screenY: y / magnitude * scaled, active: true });
}

function normalizeMove(x: number, y: number): MoveInput {
  const magnitude = Math.hypot(x, y);
  if (magnitude === 0) return inactiveMove();
  const scale = magnitude > 1 ? 1 / magnitude : 1;
  return Object.freeze({ screenX: x * scale, screenY: y * scale, active: true });
}

function inactiveMove(): MoveInput {
  return Object.freeze({ screenX: 0, screenY: 0, active: false });
}

function freezeMove(value: MoveInput): MoveInput {
  return Object.freeze({ screenX: value.screenX, screenY: value.screenY, active: value.active });
}

function disabledSnapshot(forcedRelease: ForcedGrappleRelease): PlayerInputSnapshot {
  return Object.freeze({
    move: inactiveMove(),
    grappleAimWorld: Object.freeze({ x: 0, z: 0, active: false }),
    grapple: Object.freeze({ held: false, pressed: false, released: forcedRelease !== 'none', forcedRelease }),
    source: 'none',
    gamepadConnected: false,
  });
}
