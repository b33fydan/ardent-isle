import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type Material,
} from 'three';

import { createUnitCuboidGeometry } from './cuboids.ts';
import { ARDENT_PALETTE, type PaletteRole } from './palette.ts';

export interface VoxelChipPoolOptions {
  readonly material: Material;
  readonly capacity?: number;
  readonly gravity?: number;
}

export interface VoxelChipSpawn {
  readonly position: Readonly<Vector3>;
  readonly velocity: Readonly<Vector3>;
  readonly role: PaletteRole;
  readonly lifetime?: number;
  readonly size?: number;
  readonly spin?: number;
}

export interface VoxelChipBurst {
  readonly origin: Readonly<Vector3>;
  readonly role: PaletteRole;
  readonly seed?: number;
  readonly count?: number;
  readonly force?: number;
  readonly baseLifetime?: number;
  readonly lifetimeJitter?: number;
  readonly baseSize?: number;
  readonly sizeJitter?: number;
}

function nextRandom(state: { value: number }): number {
  let value = state.value | 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  state.value = value | 0;
  return (value >>> 0) / 0x1_0000_0000;
}

/** A deterministic, allocation-free-at-runtime pool of strict cuboid debris. */
export class VoxelChipPool {
  readonly mesh: InstancedMesh;
  readonly object: InstancedMesh;
  readonly capacity: number;
  readonly #gravity: number;
  readonly #alive: Uint8Array;
  readonly #age: Float32Array;
  readonly #life: Float32Array;
  readonly #size: Float32Array;
  readonly #px: Float32Array;
  readonly #py: Float32Array;
  readonly #pz: Float32Array;
  readonly #vx: Float32Array;
  readonly #vy: Float32Array;
  readonly #vz: Float32Array;
  readonly #rx: Float32Array;
  readonly #ry: Float32Array;
  readonly #rz: Float32Array;
  readonly #spin: Float32Array;
  readonly #matrix = new Matrix4();
  readonly #position = new Vector3();
  readonly #scale = new Vector3();
  readonly #quaternion = new Quaternion();
  readonly #yRotation = new Quaternion();
  readonly #zRotation = new Quaternion();
  readonly #eulerAxis = new Vector3();
  readonly #color = new Color();
  #activeCount = 0;
  #activeLimit: number;

  constructor(options: VoxelChipPoolOptions) {
    const capacity = options.capacity ?? 96;
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError(`Voxel chip capacity must be a positive integer; received ${capacity}`);
    }
    this.capacity = capacity;
    this.#activeLimit = capacity;
    this.#gravity = options.gravity ?? 12;
    this.#alive = new Uint8Array(capacity);
    this.#age = new Float32Array(capacity);
    this.#life = new Float32Array(capacity);
    this.#size = new Float32Array(capacity);
    this.#px = new Float32Array(capacity);
    this.#py = new Float32Array(capacity);
    this.#pz = new Float32Array(capacity);
    this.#vx = new Float32Array(capacity);
    this.#vy = new Float32Array(capacity);
    this.#vz = new Float32Array(capacity);
    this.#rx = new Float32Array(capacity);
    this.#ry = new Float32Array(capacity);
    this.#rz = new Float32Array(capacity);
    this.#spin = new Float32Array(capacity);

    const geometry = createUnitCuboidGeometry(0xffffff, { lowerContact: false });
    geometry.name = 'Ardent/VoxelChip';
    this.mesh = new InstancedMesh(geometry, options.material, capacity);
    this.mesh.name = 'Ardent/VoxelChipPool';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    this.object = this.mesh;
    this.#color.set(ARDENT_PALETTE.beacon);
    for (let slot = 0; slot < capacity; slot += 1) {
      this.mesh.setColorAt(slot, this.#color);
    }
    if (this.mesh.instanceColor !== null) {
      this.mesh.instanceColor.setUsage(DynamicDrawUsage);
    }
    this.clear();
  }

  get activeCount(): number {
    return this.#activeCount;
  }

  /**
   * Caps both live particles and submitted instances without resizing the
   * fixed-capacity GPU buffers. Lowering the limit deterministically retires
   * the newest particles first so the submitted prefix is immediately valid.
   */
  setActiveLimit(limit: number): void {
    if (!Number.isInteger(limit) || limit < 0 || limit > this.capacity) {
      throw new RangeError(
        `Voxel chip active limit must be an integer from 0 to ${this.capacity}; received ${limit}`,
      );
    }
    this.#activeLimit = limit;
    while (this.#activeCount > limit) {
      this.#retire(this.#activeCount - 1);
    }
    this.mesh.userData.activeLimit = limit;
  }

