import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Material,
} from 'three';

import { createUnitCuboidGeometry } from './cuboids.ts';
import { ARDENT_PALETTE } from './palette.ts';

export interface GrappleTetherState {
  readonly visible: boolean;
  readonly start: Readonly<Vector3>;
  readonly end: Readonly<Vector3>;
  readonly progress?: number;
  readonly valid?: boolean;
  readonly mode?: 'traversal' | 'combat' | 'interrupt';
}

export const GRAPPLE_TETHER_CAPACITY = 24;

/**
 * Presentation values are public so the bounded voxel/readability contract can
 * be pinned without reaching into live Three.js state.
 */
export const GRAPPLE_TETHER_PRESENTATION = Object.freeze({
  targetSpacing: 0.38,
  quantization: 0.12,
  bodyScale: Object.freeze({ x: 0.22, y: 0.18, z: 0.22 }),
  headScale: Object.freeze({ x: 0.46, y: 0.54, z: 0.46 }),
  validBodyTone: ARDENT_PALETTE.saltFoam,
  validHeadTone: ARDENT_PALETTE.beacon,
  invalidTone: ARDENT_PALETTE.ember,
} as const);

/** Additive combat emphasis; traversal keeps the exact inherited values above. */
export const GRAPPLE_COMBAT_TETHER_PRESENTATION = Object.freeze({
  bodyScale: Object.freeze({ x: 0.30, y: 0.24, z: 0.30 }),
  headScale: Object.freeze({ x: 0.62, y: 0.70, z: 0.62 }),
  interruptBodyTone: ARDENT_PALETTE.beacon,
  interruptHeadTone: ARDENT_PALETTE.saltFoam,
} as const);

/** One fixed-capacity axis-aligned cuboid chain; no runtime geometry allocation. */
export class GrappleTetherView {
  readonly mesh: InstancedMesh;
  readonly object: InstancedMesh;
  readonly capacity = GRAPPLE_TETHER_CAPACITY;
  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private readonly color = new Color();

  constructor(material: Material) {
    const geometry = createUnitCuboidGeometry(0xffffff);
    geometry.name = 'Ardent/GrappleTetherVoxel';
    this.mesh = new InstancedMesh(geometry, material, this.capacity);
    this.mesh.name = 'Ardent/GrappleTether';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.userData.strictVoxel = true;
    this.mesh.userData.pool = 'grapple-tether';
    this.object = this.mesh;
    // Prewarm the fixed instance-color buffer during construction. setColorAt
    // can otherwise allocate it on the first visible update.
    this.color.set(GRAPPLE_TETHER_PRESENTATION.validBodyTone);
    for (let index = 0; index < this.capacity; index += 1) {
      this.mesh.setColorAt(index, this.color);
    }
    this.clear();
  }

  update(state: GrappleTetherState): void {
    if (!state.visible) {
      this.clear();
      return;
    }
    const progress = Math.min(1, Math.max(0, state.progress ?? 1));
    const mode = state.mode ?? 'traversal';
    const dx = state.end.x - state.start.x;
    const dy = state.end.y - state.start.y;
    const dz = state.end.z - state.start.z;
    const visibleDistance = Math.hypot(dx, dy, dz) * progress;
    const used = Math.min(
      this.capacity,
      Math.max(1, Math.ceil(visibleDistance / GRAPPLE_TETHER_PRESENTATION.targetSpacing)),
    );

    for (let index = 0; index < this.capacity; index += 1) {
      if (index >= used) {
        this.matrix.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(index, this.matrix);
        continue;
      }
      const t = used === 1 ? progress : progress * (index / (used - 1));
      // Quantized positions preserve a strict stair-step line rather than a
      // rotated rope, while a small anisotropic box gives it visual rhythm.
      this.position.set(
        quantize(state.start.x + dx * t, GRAPPLE_TETHER_PRESENTATION.quantization),
        quantize(state.start.y + dy * t, GRAPPLE_TETHER_PRESENTATION.quantization),
        quantize(state.start.z + dz * t, GRAPPLE_TETHER_PRESENTATION.quantization),
      );
      const head = index === used - 1;
      const combatEmphasis = mode === 'combat' || mode === 'interrupt';
      const presentationScale = combatEmphasis
        ? head
          ? GRAPPLE_COMBAT_TETHER_PRESENTATION.headScale
          : GRAPPLE_COMBAT_TETHER_PRESENTATION.bodyScale
        : head
          ? GRAPPLE_TETHER_PRESENTATION.headScale
          : GRAPPLE_TETHER_PRESENTATION.bodyScale;
      this.scale.set(presentationScale.x, presentationScale.y, presentationScale.z);
      this.color.set(
        state.valid === false
          ? GRAPPLE_TETHER_PRESENTATION.invalidTone
          : mode === 'interrupt'
            ? head
              ? GRAPPLE_COMBAT_TETHER_PRESENTATION.interruptHeadTone
              : GRAPPLE_COMBAT_TETHER_PRESENTATION.interruptBodyTone
          : head
            ? GRAPPLE_TETHER_PRESENTATION.validHeadTone
            : GRAPPLE_TETHER_PRESENTATION.validBodyTone,
      );
      this.matrix.makeScale(this.scale.x, this.scale.y, this.scale.z);
      this.matrix.setPosition(this.position);
      this.mesh.setMatrixAt(index, this.matrix);
      this.mesh.setColorAt(index, this.color);
    }
    this.mesh.count = used;
    this.mesh.visible = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.userData.usedInstances = used;
  }

  clear(): void {
    for (let index = 0; index < this.capacity; index += 1) {
      this.matrix.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(index, this.matrix);
    }
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.userData.usedInstances = 0;
  }

  get activeCount(): number {
    return Number(this.mesh.userData.usedInstances ?? 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}

function quantize(value: number, step: number): number {
  return Math.round(value / step) * step;
}
