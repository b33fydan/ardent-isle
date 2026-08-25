import {
  Group,
  InstancedMesh,
  Matrix4,
  MathUtils,
  Mesh,
  type MeshBasicMaterial,
  type Material,
} from 'three';

import {
  ARDENT_PALETTE,
  CuboidGeometryCache,
  createCuboidMesh,
  type PaletteRole,
} from '../style/index.ts';

export const WAYFARER_PRESENTATION_SCALE = 1.3;

export interface PlayerViewOptions {
  readonly material: Material;
  readonly occlusionMaterial?: MeshBasicMaterial;
  readonly geometryCache?: CuboidGeometryCache;
}

export interface PlayerLocomotionPose {
  /** Horizontal world speed in world units per second. */
  readonly moveSpeed: number;
  /** Absolute world-space heading around +Y. The figure's forward is -Z. */
  readonly facingRadians: number;
  readonly grounded?: boolean;
  readonly actionState?: PlayerActionPoseState;
  readonly actionProgress?: number;
  /** One-based primary-chain step. Presentation only; omitted means step one. */
  readonly attackStep?: 1 | 2;
  /** Current fixed player health. Zero distinguishes court retry recovery. */
  readonly playerHealth?: number;
  /** Presentation-only value split for the existing GreaterDepth cue. */
  readonly combatActive?: boolean;
}

/** Lowercase mirror of PlayerActionState, kept dependency-free for the view. */
export type PlayerActionPoseState =
  | 'grounded'
  | 'seeking'
  | 'firing'
  | 'pulling'
  | 'landing'
  | 'falling'
  | 'recovering'
  | 'attackwindup'
  | 'attackactive'
  | 'attackrecovery'
  | 'dodging'
  | 'hitstun';

interface LimbPair {
  readonly left: Group;
  readonly right: Group;
}

function damp(current: number, target: number, smoothing: number, dt: number): number {
  return MathUtils.lerp(current, target, 1 - Math.exp(-smoothing * dt));
}

/**
 * Original cuboid-only Wayfarer silhouette for the world-scale proof.
 * Every visible part is a strict box; articulation happens at parent pivots.
 */
export class PlayerView extends Group {
  readonly #cache: CuboidGeometryCache;
  readonly #ownsCache: boolean;
  readonly #occlusionMaterial: MeshBasicMaterial | null;
  readonly #motionRoot = new Group();
  readonly #arms: LimbPair;
  readonly #legs: LimbPair;
  readonly #capeTails: LimbPair;
  #time = 0;
  #gaitPhase = 0;
  #gaitWeight = 0;

  constructor(options: PlayerViewOptions) {
    super();
    this.name = 'Ardent/Wayfarer';
    this.userData.strictVoxel = true;
    this.#cache = options.geometryCache ?? new CuboidGeometryCache();
    this.#ownsCache = options.geometryCache === undefined;
    this.#occlusionMaterial = options.occlusionMaterial ?? null;
    this.#motionRoot.name = 'Ardent/WayfarerMotion';
    this.add(this.#motionRoot);

    const torso = this.#part(options.material, 'ember', [0.68, 0.74, 0.44], 'Torso');
    torso.position.y = 1.13;
    this.#motionRoot.add(torso);
    this.#addOcclusionCue(torso, options.occlusionMaterial);

    const mantle = this.#part(options.material, 'ochre', [0.78, 0.18, 0.52], 'Mantle');
    mantle.position.set(0, 1.43, 0.015);
    this.#motionRoot.add(mantle);

    const head = this.#part(options.material, 'saltFoam', [0.49, 0.48, 0.46], 'Mask');
    head.position.y = 1.79;
    this.#motionRoot.add(head);
    this.#addOcclusionCue(head, options.occlusionMaterial);

    const brow = this.#part(options.material, 'wetSlate', [0.4, 0.1, 0.07], 'MaskBrow', false);
    brow.position.set(0, 1.82, -0.25);
    this.#motionRoot.add(brow);

    const beacon = this.#part(options.material, 'beacon', [0.1, 0.08, 0.045], 'MaskSignal', false);
    beacon.position.set(0.115, 1.815, -0.295);
    this.#motionRoot.add(beacon);

    const pack = this.#part(options.material, 'stormSlate', [0.45, 0.52, 0.2], 'TidePack');
    pack.position.set(0, 1.14, 0.3);
    this.#motionRoot.add(pack);

    this.#arms = {
      left: this.#limb(options.material, 'weatheredLeather', -0.45, 1.43, 0.22, 0.58, 'LeftArm'),
      right: this.#limb(options.material, 'weatheredLeather', 0.45, 1.43, 0.22, 0.58, 'RightArm'),
    };
    this.#motionRoot.add(this.#arms.left, this.#arms.right);

    this.#legs = {
      left: this.#limb(options.material, 'wetSlate', -0.2, 0.83, 0.26, 0.68, 'LeftLeg'),
      right: this.#limb(options.material, 'wetSlate', 0.2, 0.83, 0.26, 0.68, 'RightLeg'),
    };
    this.#motionRoot.add(this.#legs.left, this.#legs.right);

