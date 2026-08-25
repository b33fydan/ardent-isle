import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Material,
} from 'three';

import type {
  CombatSocketDefinition,
  EnemyPhase,
  EnemyRuntimeSnapshot,
  GroundedEncounterSnapshot,
} from '../combat/types.ts';
import { createUnitCuboidGeometry } from './cuboids.ts';
import {
  ARDENT_PALETTE,
  type PaletteRole,
} from './palette.ts';

export const GROUNDED_ENEMY_INSTANCE_CAPACITY = 20;
export type GroundedEnemyProfile = 'watcher' | 'ash-prowler';

export const GROUNDED_ENEMY_PART_INDEX = Object.freeze({
  leftFoot: 0,
  rightFoot: 1,
  leftShin: 2,
  rightShin: 3,
  pelvis: 4,
  abdomen: 5,
  torso: 6,
  chestSeam: 7,
  head: 8,
  eye: 9,
  offShoulder: 10,
  weaponShoulder: 11,
  offArm: 12,
  strikerForearm: 13,
  strikerHaft: 14,
  strikerHead: 15,
  backCounterweight: 16,
  wardStem: 17,
  wardCrossbar: 18,
  wardSocket: 19,
} as const);

export const GROUNDED_ENEMY_PALETTE_ROLES = Object.freeze([
  'basalt',
  'basalt',
  'stormSlate',
  'stormSlate',
  'stormSlate',
  'stormSlate',
  'cinderStone',
  'ochre',
  'cinderStone',
  'ember',
  'granite',
  'granite',
  'stormSlate',
  'weatheredLeather',
  'ochre',
  'ember',
  'basalt',
  'quartz',
  'saltFoam',
  'beacon',
] as const satisfies readonly PaletteRole[]);

export const GROUNDED_ENEMY_PRESENTATION = Object.freeze({
  bodyPartCount: 17,
  wardFirstPart: GROUNDED_ENEMY_PART_INDEX.wardStem,
  wardPartCount: 3,
  approachGaitUpdatesPerSide: 4,
  wardRiseUpdates: 5,
  dormantValue: 0.52,
  recoveryValue: 0.84,
  defeatedValue: 0.58,
  hitstopFlashMix: 0.42,
  damageFlashUpdates: 8,
  damageFlashStrongMinimum: 5,
  damageFlashStrongMix: 0.75,
  damageFlashTailMix: 0.40,
} as const);

const POSE_COMPONENTS = 6;
const POSITION_X = 0;
const POSITION_Y = 1;
const POSITION_Z = 2;
const SCALE_X = 3;
const SCALE_Y = 4;
const SCALE_Z = 5;

/**
 * Local +Z is forward and local +X is the weapon side. Instances are never
 * rotated: the local basis moves their centers while dimensions swap at the
 * dominant facing axis, preserving world-axis-aligned strict cuboids.
 */
const UPRIGHT_POSE = new Float32Array([
  // x, y, z, width, height, depth
  -0.30, 0.12, 0.02, 0.42, 0.24, 0.58, // left foot
   0.30, 0.12, 0.02, 0.42, 0.24, 0.58, // right foot
  -0.28, 0.52, 0.00, 0.32, 0.66, 0.34, // left shin
   0.28, 0.52, 0.00, 0.32, 0.66, 0.34, // right shin
   0.00, 0.91, 0.00, 0.84, 0.34, 0.56, // pelvis
   0.00, 1.18, 0.01, 0.62, 0.34, 0.46, // abdomen
   0.00, 1.53, 0.02, 1.00, 0.62, 0.64, // torso
   0.00, 1.57, 0.36, 0.58, 0.14, 0.10, // chest seam
   0.00, 2.04, 0.01, 0.68, 0.56, 0.62, // head
   0.00, 2.09, 0.35, 0.28, 0.12, 0.08, // ember eye
  -0.66, 1.65, 0.02, 0.36, 0.38, 0.42, // off shoulder
   0.66, 1.65, 0.02, 0.40, 0.42, 0.44, // weapon shoulder
  -0.69, 1.30, 0.04, 0.32, 0.58, 0.34, // off arm
   0.70, 1.29, 0.12, 0.34, 0.62, 0.36, // striker forearm
   0.70, 1.13, 0.55, 0.18, 0.18, 0.82, // striker haft
   0.70, 1.13, 1.00, 0.82, 0.36, 0.46, // striker head
   0.00, 1.44, -0.40, 0.54, 0.38, 0.24, // back counterweight
   0.00, 0.00, 0.00, 0.00, 0.00, 0.00, // ward stem (snapshot placed)
   0.00, 0.00, 0.00, 0.00, 0.00, 0.00, // ward crossbar (snapshot placed)
   0.00, 0.00, 0.00, 0.00, 0.00, 0.00, // ward socket (snapshot placed)
]);

