import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Material,
} from 'three';

import type { GrappleAnchorDefinition } from '../world/types.ts';
import { createUnitCuboidGeometry } from './cuboids.ts';
import { ARDENT_PALETTE } from './palette.ts';

export const GRAPPLE_ANCHOR_INSTANCE_CAPACITY = 16;

export const GRAPPLE_ANCHOR_PRESENTATION = Object.freeze({
  barThicknessScale: 1.5,
  prongHeightScale: 1.18,
  crossbarWidthScale: 1.28,
  instructionalSeparationMin: 0.035,
  instructionalSeparationRange: 0.025,
  selectedSeparationMin: 0.28,
  selectedSeparationRange: 0.08,
  selectedCoreScaleMin: 1.45,
  selectedCoreScaleRange: 0.12,
  pulseCyclesPerSecond: 2,
} as const);

export const GRAPPLE_LANDING_PUNCTUATION = Object.freeze({
  railLength: 0.82,
  railThickness: 0.14,
  railHeight: 0.14,
  sideOffset: 0.62,
  instructionalExpansionMin: 0.02,
  instructionalExpansionRange: 0.015,
  selectedExpansionMin: 0.06,
  selectedExpansionRange: 0.03,
  instructionalHeightScaleMin: 1.04,
  instructionalHeightScaleRange: 0.05,
  selectedHeightScaleMin: 1.25,
  selectedHeightScaleRange: 0.12,
} as const);

type LandingRailAxis = 'x' | 'z';

interface LandingRail {
  readonly axis: LandingRailAxis;
  readonly side: -1 | 1;
  readonly warm: boolean;
}

function directionSign(value: number): -1 | 1 {
  return value < 0 ? -1 : 1;
}

/**
 * Two warm rails face the socket and two pale rails close the far corner. The
 * result is a low, reciprocal landing frame whose direction comes only from
 * the stable socket/landing facts.
 */
function landingRails(anchor: GrappleAnchorDefinition): readonly LandingRail[] {
  const socketSideX = directionSign(anchor.socket.x - anchor.landing.x);
  const socketSideZ = directionSign(anchor.socket.z - anchor.landing.z);
  return [
    { axis: 'x', side: socketSideX, warm: true },
    { axis: 'z', side: socketSideZ, warm: true },
    { axis: 'x', side: -socketSideX as -1 | 1, warm: false },
    { axis: 'z', side: -socketSideZ as -1 | 1, warm: false },
  ];
}

export interface GrappleAnchorPresentationState {
  readonly anchors: readonly GrappleAnchorDefinition[];
  readonly selectedId: string | null;
  readonly selectedValid: boolean;
  /** One visible outbound fork may breathe before the player has aimed at it. */
  readonly instructionalId?: string | null;
  readonly elapsedSeconds: number;
}

export function resolveGrappleAnchorPulse(elapsedSeconds: number): number {
  return Math.sin(
    elapsedSeconds * Math.PI * 2 * GRAPPLE_ANCHOR_PRESENTATION.pulseCyclesPerSecond,
  ) * 0.5 + 0.5;
}

/**
 * Every resident socket bracket shares one cuboid geometry and one material.
 * Selection changes separation, scale, and value so validity never relies on
 * hue alone and no per-anchor Object3D enters the live scene.
 */
export class GrappleAnchorView {
  readonly mesh: InstancedMesh;
  readonly object: InstancedMesh;
  readonly capacity = GRAPPLE_ANCHOR_INSTANCE_CAPACITY;

  private readonly matrix = new Matrix4();
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private readonly color = new Color();
  private readonly instructionalColor = new Color(ARDENT_PALETTE.saltFoam);

  constructor(material: Material) {
    const geometry = createUnitCuboidGeometry(0xffffff);
    geometry.name = 'Ardent/GrappleAnchorVoxel';
    this.mesh = new InstancedMesh(geometry, material, this.capacity);
    this.mesh.name = 'Ardent/GrappleAnchorBatch';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = true;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData.strictVoxel = true;
    this.mesh.userData.pool = 'grapple-anchor-brackets';
    this.object = this.mesh;
    this.clear();
  }

