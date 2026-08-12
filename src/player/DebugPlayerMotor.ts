import { Vector2, Vector3 } from 'three';
import type { MoveInput } from './Input.ts';

export interface TerrainProbe {
  getHeight(worldX: number, worldZ: number): number;
  resolveHorizontalMove(from: Readonly<Vector3>, desired: Readonly<Vector3>, radius: number): Vector3;
}

export interface PlayerMotorOptions {
  speed?: number;
  acceleration?: number;
  deceleration?: number;
  radius?: number;
}

export interface FallingStep {
  readonly position: Readonly<{ x: number; y: number; z: number }>;
  readonly velocity: Readonly<{ x: number; y: number; z: number }>;
}

/** Production kinematic position authority. It is data/simulation only, never a scene node. */
export class ProductionPlayerMotor {
  readonly position = new Vector3(0, 0, 0);
  readonly previousPosition = new Vector3(0, 0, 0);
  readonly velocity = new Vector3(0, 0, 0);
  readonly facing = new Vector2(0, 1);

  private readonly desiredVelocity = new Vector3();
  private readonly desiredPosition = new Vector3();
  private readonly speed: number;
  private readonly acceleration: number;
  private readonly deceleration: number;
  private readonly radius: number;
  private footstepDistance = 0;
  private footstepCallback: ((position: Readonly<Vector3>) => void) | null = null;
  private readonly terrain: TerrainProbe;

  constructor(terrain: TerrainProbe, options: PlayerMotorOptions = {}) {
    this.terrain = terrain;
    this.speed = options.speed ?? 6.1;
    this.acceleration = options.acceleration ?? 42;
    this.deceleration = options.deceleration ?? 52;
    this.radius = options.radius ?? 0.34;
  }

  spawn(worldX: number, worldZ: number): void {
    const height = this.terrain.getHeight(worldX, worldZ);
    this.position.set(worldX, height, worldZ);
    this.previousPosition.copy(this.position);
    this.velocity.set(0, 0, 0);
  }

  onFootstep(callback: (position: Readonly<Vector3>) => void): void {
    this.footstepCallback = callback;
  }

  update(input: MoveInput, fixedSeconds: number): void {
    this.updateGrounded(input, fixedSeconds);
  }

  spawnAt(position: Readonly<{ x: number; y: number; z: number }>): void {
    this.position.set(position.x, position.y, position.z);
    this.previousPosition.copy(this.position);
    this.velocity.set(0, 0, 0);
  }

  updateGrounded(input: MoveInput, fixedSeconds: number, speedScale = 1, brakingRate?: number): void {
    this.previousPosition.copy(this.position);

    // A fixed 45-degree isometric rig: screen-right and screen-up become
    // orthogonal world-space diagonals.
    const worldX = (input.screenX - input.screenY) * Math.SQRT1_2;
    const worldZ = (-input.screenX - input.screenY) * Math.SQRT1_2;
    this.desiredVelocity.set(worldX * this.speed * speedScale, 0, worldZ * this.speed * speedScale);

    const rate = input.active ? this.acceleration : (brakingRate ?? this.deceleration);
    this.velocity.x = moveToward(this.velocity.x, this.desiredVelocity.x, rate * fixedSeconds);
    this.velocity.z = moveToward(this.velocity.z, this.desiredVelocity.z, rate * fixedSeconds);

    this.desiredPosition.copy(this.position).addScaledVector(this.velocity, fixedSeconds);
    const resolved = this.terrain.resolveHorizontalMove(this.position, this.desiredPosition, this.radius);
    this.position.copy(resolved);

    const planarSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (planarSpeed > 0.15) {
      this.facing.set(this.velocity.x / planarSpeed, this.velocity.z / planarSpeed);
      const travelled = Math.hypot(
        this.position.x - this.previousPosition.x,
        this.position.z - this.previousPosition.z,
      );
      this.footstepDistance += travelled;
      if (this.footstepDistance >= 0.88) {
        this.footstepDistance %= 0.88;
        this.footstepCallback?.(this.position);
      }
    }
  }

  /** One externally-authored kinematic write for grapple/fall/recovery updates. */
  writeKinematic(position: Readonly<{ x: number; y: number; z: number }>, velocity: Readonly<{ x: number; y: number; z: number }>): void {
    this.previousPosition.copy(this.position);
    this.position.set(position.x, position.y, position.z);
    this.velocity.set(velocity.x, velocity.y, velocity.z);
  }

  updateFalling(fixedSeconds: number, gravity = 28, terminalSpeed = 18, horizontalDrag = 5): void {
    const step = this.sampleFalling(fixedSeconds, gravity, terminalSpeed, horizontalDrag);
    this.writeKinematic(step.position, step.velocity);
  }

  sampleFalling(fixedSeconds: number, gravity = 28, terminalSpeed = 18, horizontalDrag = 5): FallingStep {
    const velocityY = Math.max(-terminalSpeed, this.velocity.y - gravity * fixedSeconds);
    const drag = Math.max(0, 1 - horizontalDrag * fixedSeconds);
    const velocityX = this.velocity.x * drag;
    const velocityZ = this.velocity.z * drag;
    return Object.freeze({
      position: Object.freeze({
        x: this.position.x + velocityX * fixedSeconds,
        y: this.position.y + velocityY * fixedSeconds,
        z: this.position.z + velocityZ * fixedSeconds,
      }),
      velocity: Object.freeze({ x: velocityX, y: velocityY, z: velocityZ }),
    });
  }

  getInterpolated(alpha: number, target = new Vector3()): Vector3 {
    return target.lerpVectors(this.previousPosition, this.position, alpha);
  }

  get speedRatio(): number {
    return Math.min(1, Math.hypot(this.velocity.x, this.velocity.z) / this.speed);
  }
}

/** Compatibility name for the accepted Slice 0/1 app while integration migrates. */
export class DebugPlayerMotor extends ProductionPlayerMotor {}

function moveToward(value: number, target: number, maximumDelta: number): number {
  if (Math.abs(target - value) <= maximumDelta) return target;
  return value + Math.sign(target - value) * maximumDelta;
}
