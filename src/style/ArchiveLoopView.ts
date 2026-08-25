import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Material,
} from 'three';

import type { WorldPoint3 } from '../world/types.ts';
import { createUnitCuboidGeometry } from './cuboids.ts';
import { ARDENT_PALETTE } from './palette.ts';

export const ARCHIVE_LOOP_INSTANCE_CAPACITY = 32;
export const ARCHIVE_PULSE_PART_COUNT = 4;

export interface ArchiveLoopViewState {
  readonly wardEmber: Readonly<{
    readonly visible: boolean;
    readonly position: WorldPoint3;
  }>;
  readonly carried: Readonly<{
    readonly visible: boolean;
    readonly playerPosition: WorldPoint3;
    readonly playerFacing: Readonly<{ x: number; z: number }>;
  }>;
  readonly preview: Readonly<{
    readonly position: WorldPoint3;
    readonly valid: boolean;
  }> | null;
  readonly beacon: Readonly<{
    readonly position: WorldPoint3;
  }> | null;
  readonly pulse: Readonly<{
    readonly position: WorldPoint3;
    /** Closed zero-through-one presentation progress. */
    readonly progress: number;
  }> | null;
}

interface CuboidPart {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly color: number;
}

const EMBER_PARTS = Object.freeze([
  Object.freeze({ x: 0, y: 0, z: 0, sx: 0.28, sy: 0.34, sz: 0.28 }),
  Object.freeze({ x: -0.17, y: 0.13, z: 0.04, sx: 0.18, sy: 0.20, sz: 0.18 }),
  Object.freeze({ x: 0.15, y: 0.10, z: -0.06, sx: 0.16, sy: 0.18, sz: 0.16 }),
]);

/** One strict-cuboid batch for pickup, carried Ember, preview, Beacon, and pulse. */
export class ArchiveLoopView {
  readonly mesh: InstancedMesh;
  readonly object: InstancedMesh;
  readonly capacity = ARCHIVE_LOOP_INSTANCE_CAPACITY;

  readonly #matrix = new Matrix4();
  readonly #position = new Vector3();
  readonly #color = new Color();

  constructor(material: Material) {
    const geometry = createUnitCuboidGeometry(0xffffff, { lowerContact: true });
    geometry.name = 'Ardent/ArchiveLoopVoxel';
    this.mesh = new InstancedMesh(geometry, material, this.capacity);
    this.mesh.name = 'Ardent/ArchiveLoopBatch';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData.strictVoxel = true;
    this.mesh.userData.axisAlignedCuboids = true;
    this.mesh.userData.pool = 'archive-loop';
    this.object = this.mesh;
    this.clear();
  }