const DEFEATED_POSE = new Float32Array([
  -0.72, 0.10, 0.20, 0.62, 0.20, 0.42,
  -0.28, 0.10, 0.10, 0.46, 0.20, 0.56,
   0.10, 0.12, 0.32, 0.58, 0.24, 0.34,
   0.48, 0.12, 0.18, 0.52, 0.24, 0.34,
   0.00, 0.16, 0.00, 0.86, 0.28, 0.60,
   0.28, 0.24, -0.05, 0.55, 0.28, 0.44,
  -0.12, 0.27, -0.15, 1.05, 0.34, 0.68,
  -0.10, 0.34, 0.22, 0.55, 0.10, 0.12,
   0.65, 0.25, -0.18, 0.68, 0.46, 0.62,
   0.65, 0.25, 0.16, 0.24, 0.10, 0.08,
  -0.68, 0.15, -0.05, 0.40, 0.25, 0.40,
   0.55, 0.14, 0.18, 0.40, 0.24, 0.38,
  -0.95, 0.13, 0.15, 0.58, 0.22, 0.30,
   0.90, 0.12, 0.35, 0.62, 0.22, 0.30,
   1.15, 0.10, 0.15, 0.18, 0.18, 0.90,
   1.15, 0.12, 0.70, 0.72, 0.26, 0.40,
  -0.30, 0.11, -0.58, 0.60, 0.22, 0.32,
   0.00, 0.00, 0.00, 0.00, 0.00, 0.00,
   0.00, 0.00, 0.00, 0.00, 0.00, 0.00,
   0.00, 0.00, 0.00, 0.00, 0.00, 0.00,
]);

/** Low, broad First Night silhouette; still the same 17 body-part batch. */
const ASH_PROWLER_POSE = new Float32Array([
  -0.48, 0.10,  0.18, 0.52, 0.20, 0.64,
   0.48, 0.10,  0.18, 0.52, 0.20, 0.64,
  -0.44, 0.32,  0.06, 0.38, 0.34, 0.42,
   0.44, 0.32,  0.06, 0.38, 0.34, 0.42,
   0.00, 0.48, -0.04, 1.20, 0.34, 0.82,
   0.00, 0.66,  0.04, 1.02, 0.30, 0.72,
   0.00, 0.86,  0.10, 1.48, 0.48, 0.94,
   0.00, 0.88,  0.60, 0.82, 0.12, 0.10,
   0.00, 1.18,  0.40, 0.90, 0.44, 0.76,
   0.00, 1.21,  0.82, 0.38, 0.12, 0.10,
  -0.80, 0.84,  0.10, 0.40, 0.38, 0.58,
   0.80, 0.84,  0.10, 0.40, 0.38, 0.58,
  -0.88, 0.57,  0.34, 0.36, 0.50, 0.40,
   0.88, 0.57,  0.34, 0.36, 0.50, 0.40,
   0.88, 0.40,  0.64, 0.22, 0.20, 0.66,
   0.88, 0.35,  1.02, 0.58, 0.24, 0.48,
   0.00, 0.72, -0.62, 0.68, 0.32, 0.58,
   0.00, 0.00,  0.00, 0.00, 0.00, 0.00,
   0.00, 0.00,  0.00, 0.00, 0.00, 0.00,
   0.00, 0.00,  0.00, 0.00, 0.00, 0.00,
]);

