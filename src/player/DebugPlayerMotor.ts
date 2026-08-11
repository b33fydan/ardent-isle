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

export class DebugPlayerMotor {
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

  constructor(private readonly terrain: TerrainProbe, options: PlayerMotorOptions = {}) {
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
    this.previousPosition.copy(this.position);

    // A fixed 45-degree isometric rig: screen-right and screen-up become
    // orthogonal world-space diagonals.
    const worldX = (input.screenX - input.screenY) * Math.SQRT1_2;
    const worldZ = (-input.screenX - input.screenY) * Math.SQRT1_2;
    this.desiredVelocity.set(worldX * this.speed, 0, worldZ * this.speed);

    const rate = input.active ? this.acceleration : this.deceleration;
    this.velocity.x = moveToward(this.velocity.x, this.desiredVelocity.x, rate * fixedSeconds);
    this.velocity.z = moveToward(this.velocity.z, this.desiredVelocity.z, rate * fixedSeconds);

    this.desiredPosition.copy(this.position).addScaledVector(this.velocity, fixedSeconds);
    const resolved = this.terrain.resolveHorizontalMove(this.position, this.desiredPosition, this.radius);
    this.position.x = resolved.x;
    this.position.z = resolved.z;
    this.position.y = this.terrain.getHeight(this.position.x, this.position.z);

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

  getInterpolated(alpha: number, target = new Vector3()): Vector3 {
    return target.lerpVectors(this.previousPosition, this.position, alpha);
  }

  get speedRatio(): number {
    return Math.min(1, Math.hypot(this.velocity.x, this.velocity.z) / this.speed);
  }
}

function moveToward(value: number, target: number, maximumDelta: number): number {
  if (Math.abs(target - value) <= maximumDelta) return target;
  return value + Math.sign(target - value) * maximumDelta;
}