  update(state: GrappleAnchorPresentationState): void {
    const ordered = [...state.anchors].sort((left, right) => left.id.localeCompare(right.id));
    let used = 0;
    for (const anchor of ordered) {
      const selected = anchor.id === state.selectedId && state.selectedValid;
      const instructional = !selected && anchor.id === state.instructionalId;
      const pulse = selected || instructional
        ? resolveGrappleAnchorPulse(state.elapsedSeconds)
        : 0;
      for (const cuboid of anchor.bracketCuboids) {
        if (used >= this.capacity) break;
        const pale = cuboid.material === 'pale-stone';
        const prong = pale && Math.abs(cuboid.centerOffset.x) > 0.1;
        const separationAmount = selected
          ? GRAPPLE_ANCHOR_PRESENTATION.selectedSeparationMin
            + pulse * GRAPPLE_ANCHOR_PRESENTATION.selectedSeparationRange
          : instructional
            ? GRAPPLE_ANCHOR_PRESENTATION.instructionalSeparationMin
              + pulse * GRAPPLE_ANCHOR_PRESENTATION.instructionalSeparationRange
            : 0;
        const separation = prong
          ? Math.sign(cuboid.centerOffset.x) * separationAmount
          : 0;
        this.position.set(
          anchor.socket.x + cuboid.centerOffset.x + separation,
          anchor.socket.y + cuboid.centerOffset.y,
          anchor.socket.z + cuboid.centerOffset.z,
        );
        if (pale) {
          this.scale.set(
            cuboid.size.x * (prong
              ? GRAPPLE_ANCHOR_PRESENTATION.barThicknessScale
              : GRAPPLE_ANCHOR_PRESENTATION.crossbarWidthScale),
            cuboid.size.y * (prong
              ? GRAPPLE_ANCHOR_PRESENTATION.prongHeightScale
              : GRAPPLE_ANCHOR_PRESENTATION.barThicknessScale),
            cuboid.size.z * GRAPPLE_ANCHOR_PRESENTATION.barThicknessScale,
          );
        } else {
          const coreScale = selected
            ? GRAPPLE_ANCHOR_PRESENTATION.selectedCoreScaleMin
              + pulse * GRAPPLE_ANCHOR_PRESENTATION.selectedCoreScaleRange
            : instructional
              ? 1.03 + pulse * 0.06
              : 1;
          this.scale.set(
            cuboid.size.x * coreScale,
            cuboid.size.y * coreScale,
            cuboid.size.z * coreScale,
          );
        }
        this.matrix.makeScale(this.scale.x, this.scale.y, this.scale.z);
        this.matrix.setPosition(this.position);
        this.mesh.setMatrixAt(used, this.matrix);
        if (pale) {
          this.color.set(selected ? ARDENT_PALETTE.saltFoam : ARDENT_PALETTE.quartz);
          if (instructional) {
            this.color.lerp(
              this.instructionalColor,
              0.08 + pulse * 0.1,
            );
          }
        } else {
          this.color.set(selected ? ARDENT_PALETTE.beacon : ARDENT_PALETTE.ember);
        }
        this.mesh.setColorAt(used, this.color);
        used += 1;
      }
      for (const rail of landingRails(anchor)) {
        if (used >= this.capacity) break;
        const expansion = selected
          ? GRAPPLE_LANDING_PUNCTUATION.selectedExpansionMin
            + pulse * GRAPPLE_LANDING_PUNCTUATION.selectedExpansionRange
          : instructional
            ? GRAPPLE_LANDING_PUNCTUATION.instructionalExpansionMin
              + pulse * GRAPPLE_LANDING_PUNCTUATION.instructionalExpansionRange
            : 0;
        const sideOffset = GRAPPLE_LANDING_PUNCTUATION.sideOffset + expansion;
        const heightScale = selected
          ? GRAPPLE_LANDING_PUNCTUATION.selectedHeightScaleMin
            + pulse * GRAPPLE_LANDING_PUNCTUATION.selectedHeightScaleRange
          : instructional
            ? GRAPPLE_LANDING_PUNCTUATION.instructionalHeightScaleMin
              + pulse * GRAPPLE_LANDING_PUNCTUATION.instructionalHeightScaleRange
            : 1;
        this.position.set(
          anchor.landing.x + (rail.axis === 'x' ? rail.side * sideOffset : 0),
          anchor.landing.y + GRAPPLE_LANDING_PUNCTUATION.railHeight * heightScale * 0.5,
          anchor.landing.z + (rail.axis === 'z' ? rail.side * sideOffset : 0),
        );
        this.scale.set(
          rail.axis === 'x'
            ? GRAPPLE_LANDING_PUNCTUATION.railThickness
            : GRAPPLE_LANDING_PUNCTUATION.railLength,
          GRAPPLE_LANDING_PUNCTUATION.railHeight * heightScale,
          rail.axis === 'z'
            ? GRAPPLE_LANDING_PUNCTUATION.railThickness
            : GRAPPLE_LANDING_PUNCTUATION.railLength,
        );
        this.matrix.makeScale(this.scale.x, this.scale.y, this.scale.z);
        this.matrix.setPosition(this.position);
        this.mesh.setMatrixAt(used, this.matrix);
        if (rail.warm) {
          this.color.set(selected ? ARDENT_PALETTE.beacon : ARDENT_PALETTE.ember);
        } else {
          this.color.set(selected ? ARDENT_PALETTE.saltFoam : ARDENT_PALETTE.quartz);
          if (instructional) {
            this.color.lerp(this.instructionalColor, 0.08 + pulse * 0.1);
          }
        }
        this.mesh.setColorAt(used, this.color);
        used += 1;
      }
    }

    this.mesh.count = used;
    this.mesh.visible = used > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (used > 0) this.mesh.computeBoundingSphere();
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.userData.usedInstances = used;
    this.mesh.userData.anchorIds = ordered.map((anchor) => anchor.id);
  }

  clear(): void {
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.userData.usedInstances = 0;
    this.mesh.userData.anchorIds = [];
  }

  get activeCount(): number {
    return Number(this.mesh.userData.usedInstances ?? 0);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