const ASH_PROWLER_DEFEATED_POSE = new Float32Array([
  -0.80, 0.08,  0.18, 0.62, 0.16, 0.52,
   0.64, 0.08,  0.20, 0.58, 0.16, 0.54,
  -0.50, 0.14,  0.06, 0.48, 0.20, 0.38,
   0.40, 0.14,  0.10, 0.44, 0.20, 0.40,
   0.00, 0.18, -0.06, 1.34, 0.24, 0.82,
   0.12, 0.25,  0.06, 1.10, 0.22, 0.70,
   0.04, 0.30,  0.16, 1.58, 0.28, 0.92,
   0.02, 0.36,  0.58, 0.76, 0.08, 0.10,
   0.64, 0.25,  0.34, 0.92, 0.32, 0.72,
   0.70, 0.27,  0.72, 0.34, 0.08, 0.08,
  -0.90, 0.16,  0.08, 0.46, 0.22, 0.52,
   0.84, 0.16,  0.10, 0.46, 0.22, 0.52,
  -1.12, 0.10,  0.34, 0.48, 0.18, 0.38,
   1.08, 0.10,  0.36, 0.48, 0.18, 0.38,
   1.20, 0.08,  0.72, 0.22, 0.16, 0.58,
   1.28, 0.08,  1.02, 0.54, 0.18, 0.42,
  -0.20, 0.16, -0.74, 0.74, 0.24, 0.52,
   0.00, 0.00,  0.00, 0.00, 0.00, 0.00,
   0.00, 0.00,  0.00, 0.00, 0.00, 0.00,
   0.00, 0.00,  0.00, 0.00, 0.00, 0.00,
]);

const PART_TONES = new Uint32Array([
  ARDENT_PALETTE.basalt,
  ARDENT_PALETTE.basalt,
  ARDENT_PALETTE.stormSlate,
  ARDENT_PALETTE.stormSlate,
  ARDENT_PALETTE.stormSlate,
  ARDENT_PALETTE.stormSlate,
  ARDENT_PALETTE.cinderStone,
  ARDENT_PALETTE.ochre,
  ARDENT_PALETTE.cinderStone,
  ARDENT_PALETTE.ember,
  ARDENT_PALETTE.granite,
  ARDENT_PALETTE.granite,
  ARDENT_PALETTE.stormSlate,
  ARDENT_PALETTE.weatheredLeather,
  ARDENT_PALETTE.ochre,
  ARDENT_PALETTE.ember,
  ARDENT_PALETTE.basalt,
  ARDENT_PALETTE.quartz,
  ARDENT_PALETTE.saltFoam,
  ARDENT_PALETTE.beacon,
]);

const ASH_PROWLER_PART_TONES = new Uint32Array([
  ARDENT_PALETTE.basalt,
  ARDENT_PALETTE.basalt,
  ARDENT_PALETTE.wetSlate,
  ARDENT_PALETTE.wetSlate,
  ARDENT_PALETTE.cinderStone,
  ARDENT_PALETTE.granite,
  ARDENT_PALETTE.seaGlass,
  ARDENT_PALETTE.quartz,
  ARDENT_PALETTE.cinderStone,
  ARDENT_PALETTE.ember,
  ARDENT_PALETTE.cinderStone,
  ARDENT_PALETTE.cinderStone,
  ARDENT_PALETTE.wetSlate,
  ARDENT_PALETTE.granite,
  ARDENT_PALETTE.ochre,
  ARDENT_PALETTE.ember,
  ARDENT_PALETTE.basalt,
  ARDENT_PALETTE.quartz,
  ARDENT_PALETTE.saltFoam,
  ARDENT_PALETTE.beacon,
]);

/**
 * A single-batch, original strict-voxel Cinder Court watcher.
 *
 * Gameplay state remains wholly external. update() consumes immutable
 * encounter/presentation facts, writes only presentation buffers, and reuses
 * every matrix, vector, color, and pose buffer allocated by the constructor.
 */
export class GroundedEnemyView {
  readonly mesh: InstancedMesh;
  readonly object: InstancedMesh;
  readonly capacity = GROUNDED_ENEMY_INSTANCE_CAPACITY;