    this.#capeTails = {
      left: this.#limb(options.material, 'ember', -0.2, 1.2, 0.24, 0.58, 'LeftCapeTail', false),
      right: this.#limb(options.material, 'ochre', 0.2, 1.2, 0.24, 0.52, 'RightCapeTail', false),
    };
    this.#capeTails.left.position.z = 0.24;
    this.#capeTails.right.position.z = 0.24;
    this.#motionRoot.add(this.#capeTails.left, this.#capeTails.right);

    const boots = new InstancedMesh(
      this.#cache.get('basalt', { lowerContact: true }),
      options.material,
      2,
    );
    boots.name = 'Ardent/Wayfarer/Boots';
    boots.castShadow = true;
    boots.receiveShadow = false;
    boots.userData.paletteRole = 'basalt';
    boots.userData.strictVoxel = true;
    boots.userData.batchedPartCount = 2;
    const bootMatrix = new Matrix4().makeScale(0.3, 0.18, 0.4);
    bootMatrix.setPosition(-0.2, 0.12, -0.04);
    boots.setMatrixAt(0, bootMatrix);
    bootMatrix.setPosition(0.2, 0.12, -0.04);
    boots.setMatrixAt(1, bootMatrix);
    boots.instanceMatrix.needsUpdate = true;
    boots.computeBoundingSphere();
    this.#motionRoot.add(boots);

    if (options.occlusionMaterial !== undefined) {
      const bootCues = new InstancedMesh(boots.geometry, options.occlusionMaterial, 2);
      bootCues.name = `${boots.name}/OcclusionCue`;
      boots.getMatrixAt(0, bootMatrix);
      bootCues.setMatrixAt(0, bootMatrix);
      boots.getMatrixAt(1, bootMatrix);
      bootCues.setMatrixAt(1, bootMatrix);
      bootCues.instanceMatrix.needsUpdate = true;
      bootCues.computeBoundingSphere();
      bootCues.castShadow = false;
      bootCues.receiveShadow = false;
      bootCues.renderOrder = 1_000;
      bootCues.userData.strictVoxel = true;
      bootCues.userData.occlusionCue = 'greater-depth-only';
      bootCues.userData.batchedPartCount = 2;
      this.#motionRoot.add(bootCues);
    }
  }

  update(deltaSeconds: number, pose: PlayerLocomotionPose): void {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
    const actionState = pose.actionState ?? (pose.grounded === false ? 'falling' : 'grounded');
    const grounded = pose.grounded
      ?? (actionState !== 'pulling' && actionState !== 'falling' && actionState !== 'recovering');
    const actionProgress = MathUtils.clamp(pose.actionProgress ?? 0, 0, 1);
    const attackStep = pose.attackStep ?? 1;
    const targetGait = grounded ? MathUtils.clamp(pose.moveSpeed / 4.2, 0, 1) : 0;
    this.#gaitWeight = damp(this.#gaitWeight, targetGait, targetGait > this.#gaitWeight ? 13 : 9, dt);
    this.#time += dt;
    this.#gaitPhase += dt * MathUtils.lerp(5.5, 9.4, this.#gaitWeight);
    this.rotation.y = pose.facingRadians;
    if (this.#occlusionMaterial !== null) {
      this.#occlusionMaterial.color.set(
        pose.combatActive === true ? ARDENT_PALETTE.ember : ARDENT_PALETTE.beacon,
      );
    }

    const stride = Math.sin(this.#gaitPhase) * 0.66 * this.#gaitWeight;
    const bob = Math.abs(Math.sin(this.#gaitPhase)) * 0.075 * this.#gaitWeight;
    const idle = Math.sin(this.#time * 1.7) * 0.012 * (1 - this.#gaitWeight);
    this.#motionRoot.position.y = bob + idle + (grounded ? 0 : 0.08);
    this.#motionRoot.rotation.z = Math.sin(this.#gaitPhase * 0.5) * 0.018 * this.#gaitWeight;

    this.#arms.left.rotation.x = stride;
    this.#arms.right.rotation.x = -stride;
    this.#legs.left.rotation.x = -stride;
    this.#legs.right.rotation.x = stride;
    this.#arms.left.rotation.z = damp(this.#arms.left.rotation.z, 0, 18, dt);
    this.#arms.right.rotation.z = damp(this.#arms.right.rotation.z, 0, 18, dt);
    this.#legs.left.rotation.z = damp(this.#legs.left.rotation.z, 0, 18, dt);
    this.#legs.right.rotation.z = damp(this.#legs.right.rotation.z, 0, 18, dt);
    this.#arms.left.scale.set(1, 1, 1);
    this.#arms.right.scale.set(1, 1, 1);
    this.#legs.left.scale.set(1, 1, 1);
    this.#legs.right.scale.set(1, 1, 1);
    this.#motionRoot.scale.set(1, 1, 1);
    this.#motionRoot.position.z = damp(this.#motionRoot.position.z, 0, 18, dt);
    const capeDrag = 0.08 + this.#gaitWeight * 0.2;
    this.#capeTails.left.rotation.x = capeDrag + Math.sin(this.#gaitPhase - 0.5) * 0.08 * this.#gaitWeight;
    this.#capeTails.right.rotation.x = capeDrag + Math.sin(this.#gaitPhase + 0.35) * 0.07 * this.#gaitWeight;

    if (actionState === 'attackwindup') {
      const side = attackStep === 2 ? -1 : 1;
      const strikeArm = attackStep === 2 ? this.#arms.left : this.#arms.right;
      strikeArm.scale.y = 1.28;
      this.#arms.left.rotation.x = attackStep === 2 ? -0.92 : 0.18;
      this.#arms.right.rotation.x = attackStep === 2 ? 0.18 : -0.92;
      this.#arms.left.rotation.z = -0.18 * side;
      this.#arms.right.rotation.z = -0.24 * side;
      this.#legs.left.rotation.x = -0.18;
      this.#legs.right.rotation.x = 0.24;
      this.#motionRoot.rotation.x = 0.12;
      this.#motionRoot.rotation.z = 0.11 * side;
      this.#motionRoot.position.y -= 0.035;
    } else if (actionState === 'attackactive') {
      const side = attackStep === 2 ? -1 : 1;
      const strikeArm = attackStep === 2 ? this.#arms.left : this.#arms.right;
      strikeArm.scale.y = 1.52;
      this.#arms.left.rotation.x = attackStep === 2 ? -1.48 : 0.42;
      this.#arms.right.rotation.x = attackStep === 2 ? 0.42 : -1.48;
      this.#arms.left.rotation.z = -0.28 * side;
      this.#arms.right.rotation.z = -0.36 * side;
      this.#legs.left.rotation.x = 0.28 * side;
      this.#legs.right.rotation.x = -0.28 * side;
      this.#motionRoot.rotation.x = -0.17;
      this.#motionRoot.rotation.z = -0.13 * side;
      this.#motionRoot.position.z = -0.08;
    } else if (actionState === 'attackrecovery') {
      const side = attackStep === 2 ? -1 : 1;
      const strikeArm = attackStep === 2 ? this.#arms.left : this.#arms.right;
      strikeArm.scale.y = 1.18;
      this.#arms.left.rotation.x = attackStep === 2 ? -0.34 : 0.62;
      this.#arms.right.rotation.x = attackStep === 2 ? 0.62 : -0.34;
      this.#legs.left.rotation.x = -0.12 * side;
      this.#legs.right.rotation.x = 0.12 * side;
      this.#motionRoot.rotation.x = 0.08;
      this.#motionRoot.rotation.z = -0.06 * side;
    } else if (actionState === 'dodging') {
      const dodgeArc = Math.sin(Math.PI * actionProgress);
      this.#arms.left.rotation.x = 0.62;
      this.#arms.right.rotation.x = 0.62;
      this.#legs.left.rotation.x = -0.42;
      this.#legs.right.rotation.x = -0.28;
      this.#capeTails.left.rotation.x = 0.82;
      this.#capeTails.right.rotation.x = 0.78;
      this.#motionRoot.rotation.x = 0.22;
      this.#motionRoot.position.y -= 0.10 - dodgeArc * 0.035;
      this.#motionRoot.position.z = 0.06;
    } else if (actionState === 'hitstun') {
      this.#arms.left.rotation.x = -0.15;
      this.#arms.right.rotation.x = -0.15;
      this.#arms.left.rotation.z = -0.48;
      this.#arms.right.rotation.z = 0.48;
      this.#legs.left.rotation.x = -0.18;
      this.#legs.right.rotation.x = -0.18;
      this.#motionRoot.scale.set(1.18, 0.80, 1.10);
      this.#motionRoot.rotation.x = 0.28;
      this.#motionRoot.rotation.z = Math.sin(Math.PI * actionProgress) * 0.26;
      this.#motionRoot.position.y -= 0.12;
      this.#motionRoot.position.z = 0.18;
    } else if (actionState === 'recovering' && pose.playerHealth === 0) {
      this.#arms.left.rotation.x = -0.48;
      this.#arms.right.rotation.x = 0.58;
      this.#arms.left.rotation.z = -0.24;
      this.#arms.right.rotation.z = 0.31;
      this.#legs.left.rotation.x = 0.42;
      this.#legs.right.rotation.x = -0.22;
      this.#motionRoot.scale.set(1.16, 0.68, 1.08);
      this.#motionRoot.position.y -= 0.42;
      this.#motionRoot.position.z = 0.13;
      this.#motionRoot.rotation.x = 0.34;
      this.#motionRoot.rotation.z = 0.50;
    } else if (actionState === 'seeking') {
      this.#arms.left.rotation.x = damp(this.#arms.left.rotation.x, -0.68, 18, dt);
      this.#arms.right.rotation.x = damp(this.#arms.right.rotation.x, -0.18, 18, dt);
      this.#motionRoot.rotation.x = damp(this.#motionRoot.rotation.x, -0.08, 16, dt);
    } else if (actionState === 'firing') {
      this.#arms.left.rotation.x = damp(this.#arms.left.rotation.x, -1.12, 24, dt);
      this.#arms.right.rotation.x = damp(this.#arms.right.rotation.x, -0.42, 24, dt);
      this.#motionRoot.rotation.x = damp(this.#motionRoot.rotation.x, -0.14, 20, dt);
    } else if (actionState === 'pulling') {
      this.#arms.left.rotation.x = -1.28;
      this.#arms.right.rotation.x = -1.05;
      this.#legs.left.rotation.x = -0.46;
      this.#legs.right.rotation.x = -0.38;
      this.#capeTails.left.rotation.x = 0.62;
      this.#capeTails.right.rotation.x = 0.55;
      this.#motionRoot.rotation.x = -0.18;
      this.#motionRoot.position.y += Math.sin(Math.PI * actionProgress) * 0.05;
    } else if (actionState === 'landing') {
      this.#arms.left.rotation.x = -0.32;
      this.#arms.right.rotation.x = -0.28;
      this.#legs.left.rotation.x = 0.52;
      this.#legs.right.rotation.x = 0.52;
      this.#motionRoot.position.y -= 0.13;
      this.#motionRoot.rotation.x = damp(this.#motionRoot.rotation.x, 0.12, 22, dt);
    } else if (!grounded) {
      this.#arms.left.rotation.z = -0.22;
      this.#arms.right.rotation.z = 0.22;
      this.#legs.left.rotation.x = -0.25;
      this.#legs.right.rotation.x = -0.25;
      this.#motionRoot.rotation.x = damp(this.#motionRoot.rotation.x, actionState === 'recovering' ? 0 : 0.18, 12, dt);
    } else {
      this.#motionRoot.rotation.x = damp(this.#motionRoot.rotation.x, 0, 14, dt);
    }
  }

  dispose(): void {
    if (this.#ownsCache) this.#cache.dispose();
  }

  #part(
    material: Material,
    role: PaletteRole,
    size: readonly [number, number, number],
    name: string,
    lowerContact = true,
  ): Mesh {
    return createCuboidMesh(this.#cache, material, {
      role,
      size,
      name: `Ardent/Wayfarer/${name}`,
      lowerContact,
      castShadow: true,
      receiveShadow: false,
    });
  }

  #limb(
    material: Material,
    role: PaletteRole,
    x: number,
    y: number,
    width: number,
    length: number,
    name: string,
    lowerContact = true,
  ): Group {
    const pivot = new Group();
    pivot.name = `Ardent/Wayfarer/${name}Pivot`;
    pivot.position.set(x, y, 0);
    const mesh = this.#part(material, role, [width, length, width], name, lowerContact);
    mesh.position.y = -length * 0.5;
    pivot.add(mesh);
    return pivot;
  }

  /**
   * Clone only the geometry/transform needed for the occluded readability cue.
   * The GreaterDepth material supplied by the style kernel makes these meshes
   * fail wherever their normal counterpart is already visible, so this is not
   * an always-on glow or a second visible character.
   */
  #addOcclusionCue(source: Mesh, material: MeshBasicMaterial | undefined): void {
    if (material === undefined) return;
    const cue = new Mesh(source.geometry, material);
    cue.name = `${source.name}/OcclusionCue`;
    cue.position.copy(source.position);
    cue.quaternion.copy(source.quaternion);
    cue.scale.copy(source.scale);
    cue.castShadow = false;
    cue.receiveShadow = false;
    cue.renderOrder = 1_000;
    cue.userData.strictVoxel = true;
    cue.userData.occlusionCue = 'greater-depth-only';
    this.#motionRoot.add(cue);
  }
}