  get activeLimit(): number {
    return this.#activeLimit;
  }

  spawn(chip: VoxelChipSpawn): boolean {
    if (this.#activeCount >= this.#activeLimit) return false;
    const slot = this.#activeCount;

    const lifetime = chip.lifetime ?? 0.62;
    const size = chip.size ?? 0.11;
    if (!(lifetime > 0 && Number.isFinite(lifetime))) {
      throw new RangeError(`Voxel chip lifetime must be positive and finite; received ${lifetime}`);
    }
    if (!(size > 0 && Number.isFinite(size))) {
      throw new RangeError(`Voxel chip size must be positive and finite; received ${size}`);
    }

    this.#alive[slot] = 1;
    this.#activeCount += 1;
    this.#age[slot] = 0;
    this.#life[slot] = lifetime;
    this.#size[slot] = size;
    this.#px[slot] = chip.position.x;
    this.#py[slot] = chip.position.y;
    this.#pz[slot] = chip.position.z;
    this.#vx[slot] = chip.velocity.x;
    this.#vy[slot] = chip.velocity.y;
    this.#vz[slot] = chip.velocity.z;
    this.#rx[slot] = 0;
    this.#ry[slot] = 0;
    this.#rz[slot] = 0;
    this.#spin[slot] = chip.spin ?? 8;
    this.#color.set(ARDENT_PALETTE[chip.role]);
    this.mesh.setColorAt(slot, this.#color);
    this.#writeMatrix(slot, 1);
    this.mesh.count = this.#activeCount;
    this.mesh.visible = true;
    this.mesh.userData.submittedInstances = this.#activeCount;
    if (this.mesh.instanceColor !== null) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    return true;
  }

  burst(options: VoxelChipBurst): number {
    const count = Math.max(0, Math.floor(options.count ?? 9));
    const force = options.force ?? 3.2;
    const baseLifetime = options.baseLifetime ?? 0.45;
    const lifetimeJitter = options.lifetimeJitter ?? 0.34;
    const baseSize = options.baseSize ?? 0.075;
    const sizeJitter = options.sizeJitter ?? 0.065;
    if (!Number.isFinite(baseLifetime) || baseLifetime <= 0) {
      throw new RangeError(`Voxel chip burst base lifetime must be positive and finite; received ${baseLifetime}`);
    }
    if (!Number.isFinite(lifetimeJitter) || lifetimeJitter < 0) {
      throw new RangeError(`Voxel chip burst lifetime jitter must be nonnegative and finite; received ${lifetimeJitter}`);
    }
    if (!Number.isFinite(baseSize) || baseSize <= 0) {
      throw new RangeError(`Voxel chip burst base size must be positive and finite; received ${baseSize}`);
    }
    if (!Number.isFinite(sizeJitter) || sizeJitter < 0) {
      throw new RangeError(`Voxel chip burst size jitter must be nonnegative and finite; received ${sizeJitter}`);
    }
    const random = { value: (options.seed ?? 0x51_f1_23) || 1 };
    let spawned = 0;
    for (let index = 0; index < count; index += 1) {
      const angle = nextRandom(random) * Math.PI * 2;
      const outward = force * (0.58 + nextRandom(random) * 0.52);
      const velocity = this.#eulerAxis.set(
        Math.cos(angle) * outward,
        force * (0.55 + nextRandom(random) * 0.65),
        Math.sin(angle) * outward,
      );
      if (this.spawn({
        position: options.origin,
        velocity,
        role: options.role,
        lifetime: baseLifetime + nextRandom(random) * lifetimeJitter,
        size: baseSize + nextRandom(random) * sizeJitter,
        spin: (nextRandom(random) < 0.5 ? -1 : 1) * (6 + nextRandom(random) * 8),
      })) {
        spawned += 1;
      }
    }
    return spawned;
  }

  update(deltaSeconds: number): void {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
    if (dt === 0 || this.#activeCount === 0) return;

    let slot = 0;
    while (slot < this.#activeCount) {
      this.#age[slot] = (this.#age[slot] ?? 0) + dt;
      const age = this.#age[slot] ?? 0;
      const life = this.#life[slot] ?? 1;
      if (age >= life) {
        this.#retire(slot);
        continue;
      }

      this.#vy[slot] = (this.#vy[slot] ?? 0) - this.#gravity * dt;
      const drag = Math.exp(-1.8 * dt);
      this.#vx[slot] = (this.#vx[slot] ?? 0) * drag;
      this.#vz[slot] = (this.#vz[slot] ?? 0) * drag;
      this.#px[slot] = (this.#px[slot] ?? 0) + (this.#vx[slot] ?? 0) * dt;
      this.#py[slot] = (this.#py[slot] ?? 0) + (this.#vy[slot] ?? 0) * dt;
      this.#pz[slot] = (this.#pz[slot] ?? 0) + (this.#vz[slot] ?? 0) * dt;
      const spin = this.#spin[slot] ?? 0;
      this.#rx[slot] = (this.#rx[slot] ?? 0) + spin * dt;
      this.#ry[slot] = (this.#ry[slot] ?? 0) + spin * 0.73 * dt;
      this.#rz[slot] = (this.#rz[slot] ?? 0) - spin * 0.41 * dt;
      const remaining = 1 - age / life;
      this.#writeMatrix(slot, Math.min(1, remaining * 4));
      slot += 1;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    this.#alive.fill(0);
    this.#activeCount = 0;
    for (let slot = 0; slot < this.capacity; slot += 1) {
      this.#matrix.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(slot, this.#matrix);
    }
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.userData.activeLimit = this.#activeLimit;
    this.mesh.userData.submittedInstances = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }

  #retire(slot: number): void {
    const lastLiveSlot = this.#activeCount - 1;
    if (slot < 0 || slot > lastLiveSlot || this.#alive[slot] === 0) return;
    if (slot !== lastLiveSlot) this.#copySlot(lastLiveSlot, slot);
    this.#alive[lastLiveSlot] = 0;
    this.#activeCount -= 1;
    this.#matrix.makeScale(0, 0, 0);
    this.mesh.setMatrixAt(lastLiveSlot, this.#matrix);
    this.mesh.count = this.#activeCount;
    this.mesh.visible = this.#activeCount > 0;
    this.mesh.userData.submittedInstances = this.#activeCount;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor !== null) this.mesh.instanceColor.needsUpdate = true;
  }

  #copySlot(from: number, to: number): void {
    this.#alive[to] = 1;
    this.#age[to] = this.#age[from] ?? 0;
    this.#life[to] = this.#life[from] ?? 0;
    this.#size[to] = this.#size[from] ?? 0;
    this.#px[to] = this.#px[from] ?? 0;
    this.#py[to] = this.#py[from] ?? 0;
    this.#pz[to] = this.#pz[from] ?? 0;
    this.#vx[to] = this.#vx[from] ?? 0;
    this.#vy[to] = this.#vy[from] ?? 0;
    this.#vz[to] = this.#vz[from] ?? 0;
    this.#rx[to] = this.#rx[from] ?? 0;
    this.#ry[to] = this.#ry[from] ?? 0;
    this.#rz[to] = this.#rz[from] ?? 0;
    this.#spin[to] = this.#spin[from] ?? 0;
    this.mesh.getMatrixAt(from, this.#matrix);
    this.mesh.setMatrixAt(to, this.#matrix);
    if (this.mesh.instanceColor !== null) {
      this.mesh.getColorAt(from, this.#color);
      this.mesh.setColorAt(to, this.#color);
    }
  }

  #writeMatrix(slot: number, lifeScale: number): void {
    this.#position.set(this.#px[slot] ?? 0, this.#py[slot] ?? 0, this.#pz[slot] ?? 0);
    const scalar = (this.#size[slot] ?? 0) * lifeScale;
    this.#scale.set(scalar, scalar * 0.72, scalar * 0.9);
    const rx = this.#rx[slot] ?? 0;
    const ry = this.#ry[slot] ?? 0;
    const rz = this.#rz[slot] ?? 0;
    this.#quaternion.setFromAxisAngle(this.#eulerAxis.set(1, 0, 0), rx);
    this.#yRotation.setFromAxisAngle(this.#eulerAxis.set(0, 1, 0), ry);
    this.#zRotation.setFromAxisAngle(this.#eulerAxis.set(0, 0, 1), rz);
    this.#quaternion.multiply(this.#yRotation).multiply(this.#zRotation);
    this.#matrix.compose(this.#position, this.#quaternion, this.#scale);
    this.mesh.setMatrixAt(slot, this.#matrix);
  }
}