  readonly #pose = new Float32Array(
    GROUNDED_ENEMY_INSTANCE_CAPACITY * POSE_COMPONENTS,
  );
  readonly #matrix = new Matrix4();
  readonly #position = new Vector3();
  readonly #color = new Color();
  readonly #flashColor = new Color(ARDENT_PALETTE.saltFoam);
  readonly #pulseColor = new Color(ARDENT_PALETTE.beacon);
  readonly #wardSocketPosition = new Vector3();

  #originX = 0;
  #originY = 0;
  #originZ = 0;
  #forwardX = 0;
  #forwardZ = 1;
  #rightX = 1;
  #rightZ = 0;
  #swapHorizontalAxes = false;
  #phase: EnemyPhase | null = null;
  #wardSocketVisible = false;
  #wardSocketId: string | null = null;
  #wardSocketDigest: string | null = null;
  #wardTelegraphUpdate = -1;
  #telegraphPulse = 0;
  #profile: GroundedEnemyProfile = 'watcher';

  constructor(material: Material) {
    const geometry = createUnitCuboidGeometry(0xffffff, { lowerContact: true });
    geometry.name = 'Ardent/GroundedEnemyVoxel';
    this.mesh = new InstancedMesh(
      geometry,
      material,
      GROUNDED_ENEMY_INSTANCE_CAPACITY,
    );
    this.mesh.name = 'Ardent/GroundedEnemyBatch';
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData.strictVoxel = true;
    this.mesh.userData.axisAlignedCuboids = true;
    this.mesh.userData.pool = 'grounded-enemy';
    this.mesh.userData.partCapacity = GROUNDED_ENEMY_INSTANCE_CAPACITY;
    this.mesh.userData.paletteRoles = GROUNDED_ENEMY_PALETTE_ROLES;
    this.mesh.userData.wardSocketPosition = this.#wardSocketPosition;
    this.object = this.mesh;

    // Allocate and fill the instance-color buffer before the first live update.
    for (let index = 0; index < GROUNDED_ENEMY_INSTANCE_CAPACITY; index += 1) {
      this.#color.set(PART_TONES[index] ?? ARDENT_PALETTE.basalt);
      this.mesh.setColorAt(index, this.#color);
    }
    if (this.mesh.instanceColor !== null) {
      this.mesh.instanceColor.setUsage(DynamicDrawUsage);
    }
    this.clear();
  }

  update(
    snapshot: Readonly<GroundedEncounterSnapshot>,
    combatSocket: CombatSocketDefinition | null = snapshot.combatSocket,
    enemy: EnemyRuntimeSnapshot = snapshot.enemy,
    damageFlashUpdates = 0,
    profile: GroundedEnemyProfile = 'watcher',
  ): void {
    this.#profile = profile;
    this.#originX = enemy.position.x;
    this.#originY = enemy.position.y;
    this.#originZ = enemy.position.z;
    const facingLength = Math.hypot(enemy.facing.x, enemy.facing.z);
    if (facingLength > 0.000001) {
      this.#forwardX = enemy.facing.x / facingLength;
      this.#forwardZ = enemy.facing.z / facingLength;
    } else {
      this.#forwardX = 0;
      this.#forwardZ = 1;
    }
    this.#rightX = this.#forwardZ;
    this.#rightZ = -this.#forwardX;
    this.#swapHorizontalAxes = Math.abs(this.#forwardX) > Math.abs(this.#forwardZ);
    this.#phase = enemy.phase;
    this.#telegraphPulse = this.#resolveTelegraphPulse(
      enemy.phase,
      enemy.phaseUpdate,
    );

    this.#pose.set(profile === 'ash-prowler'
      ? enemy.phase === 'Defeated' ? ASH_PROWLER_DEFEATED_POSE : ASH_PROWLER_POSE
      : enemy.phase === 'Defeated' ? DEFEATED_POSE : UPRIGHT_POSE);
    this.#applyPhasePose(enemy.phase, enemy.phaseUpdate);

    for (let index = 0; index < GROUNDED_ENEMY_PRESENTATION.bodyPartCount; index += 1) {
      this.#writeLocalPart(index);
      this.#writePartColor(
        index,
        enemy.phase,
        enemy.health,
        snapshot.hitstopRemainingUpdates,
        damageFlashUpdates,
      );
    }

    const socket = combatSocket;
    this.#wardSocketVisible = socket !== null;
    if (socket !== null) {
      this.#wardSocketPosition.set(socket.socket.x, socket.socket.y, socket.socket.z);
      this.#wardSocketId = socket.id;
      this.#wardSocketDigest = socket.digest;
      this.#wardTelegraphUpdate = socket.telegraphUpdate;
      this.#writeWard(socket.telegraphUpdate, socket.socket.x, socket.socket.y, socket.socket.z);
    } else {
      this.#wardSocketPosition.set(0, 0, 0);
      this.#wardSocketId = null;
      this.#wardSocketDigest = null;
      this.#wardTelegraphUpdate = -1;
      this.#hidePart(GROUNDED_ENEMY_PART_INDEX.wardStem);
      this.#hidePart(GROUNDED_ENEMY_PART_INDEX.wardCrossbar);
      this.#hidePart(GROUNDED_ENEMY_PART_INDEX.wardSocket);
    }

    for (
      let index = GROUNDED_ENEMY_PRESENTATION.wardFirstPart;
      index < GROUNDED_ENEMY_INSTANCE_CAPACITY;
      index += 1
    ) {
      this.#writePartColor(
        index,
        enemy.phase,
        enemy.health,
        snapshot.hitstopRemainingUpdates,
        damageFlashUpdates,
      );
    }

    const usedInstances = this.#wardSocketVisible
      ? GROUNDED_ENEMY_INSTANCE_CAPACITY
      : GROUNDED_ENEMY_PRESENTATION.bodyPartCount;
    this.mesh.count = usedInstances;
    this.mesh.visible = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor !== null) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.userData.usedInstances = usedInstances;
    this.mesh.userData.enemyId = enemy.id;
    this.mesh.userData.profile = profile;
    this.mesh.userData.phase = enemy.phase;
    this.mesh.userData.wardSocketVisible = this.#wardSocketVisible;
    this.mesh.userData.wardSocketId = this.#wardSocketId;
    this.mesh.userData.wardSocketDigest = this.#wardSocketDigest;
  }

  clear(): void {
    for (let index = 0; index < GROUNDED_ENEMY_INSTANCE_CAPACITY; index += 1) {
      this.#hidePart(index);
    }
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.userData.usedInstances = 0;
    this.mesh.userData.enemyId = null;
    this.mesh.userData.profile = null;
    this.mesh.userData.phase = null;
    this.mesh.userData.wardSocketVisible = false;
    this.mesh.userData.wardSocketId = null;
    this.mesh.userData.wardSocketDigest = null;
    this.#phase = null;
    this.#wardSocketVisible = false;
    this.#wardSocketId = null;
    this.#wardSocketDigest = null;
    this.#wardTelegraphUpdate = -1;
    this.#wardSocketPosition.set(0, 0, 0);
  }

  get activeCount(): number {
    return Number(this.mesh.userData.usedInstances ?? 0);
  }

  get phase(): EnemyPhase | null {
    return this.#phase;
  }

  get wardSocketVisible(): boolean {
    return this.#wardSocketVisible;
  }

  get wardSocketPosition(): Readonly<Vector3> | null {
    return this.#wardSocketVisible ? this.#wardSocketPosition : null;
  }

  get wardSocketId(): string | null {
    return this.#wardSocketId;
  }

  get wardSocketDigest(): string | null {
    return this.#wardSocketDigest;
  }

  get wardTelegraphUpdate(): number {
    return this.#wardTelegraphUpdate;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }

  #applyPhasePose(phase: EnemyPhase, phaseUpdate: number): void {
    switch (phase) {
      case 'Dormant':
        for (let part = 0; part < GROUNDED_ENEMY_PRESENTATION.bodyPartCount; part += 1) {
          const offset = part * POSE_COMPONENTS;
          this.#pose[offset + POSITION_Y] = (this.#pose[offset + POSITION_Y] ?? 0) * 0.79 + 0.01;
          this.#pose[offset + SCALE_Y] = (this.#pose[offset + SCALE_Y] ?? 0) * 0.79;
        }
        break;
      case 'Alert':
        this.#offset(GROUNDED_ENEMY_PART_INDEX.chestSeam, 0, 0.02, 0.02);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.head, 0, 0.02, 0);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.eye, 0, 0.02, 0.01);
        break;
      case 'Approach': {
        const gait = ((Math.max(0, phaseUpdate) >>> 2) & 1) === 0 ? -1 : 1;
        this.#offset(GROUNDED_ENEMY_PART_INDEX.leftFoot, 0, gait < 0 ? 0.035 : 0, gait * 0.12);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.rightFoot, 0, gait > 0 ? 0.035 : 0, -gait * 0.12);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.leftShin, 0, 0, gait * 0.055);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.rightShin, 0, 0, -gait * 0.055);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.offArm, 0, 0, -gait * 0.07);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerForearm, 0, 0, gait * 0.07);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.torso, 0, -0.025, 0.045);
        break;
      }
      case 'Telegraph':
        this.#offset(GROUNDED_ENEMY_PART_INDEX.torso, -0.06, -0.04, -0.04);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.head, -0.05, 0.03, -0.05);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.eye, -0.05, 0.03, -0.04);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.offShoulder, -0.10, -0.03, -0.08);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.offArm, -0.13, -0.04, -0.08);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.weaponShoulder, 0.18, 0.11, 0.10);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerForearm, 0.42, 0.17, 0.16);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHaft, 0.62, 0.46, 0.04);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHead, 0.86, 0.58, 0.03);
        break;
      case 'Active':
        this.#offset(GROUNDED_ENEMY_PART_INDEX.pelvis, 0, -0.04, 0.06);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.abdomen, 0, -0.07, 0.10);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.torso, 0.03, -0.09, 0.15);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.head, 0.03, -0.10, 0.13);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.eye, 0.03, -0.10, 0.14);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.weaponShoulder, 0.10, -0.10, 0.31);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerForearm, 0.10, -0.18, 0.69);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHaft, 0.10, -0.28, 1.05);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHead, 0.10, -0.30, 1.62);
        this.#resize(GROUNDED_ENEMY_PART_INDEX.strikerHaft, 1, 1.08, 1.34);
        this.#resize(GROUNDED_ENEMY_PART_INDEX.strikerHead, 1.18, 1.14, 1.16);
        break;
      case 'Recovery':
        this.#offset(GROUNDED_ENEMY_PART_INDEX.pelvis, 0, -0.10, 0.01);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.abdomen, 0, -0.13, 0.03);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.torso, 0, -0.17, -0.03);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.head, 0.04, -0.17, -0.08);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.eye, 0.04, -0.17, -0.07);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.weaponShoulder, 0.10, -0.30, 0.10);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerForearm, 0.17, -0.55, 0.26);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHaft, 0.18, -0.72, 0.34);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHead, 0.22, -0.76, 0.56);
        break;
      case 'Staggered':
        if (this.#profile === 'ash-prowler') {
          // The zero-damage Beacon result must remain attributable at the
          // player's feet: brace the Prowler broadside instead of collapsing
          // its already-low body into the Night ground.
          this.#offset(GROUNDED_ENEMY_PART_INDEX.pelvis, 0, -0.08, -0.10);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.abdomen, 0, -0.08, -0.14);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.torso, 0, -0.10, -0.24);
          this.#resize(GROUNDED_ENEMY_PART_INDEX.torso, 1.12, 0.82, 1);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.chestSeam, 0, -0.02, -0.18);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.head, -0.20, -0.16, -0.32);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.eye, -0.20, -0.16, -0.31);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.offShoulder, -0.24, -0.05, -0.06);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.weaponShoulder, 0.28, -0.06, -0.04);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.offArm, -0.34, -0.12, 0.08);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerForearm, 0.42, -0.14, 0.10);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHaft, 0.54, -0.32, 0.28);
          this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHead, 0.62, -0.36, 0.46);
          break;
        }
        this.#offset(GROUNDED_ENEMY_PART_INDEX.pelvis, 0, -0.18, -0.04);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.abdomen, 0, -0.27, -0.07);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.torso, 0, -0.38, -0.12);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.chestSeam, 0, -0.35, 0.05);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.head, -0.05, -0.50, -0.14);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.eye, -0.05, -0.50, -0.13);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.offShoulder, -0.22, -0.20, 0.03);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.weaponShoulder, 0.28, -0.23, 0.04);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.offArm, -0.36, -0.32, 0.12);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerForearm, 0.40, -0.35, 0.18);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHaft, 0.54, -0.75, 0.44);
        this.#offset(GROUNDED_ENEMY_PART_INDEX.strikerHead, 0.58, -0.79, 0.72);
        break;
      case 'Defeated':
        break;
    }
  }

  #offset(part: number, x: number, y: number, z: number): void {
    const offset = part * POSE_COMPONENTS;
    this.#pose[offset + POSITION_X] = (this.#pose[offset + POSITION_X] ?? 0) + x;
    this.#pose[offset + POSITION_Y] = (this.#pose[offset + POSITION_Y] ?? 0) + y;
    this.#pose[offset + POSITION_Z] = (this.#pose[offset + POSITION_Z] ?? 0) + z;
  }

  #resize(part: number, x: number, y: number, z: number): void {
    const offset = part * POSE_COMPONENTS;
    this.#pose[offset + SCALE_X] = (this.#pose[offset + SCALE_X] ?? 0) * x;
    this.#pose[offset + SCALE_Y] = (this.#pose[offset + SCALE_Y] ?? 0) * y;
    this.#pose[offset + SCALE_Z] = (this.#pose[offset + SCALE_Z] ?? 0) * z;
  }

  #writeLocalPart(part: number): void {
    const offset = part * POSE_COMPONENTS;
    const localX = this.#pose[offset + POSITION_X] ?? 0;
    const localY = this.#pose[offset + POSITION_Y] ?? 0;
    const localZ = this.#pose[offset + POSITION_Z] ?? 0;
    this.#writeWorldPart(
      part,
      this.#originX + this.#rightX * localX + this.#forwardX * localZ,
      this.#originY + localY,
      this.#originZ + this.#rightZ * localX + this.#forwardZ * localZ,
      this.#pose[offset + SCALE_X] ?? 0,
      this.#pose[offset + SCALE_Y] ?? 0,
      this.#pose[offset + SCALE_Z] ?? 0,
    );
  }

  #writeWard(telegraphUpdate: number, x: number, y: number, z: number): void {
    const windowAge = Math.max(0, telegraphUpdate - 6);
    const rise = Math.min(
      1,
      (windowAge + 1) / GROUNDED_ENEMY_PRESENTATION.wardRiseUpdates,
    );
    const pulseScale = 0.90 + this.#telegraphPulse * 0.22;
    this.#writeWorldPart(
      GROUNDED_ENEMY_PART_INDEX.wardStem,
      x - this.#rightX * 0.62,
      y + rise * 0.38 - (1 - rise) * 0.30,
      z - this.#rightZ * 0.62,
      0.22,
      1.18 * rise,
      0.22,
    );
    this.#writeWorldPart(
      GROUNDED_ENEMY_PART_INDEX.wardCrossbar,
      x - this.#rightX * 0.31,
      y + 0.82 * rise,
      z - this.#rightZ * 0.31,
      1.10,
      0.24,
      0.24,
    );
    this.#writeWorldPart(
      GROUNDED_ENEMY_PART_INDEX.wardSocket,
      x,
      y,
      z,
      0.34 * pulseScale,
      0.34 * pulseScale,
      0.28 * pulseScale,
    );
  }

  #writeWorldPart(
    part: number,
    x: number,
    y: number,
    z: number,
    localScaleX: number,
    scaleY: number,
    localScaleZ: number,
  ): void {
    const scaleX = this.#swapHorizontalAxes ? localScaleZ : localScaleX;
    const scaleZ = this.#swapHorizontalAxes ? localScaleX : localScaleZ;
    this.#position.set(x, y, z);
    this.#matrix.makeScale(scaleX, scaleY, scaleZ);
    this.#matrix.setPosition(this.#position);
    this.mesh.setMatrixAt(part, this.#matrix);
  }

  #hidePart(part: number): void {
    this.#matrix.makeScale(0, 0, 0);
    this.mesh.setMatrixAt(part, this.#matrix);
  }

  #writePartColor(
    part: number,
    phase: EnemyPhase,
    health: number,
    hitstopRemainingUpdates: number,
    damageFlashUpdates: number,
  ): void {
    const tones = this.#profile === 'ash-prowler' ? ASH_PROWLER_PART_TONES : PART_TONES;
    this.#color.set(tones[part] ?? ARDENT_PALETTE.basalt);
    if (phase === 'Dormant') {
      this.#color.multiplyScalar(GROUNDED_ENEMY_PRESENTATION.dormantValue);
    } else if (phase === 'Telegraph') {
      if (
        part === GROUNDED_ENEMY_PART_INDEX.chestSeam
        || part === GROUNDED_ENEMY_PART_INDEX.eye
        || part === GROUNDED_ENEMY_PART_INDEX.weaponShoulder
        || part === GROUNDED_ENEMY_PART_INDEX.strikerForearm
        || part === GROUNDED_ENEMY_PART_INDEX.strikerHead
      ) {
        this.#color.lerp(this.#pulseColor, 0.12 + this.#telegraphPulse * 0.30);
      }
    } else if (phase === 'Active') {
      if (
        part === GROUNDED_ENEMY_PART_INDEX.strikerForearm
        || part === GROUNDED_ENEMY_PART_INDEX.strikerHaft
        || part === GROUNDED_ENEMY_PART_INDEX.strikerHead
      ) {
        this.#color.set(ARDENT_PALETTE.ember).lerp(this.#pulseColor, 0.24);
      }
    } else if (phase === 'Recovery') {
      this.#color.multiplyScalar(GROUNDED_ENEMY_PRESENTATION.recoveryValue);
    } else if (phase === 'Staggered') {
      if (
        this.#profile === 'ash-prowler'
        && (
          part === GROUNDED_ENEMY_PART_INDEX.pelvis
          || part === GROUNDED_ENEMY_PART_INDEX.abdomen
          || part === GROUNDED_ENEMY_PART_INDEX.torso
          || part === GROUNDED_ENEMY_PART_INDEX.head
          || part === GROUNDED_ENEMY_PART_INDEX.offShoulder
          || part === GROUNDED_ENEMY_PART_INDEX.weaponShoulder
        )
      ) {
        // A cool, broad response plane reads as the Prowler receiving the
        // warm Beacon pulse without inventing another material or effect.
        this.#color.lerp(this.#flashColor, 0.30);
      } else if (
        this.#profile === 'ash-prowler'
        && part === GROUNDED_ENEMY_PART_INDEX.chestSeam
      ) {
        this.#color.set(ARDENT_PALETTE.saltFoam);
      } else if (part === GROUNDED_ENEMY_PART_INDEX.chestSeam) {
        this.#color.set(ARDENT_PALETTE.beacon);
      } else if (part === GROUNDED_ENEMY_PART_INDEX.eye) {
        this.#color.multiplyScalar(0.62);
      }
    } else if (phase === 'Defeated') {
      if (part === GROUNDED_ENEMY_PART_INDEX.eye) {
        this.#color.set(ARDENT_PALETTE.basalt);
      } else {
        this.#color.multiplyScalar(GROUNDED_ENEMY_PRESENTATION.defeatedValue);
      }
    }

    if (part === GROUNDED_ENEMY_PART_INDEX.eye && health <= 1 && phase !== 'Defeated') {
      this.#color.multiplyScalar(0.72);
    }
    const damageFlashMix = damageFlashUpdates >= GROUNDED_ENEMY_PRESENTATION.damageFlashStrongMinimum
      ? GROUNDED_ENEMY_PRESENTATION.damageFlashStrongMix
      : damageFlashUpdates > 0
        ? GROUNDED_ENEMY_PRESENTATION.damageFlashTailMix
        : 0;
    if (
      damageFlashMix > 0
      && part < GROUNDED_ENEMY_PRESENTATION.wardFirstPart
      && phase !== 'Dormant'
      && phase !== 'Defeated'
    ) {
      this.#color.lerp(this.#flashColor, damageFlashMix);
    } else if (
      hitstopRemainingUpdates > 0
      && part < GROUNDED_ENEMY_PRESENTATION.wardFirstPart
      && phase !== 'Dormant'
    ) {
      this.#color.lerp(this.#flashColor, GROUNDED_ENEMY_PRESENTATION.hitstopFlashMix);
    }
    this.mesh.setColorAt(part, this.#color);
  }

  #resolveTelegraphPulse(phase: EnemyPhase, phaseUpdate: number): number {
    if (phase !== 'Telegraph') return 0;
    const update = Math.max(0, phaseUpdate);
    const remaining = Math.max(0, 41 - update);
    const period = remaining <= 12 ? 4 : remaining <= 24 ? 6 : 8;
    return update % period >= period * 0.5 ? 1 : 0.26;
  }
}