  update(state: ArchiveLoopViewState): void {
    const parts: CuboidPart[] = [];
    if (state.wardEmber.visible) {
      this.#appendEmber(parts, state.wardEmber.position, 1, 0, 0);
    }
    if (state.carried.visible) {
      const facingLength = Math.hypot(state.carried.playerFacing.x, state.carried.playerFacing.z);
      const forwardX = facingLength > 1e-6 ? state.carried.playerFacing.x / facingLength : 0;
      const forwardZ = facingLength > 1e-6 ? state.carried.playerFacing.z / facingLength : 1;
      const rightX = forwardZ;
      const rightZ = -forwardX;
      this.#appendEmber(parts, {
        x: state.carried.playerPosition.x - forwardX * 0.22 + rightX * 0.46,
        y: state.carried.playerPosition.y + 1.28,
        z: state.carried.playerPosition.z - forwardZ * 0.22 + rightZ * 0.46,
      }, 0.72, 0, 0);
    }
    if (state.preview !== null) this.#appendPreview(parts, state.preview.position, state.preview.valid);
    if (state.beacon !== null) this.#appendBeacon(parts, state.beacon.position);
    if (state.pulse !== null) this.#appendPulse(parts, state.pulse.position, state.pulse.progress);
    if (parts.length > this.capacity) {
      throw new RangeError(`Archive loop presentation exceeded ${this.capacity} cuboids`);
    }

    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index]!;
      this.#matrix.makeScale(part.sx, part.sy, part.sz);
      this.#position.set(part.x, part.y, part.z);
      this.#matrix.setPosition(this.#position);
      this.mesh.setMatrixAt(index, this.#matrix);
      this.#color.set(part.color);
      this.mesh.setColorAt(index, this.#color);
    }
    for (let index = parts.length; index < this.mesh.count; index += 1) {
      this.#matrix.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(index, this.#matrix);
    }
    this.mesh.count = parts.length;
    this.mesh.visible = parts.length > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor !== null) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.userData.usedInstances = parts.length;
    this.mesh.userData.wardEmberVisible = state.wardEmber.visible;
    this.mesh.userData.carriedVisible = state.carried.visible;
    this.mesh.userData.previewValid = state.preview?.valid ?? null;
    this.mesh.userData.beaconVisible = state.beacon !== null;
    this.mesh.userData.pulseVisible = state.pulse !== null;
    this.mesh.userData.pulsePartCount = state.pulse === null ? 0 : ARCHIVE_PULSE_PART_COUNT;
  }

  clear(): void {
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.userData.usedInstances = 0;
    this.mesh.userData.wardEmberVisible = false;
    this.mesh.userData.carriedVisible = false;
    this.mesh.userData.previewValid = null;
    this.mesh.userData.beaconVisible = false;
    this.mesh.userData.pulseVisible = false;
    this.mesh.userData.pulsePartCount = 0;
  }

  get activeCount(): number {
    return Number(this.mesh.userData.usedInstances ?? 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }

  #appendEmber(parts: CuboidPart[], position: WorldPoint3, scale: number, dx: number, dz: number): void {
    for (const part of EMBER_PARTS) {
      parts.push({
        x: position.x + dx + part.x * scale,
        y: position.y + part.y * scale,
        z: position.z + dz + part.z * scale,
        sx: part.sx * scale,
        sy: part.sy * scale,
        sz: part.sz * scale,
        color: part === EMBER_PARTS[0] ? ARDENT_PALETTE.beacon : ARDENT_PALETTE.ember,
      });
    }
  }

  #appendPreview(parts: CuboidPart[], position: WorldPoint3, valid: boolean): void {
    const color = valid ? ARDENT_PALETTE.saltFoam : ARDENT_PALETTE.granite;
    const warm = valid ? ARDENT_PALETTE.ember : ARDENT_PALETTE.stormSlate;
    parts.push(
      { x: position.x, y: position.y + 0.05, z: position.z, sx: 0.64, sy: 0.10, sz: 0.64, color },
      { x: position.x - 0.28, y: position.y + 0.28, z: position.z, sx: 0.10, sy: 0.46, sz: 0.10, color },
      { x: position.x + 0.28, y: position.y + 0.28, z: position.z, sx: 0.10, sy: 0.46, sz: 0.10, color },
      { x: position.x, y: position.y + 0.50, z: position.z, sx: 0.62, sy: 0.10, sz: 0.10, color },
      { x: position.x, y: position.y + 0.72, z: position.z, sx: 0.18, sy: 0.34, sz: 0.18, color: warm },
    );
  }

  #appendBeacon(parts: CuboidPart[], position: WorldPoint3): void {
    parts.push(
      { x: position.x, y: position.y + 0.08, z: position.z, sx: 0.78, sy: 0.16, sz: 0.78, color: ARDENT_PALETTE.basalt },
      { x: position.x, y: position.y + 0.30, z: position.z, sx: 0.36, sy: 0.34, sz: 0.36, color: ARDENT_PALETTE.cinderStone },
      { x: position.x, y: position.y + 0.65, z: position.z, sx: 0.22, sy: 0.44, sz: 0.22, color: ARDENT_PALETTE.quartz },
      { x: position.x, y: position.y + 0.98, z: position.z, sx: 0.42, sy: 0.22, sz: 0.42, color: ARDENT_PALETTE.ember },
      { x: position.x, y: position.y + 1.20, z: position.z, sx: 0.24, sy: 0.30, sz: 0.24, color: ARDENT_PALETTE.beacon },
      { x: position.x - 0.34, y: position.y + 0.20, z: position.z, sx: 0.14, sy: 0.24, sz: 0.14, color: ARDENT_PALETTE.granite },
      { x: position.x + 0.34, y: position.y + 0.20, z: position.z, sx: 0.14, sy: 0.24, sz: 0.14, color: ARDENT_PALETTE.granite },
      { x: position.x, y: position.y + 0.20, z: position.z + 0.34, sx: 0.14, sy: 0.24, sz: 0.14, color: ARDENT_PALETTE.granite },
    );
  }

  #appendPulse(parts: CuboidPart[], position: WorldPoint3, rawProgress: number): void {
    if (!Number.isFinite(rawProgress)) throw new TypeError('Archive pulse progress must be finite');
    const progress = Math.max(0, Math.min(1, rawProgress));
    const radius = 0.85 + progress * 1.9;
    const thickness = 0.14 * (1 - progress * 0.45);
    const span = radius * 1.72;
    const y = position.y + 0.12 + progress * 0.08;
    const color = ARDENT_PALETTE.beacon;
    parts.push(
      { x: position.x, y, z: position.z - radius, sx: span, sy: thickness, sz: thickness, color },
      { x: position.x, y, z: position.z + radius, sx: span, sy: thickness, sz: thickness, color },
      { x: position.x - radius, y, z: position.z, sx: thickness, sy: thickness, sz: span, color },
      { x: position.x + radius, y, z: position.z, sx: thickness, sy: thickness, sz: span, color },
    );
  }
}
