import {
  Color,
  InstancedMesh,
  Mesh,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';

import {
  IsoFollowCamera,
  resolveTallLandmarkCameraLift,
} from '../camera/IsoFollowCamera.ts';
import { installDebugApi, type ArdentTextState } from '../debug/DebugApi.ts';
import {
  GrappleReceiptLedger,
} from '../perf/GrappleReceiptLedger.ts';
import {
  CombatReceiptLedger,
  type CombatReceiptResidentIntegritySnapshot,
} from '../perf/CombatReceiptLedger.ts';
import { PerfMonitor } from '../perf/PerfMonitor.ts';
import { ProductionPlayerMotor } from '../player/DebugPlayerMotor.ts';
import {
  Input,
  type PlayerInputSnapshot,
} from '../player/Input.ts';
import {
  PlayerActionController,
  type PlayerActionSnapshot,
  type PlayerActionState,
} from '../player/action/index.ts';
import {
  PlayerView,
  WAYFARER_PRESENTATION_SCALE,
} from '../player/PlayerView.ts';
import {
  ARDENT_PALETTE,
  CuboidGeometryCache,
  GrappleAnchorView,
  GrappleTetherView,
  GROUNDED_ENEMY_PRESENTATION,
  GroundedEnemyView,
  VoxelChipPool,
  configureVoxelRenderer,
  createIsleLighting,
  createVoxelMaterials,
  resolveGrappleAnchorPulse,
} from '../style/index.ts';
import {
  GrappleAudio,
  resolveGrappleAudioTransition,
} from '../audio/GrappleAudio.ts';
import {
  DEFAULT_WORLD_SEED,
  CINDER_ROAD_ENCOUNTER,
  LANDMARKS,
  RETRIEVAL_SPAN,
  WorldStateStore,
  chunkKey,
  createTraversalWorldAdapter,
  sampleVoxel,
  worldToChunk,
} from '../world/index.ts';
import {
  resolveGrappleCameraAnchor,
  resolveGroundedRouteCameraAnchor,
} from '../camera/GrappleCameraComposition.ts';
import {
  CINDER_COURT_CAMERA,
  ENEMY_DAMAGED_CAMERA_IMPULSE_UPDATES,
  resolveCombatCameraAnchor,
  resolveEnemyDamagedCameraImpulse,
} from '../camera/CombatCameraComposition.ts';
import { resolveMajorLandmarkCameraAnchor } from '../camera/LandmarkCameraComposition.ts';
import {
  createPlayerStrikeHitVolume,
  GroundedEncounterController,
  type CombatEvent,
  type CombatThreatSnapshot,
  type EnemyPhase,
  type GroundedEncounterSnapshot,
} from '../combat/index.ts';
import { GameLoop } from './GameLoop.ts';
import { createIsleBackdrop } from './IsleBackdrop.ts';
import { HeightfieldTerrainProbe } from './TerrainProbe.ts';
import { inspectResidentGrappleAnchors } from './GrappleResidentEvidence.ts';
import { GrappleResidentEvidenceCache } from './GrappleResidentEvidenceCache.ts';
import { inspectResidentEncounters } from './EncounterResidentEvidence.ts';
import { EncounterResidentEvidenceCache } from './EncounterResidentEvidenceCache.ts';
import {
  readEncounterPersistentState,
  writeEncounterPersistentState,
} from './EncounterPersistence.ts';
import { ImmutableVoxelOccupancyCache } from './ImmutableWorldQueryCache.ts';
import { resolveGrappleReceiptPhases } from './GrappleReceiptPhases.ts';
import {
  captureCombatInput,
  captureCombatResidentIntegrity,
  deriveCombatReceiptActionEvidence,
  resolveCombatEventAudioCue,
} from './CombatRuntimeEvidence.ts';
import {
  COMBAT_INTERRUPT_LATCH_UPDATES,
  GrapplePresentationFrameCache,
  resolveGrappleFirstUsePrompt,
  resolveGrapplePresentationTruth,
  type PresentedGrappleTarget,
} from './GrapplePresentationTruth.ts';
import {
  resolveCombatPresentationFrame,
  type CombatPresentationFrame,
} from './CombatPresentationTruth.ts';
import {
  WorldView,
  type TransitionPlayerState,
  type WorldViewRuntimeTimingSample,
} from './WorldView.ts';
import {
  getGrapplePromptText,
  loadAccessibilitySettings,
  saveAccessibilitySettings,
  type AccessibilitySettings,
  type AccessibilityStorage,
  type PromptInputSource,
} from './AccessibilitySettings.ts';

const STATE_STORAGE_KEY = 'ardent-isle.slice-1.world-state';

export class ArdentIsleApp {
  private readonly scene = new Scene();
  private readonly renderer: WebGLRenderer;
  private readonly perf: PerfMonitor;
  private readonly materials = createVoxelMaterials();
  private readonly geometryCache = new CuboidGeometryCache();
  private readonly lighting: ReturnType<typeof createIsleLighting>;
  private readonly backdrop: ReturnType<typeof createIsleBackdrop>;
  private readonly world: WorldView;
  private readonly stateStore: WorldStateStore;
  private readonly terrainProbe: HeightfieldTerrainProbe;
  private readonly motor: ProductionPlayerMotor;
  private readonly action: PlayerActionController;
  private readonly traversalWorld = createTraversalWorldAdapter(DEFAULT_WORLD_SEED);
  private readonly grappleReceipts = new GrappleReceiptLedger();
  private readonly combatReceipts = new CombatReceiptLedger();
  private readonly grappleEvidenceCache = new GrappleResidentEvidenceCache();
  private readonly encounterEvidenceCache = new EncounterResidentEvidenceCache();
  private readonly grapplePresentationFrames = new GrapplePresentationFrameCache();
  private readonly voxelOccupancy = new ImmutableVoxelOccupancyCache(
    (x, y, z) => sampleVoxel(DEFAULT_WORLD_SEED, x, y, z)?.solid ?? false,
  );
  private readonly player: PlayerView;
  private readonly chips: VoxelChipPool;
  private readonly anchorView: GrappleAnchorView;
  private readonly tetherView: GrappleTetherView;
  private readonly enemyView: GroundedEnemyView;
  private readonly grappleAudio = new GrappleAudio();
  private readonly encounter: GroundedEncounterController;
  private readonly camera = new IsoFollowCamera();
  private readonly input = new Input();
  private readonly loop: GameLoop;
  private readonly shell: HTMLElement;
  private readonly intro: HTMLElement;
  private readonly enterButton: HTMLButtonElement;
  private readonly hud: HTMLElement;
  private readonly locationName: HTMLElement;
  private readonly grapplePrompt: HTMLElement;
  private readonly controlsCopy: HTMLElement;
  private readonly toggleGrappleControl: HTMLInputElement;
  private readonly reduceCameraMotionControl: HTMLInputElement;
  private readonly muteControl: HTMLInputElement;
  private readonly perfPanel: HTMLElement | null;
  private readonly interpolatedPosition = new Vector3();
  private readonly playerNdc = new Vector3();
  private readonly cameraAnchor = new Vector3();
  private readonly tetherStart = new Vector3();
  private readonly tetherEnd = new Vector3();
  private readonly params = new URLSearchParams(window.location.search);
  private readonly deterministic = this.params.get('test') === '1';
  private readonly autoPlay = this.params.get('play') === '1' || this.params.get('benchmark') === '1';
  private readonly showPerf = this.params.get('debug') === '1' || this.params.get('benchmark') === '1';
  private readonly accessibilityStorage = getBrowserStorage();
  private accessibility = loadAccessibilitySettings(
    this.accessibilityStorage,
    prefersReducedCameraMotion(),
  );
  private mode: ArdentTextState['mode'] = 'intro';
  private wantsToPlay = false;
  private crossedBoundaries = 0;
  private lastChunkKey = '';
  private frameCounter = 0;
  private lastRenderAlpha = 1;
  private elapsedSeconds = 0;
  private lastRenderNow = performance.now();
  private fixedUpdateIndex = 0;
  private currentInput: PlayerInputSnapshot = idleInputSnapshot();
  private actionSnapshot!: PlayerActionSnapshot;
  private encounterSnapshot!: GroundedEncounterSnapshot;
  private currentCombatThreat!: CombatThreatSnapshot;
  private combatPresentation!: CombatPresentationFrame;
  private combatEvents: readonly CombatEvent[] = Object.freeze([]);
  private previousEnemyPhase: EnemyPhase = 'Dormant';
  private activeCombatReceiptId: string | null = null;
  private defeatedCombatReceiptId: string | null = null;
  private lastCombatResidentIntegrity: CombatReceiptResidentIntegritySnapshot | null = null;
  private lastCombatStateDigest: string | null = null;
  private combatReloadAwaitingResident = false;
  private combatReloadEvidenceComplete = false;
  private combatContinuityCursor = 0;
  private readonly currentTargetQueryMilliseconds: number[] = [];
  private combatInterruptLatchTarget: PresentedGrappleTarget | null = null;
  private combatInterruptLatchUpdates = 0;
  private enemyDamageReadabilityUpdates = 0;
  private readonly outgoingCombatCameraDirection = { x: 0, z: 0 };
  private outgoingCombatCameraImpulseUpdates = 0;
  private lastCombatEvent: CombatEvent | null = null;
  private previousActionState: PlayerActionState = 'Grounded';
  private lastAudioEligibleAnchorId: string | null = null;
  private invalidHoldSeconds = 0;
  private instructionalAnchorId: string | null = null;
  private activeGrappleAttemptId: string | null = null;
  private lastActiveInputSource: PromptInputSource = 'keyboard';

  constructor(private readonly root: HTMLElement) {
    this.shell = document.createElement('section');
    this.shell.className = 'game-shell';
    this.shell.innerHTML = createShellMarkup(this.showPerf, this.accessibility);
    this.root.replaceChildren(this.shell);
    this.intro = requireElement(this.shell, '.intro');
    this.enterButton = requireElement<HTMLButtonElement>(this.shell, '#enter-btn');
    this.hud = requireElement(this.shell, '.hud');
    this.locationName = requireElement(this.shell, '.location-name');
    this.grapplePrompt = requireElement(this.shell, '.grapple-prompt');
    this.controlsCopy = requireElement(this.shell, '.controls-copy');
    this.toggleGrappleControl = requireElement<HTMLInputElement>(this.shell, '#toggle-grapple');
    this.reduceCameraMotionControl = requireElement<HTMLInputElement>(this.shell, '#reduce-camera-motion');
    this.muteControl = requireElement<HTMLInputElement>(this.shell, '#mute-audio');
    this.perfPanel = this.shell.querySelector('.perf-panel');

    this.applyAccessibilitySettings();
    this.updateAccessibilityCopy();
    this.toggleGrappleControl.addEventListener('change', this.onAccessibilityChange);
    this.reduceCameraMotionControl.addEventListener('change', this.onAccessibilityChange);
    this.muteControl.addEventListener('change', this.onAccessibilityChange);

    this.renderer = new WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.params.get('benchmark') === '1' ? 1 : Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.setAttribute('aria-label', 'Ardent Isle world view');
    configureVoxelRenderer(this.renderer);
    this.shell.prepend(this.renderer.domElement);

    this.perf = new PerfMonitor(this.renderer);
    this.scene.background = new Color(ARDENT_PALETTE.deepSea);
    this.lighting = createIsleLighting(this.scene, {
      fogNear: 30,
      fogFar: 68,
      shadowRadius: 25,
      shadowMapSize: 2048,
    });
    this.backdrop = createIsleBackdrop(this.scene);
    this.world = new WorldView(DEFAULT_WORLD_SEED, this.materials.voxel);
    this.scene.add(this.world);
    this.stateStore = restoreWorldState();
    this.encounter = new GroundedEncounterController(
      CINDER_ROAD_ENCOUNTER,
      readEncounterPersistentState(this.stateStore, CINDER_ROAD_ENCOUNTER),
    );
    this.encounterSnapshot = this.encounter.snapshot(false);
    this.currentCombatThreat = this.encounter.planThreat({
      fixedUpdate: 0,
      playerPosition: { x: 0.5, y: 0, z: 0.5 },
      playerActionState: 'Grounded',
      resident: false,
    });
    this.combatPresentation = resolveCombatPresentationFrame(
      this.currentCombatThreat,
      this.encounterSnapshot,
      this.combatEvents,
    );
    this.terrainProbe = new HeightfieldTerrainProbe(DEFAULT_WORLD_SEED, this.perf);
    this.motor = new ProductionPlayerMotor(this.terrainProbe, {
      speed: 6.15,
      acceleration: 44,
      deceleration: 56,
      radius: 0.34,
    });
    this.motor.spawn(0.5, 0.5);
    this.action = new PlayerActionController(this.motor, {
      getGrappleAnchors: () => this.getLiveGrappleIndex().anchors,
      isSolidVoxel: (x, y, z) => this.voxelOccupancy.isSolidVoxel(x, y, z),
      sampleSupport: (position, radius) => this.terrainProbe.sampleSupport(position, radius),
      findRecoveryVolume: (position) => this.traversalWorld.findRecoveryVolume(position),
      recordTargetQueryMilliseconds: (milliseconds) => this.perf.record('targetQuery',
        this.captureTargetQueryMilliseconds(milliseconds)),
    }, this.motor.position);
    this.actionSnapshot = this.action.snapshot();
    this.player = new PlayerView({
      material: this.materials.voxel,
      occlusionMaterial: this.materials.occludedWayfarer,
      geometryCache: this.geometryCache,
    });
    this.player.scale.setScalar(WAYFARER_PRESENTATION_SCALE);
    this.scene.add(this.player);
    this.chips = new VoxelChipPool({ material: this.materials.voxel, capacity: 96 });
    this.scene.add(this.chips.object);
    this.anchorView = new GrappleAnchorView(this.materials.voxel);
    this.scene.add(this.anchorView.object);
    this.tetherView = new GrappleTetherView(this.materials.voxel);
    this.scene.add(this.tetherView.object);
    this.enemyView = new GroundedEnemyView(this.materials.voxel);
    this.scene.add(this.enemyView.object);
    this.motor.onFootstep((position) => {
      this.chips.burst({ origin: position, role: 'moss', seed: Math.floor(this.elapsedSeconds * 1000), count: 3, force: 0.8 });
    });
    this.camera.snap(this.resolveCameraAnchor(), this.motor.position);
    this.world.update(this.motor.position.x, this.motor.position.z);
    this.lastChunkKey = chunkKey(worldToChunk(Math.floor(this.motor.position.x), Math.floor(this.motor.position.z)));

    this.input.attach();
    this.input.onFullscreen(() => void this.toggleFullscreen());
    this.enterButton.addEventListener('click', () => this.startPlaying());
    this.enterButton.addEventListener('click', () => this.grappleAudio.unlock());
    window.addEventListener('resize', this.resize);

    this.loop = new GameLoop(
      (fixedSeconds) => this.update(fixedSeconds),
      (alpha, nowMs) => this.render(alpha, nowMs),
      { deterministic: this.deterministic },
    );
    installDebugApi({
      getState: () => this.getTextState(),
      getMetrics: () => this.perf.snapshot(),
      getCombatCoordination: (receiptId) => this.combatReceipts.getCoordination(receiptId),
      getInstrumentation: () => {
        const performance = this.perf.snapshot();
        const targetQuery = performance.timings.targetQuery ?? null;
        const grappleUpdate = performance.timings.grappleUpdate ?? null;
        const actionUpdate = performance.timings.actionUpdate ?? null;
        const encounterUpdate = performance.timings.encounterUpdate ?? null;
        const combat = this.combatReceipts.getLedger();
        return {
          performance,
          streaming: this.world.getStats(),
          transitions: this.world.getTransitionLedger(),
          grapple: this.grappleReceipts.getLedger(),
          combat,
          grapplePerformance: {
            status: targetQuery && grappleUpdate ? 'measured' : 'pending',
            targetQuery,
            grappleUpdate,
            gatesP95Ms: { targetQuery: 0.25, grappleUpdate: 0.5 },
          },
          combatPerformance: {
            status: targetQuery && grappleUpdate && actionUpdate && encounterUpdate
              ? 'measured'
              : 'pending',
            targetQuery,
            grappleUpdate,
            actionUpdate,
            encounterUpdate,
            gatesP95Ms: {
              frame: combat.gates.frameP95Ms,
              targetQuery: combat.gates.targetQueryP95Ms,
              grappleUpdate: combat.gates.grappleUpdateP95Ms,
              encounterUpdate: combat.gates.encounterUpdateP95Ms,
            },
            actionFrameMaximumMs: combat.gates.actionFrameMaximumMs,
          },
        };
      },
      resetMetrics: () => this.perf.reset(),
      startPlaying: () => this.startPlaying(),
      teleport: (x, z) => this.teleport(x, z),
      runTraversal: () => this.runTraversal(),
    }, (milliseconds) => this.loop.advanceTime(milliseconds));

    this.wantsToPlay = this.autoPlay;
    this.loop.start();
  }

  startPlaying(): void {
    this.wantsToPlay = true;
    if (!this.world.readyForPlay) return;
    this.mode = 'exploring';
    this.intro.dataset.state = 'hidden';
    this.hud.dataset.visible = 'true';
    this.input.setEnabled(true);
    this.renderer.domElement.focus({ preventScroll: true });
  }

  dispose(): void {
    this.loop.stop();
    this.input.detach();
    this.toggleGrappleControl.removeEventListener('change', this.onAccessibilityChange);
    this.reduceCameraMotionControl.removeEventListener('change', this.onAccessibilityChange);
    this.muteControl.removeEventListener('change', this.onAccessibilityChange);
    window.removeEventListener('resize', this.resize);
    this.world.dispose();
    this.player.dispose();
    this.chips.dispose();
    this.anchorView.dispose();
    this.tetherView.dispose();
    this.enemyView.dispose();
    this.grappleAudio.dispose();
    this.geometryCache.dispose();
    this.materials.dispose();
    this.lighting.dispose();
    this.backdrop.dispose();
    this.renderer.dispose();
  }

  private update(fixedSeconds: number): void {
    this.fixedUpdateIndex += 1;
    this.elapsedSeconds += fixedSeconds;
    if (this.combatInterruptLatchUpdates > 0) {
      this.combatInterruptLatchUpdates -= 1;
      if (this.combatInterruptLatchUpdates === 0) this.combatInterruptLatchTarget = null;
    }
    if (this.enemyDamageReadabilityUpdates > 0) {
      this.enemyDamageReadabilityUpdates -= 1;
    }
    if (this.outgoingCombatCameraImpulseUpdates > 0) {
      this.outgoingCombatCameraImpulseUpdates -= 1;
    }
    this.world.update(this.motor.position.x, this.motor.position.z);
    const worldTimingSamples = this.world.consumeRuntimeTimingSamples();
    if (this.world.readyForPlay) {
      this.enterButton.disabled = false;
      this.enterButton.textContent = 'Enter the isle';
      if (this.wantsToPlay && this.mode !== 'exploring') this.startPlaying();
    }

    if (this.mode === 'exploring') {
      this.currentInput = this.input.sample();
      if (
        this.currentInput.source !== 'none'
        && this.currentInput.source !== this.lastActiveInputSource
      ) {
        this.lastActiveInputSource = this.currentInput.source;
        this.updateAccessibilityCopy();
      }
      const encounterResident = this.getLiveEncounterEvidence().definition !== null;
      const encounterPlanStartedAt = performance.now();
      this.currentCombatThreat = this.encounter.planThreat({
        fixedUpdate: this.fixedUpdateIndex,
        playerPosition: this.motor.position,
        playerActionState: this.actionSnapshot.state,
        resident: encounterResident,
      });
      const encounterPlanMilliseconds = performance.now() - encounterPlanStartedAt;
      const actionStateBeforeUpdate = this.actionSnapshot.state;
      const activityBefore = this.perf.getActivityTotals();
      this.currentTargetQueryMilliseconds.length = 0;
      const actionStartedAt = performance.now();
      this.actionSnapshot = this.action.update(this.currentInput, fixedSeconds, {
        threat: this.currentCombatThreat,
        courtResetPoint: CINDER_ROAD_ENCOUNTER.reset,
      });
      const actionMilliseconds = performance.now() - actionStartedAt;
      this.perf.record('actionUpdate', actionMilliseconds);
      const grappleWorkRan = (
        this.currentInput.grapple.pressed
        || this.currentInput.grapple.released
        || this.currentInput.grapple.held
        || ['Seeking', 'Firing', 'Pulling', 'Landing', 'Falling', 'Recovering'].includes(actionStateBeforeUpdate)
        || ['Seeking', 'Firing', 'Pulling', 'Landing', 'Falling', 'Recovering'].includes(this.actionSnapshot.state)
      );
      if (grappleWorkRan) this.perf.record('grappleUpdate', actionMilliseconds);
      const encounterCommitStartedAt = performance.now();
      const encounterStep = this.encounter.commit({
        threat: this.currentCombatThreat,
        playerPosition: this.motor.position,
        intents: this.actionSnapshot.combatIntents,
      });
      const encounterCommitMilliseconds = performance.now() - encounterCommitStartedAt;
      const encounterMilliseconds = encounterPlanMilliseconds + encounterCommitMilliseconds;
      this.perf.record('encounterUpdate', encounterMilliseconds);
      const activityAfter = this.perf.getActivityTotals();
      this.encounterSnapshot = encounterStep.snapshot;
      this.combatEvents = encounterStep.events;
      this.combatPresentation = resolveCombatPresentationFrame(
        this.currentCombatThreat,
        this.encounterSnapshot,
        this.combatEvents,
      );
      this.lastCombatEvent = encounterStep.events.at(-1) ?? this.lastCombatEvent;
      if (encounterStep.events.some((event) => event.kind === 'enemy-defeated')) {
        writeEncounterPersistentState(this.stateStore, this.encounter.exportPersistentState());
        persistWorldState(this.stateStore);
      }
      this.updateCombatEncounterReceipt(actionMilliseconds, encounterMilliseconds, {
        targetQueryMilliseconds: [...this.currentTargetQueryMilliseconds],
        grappleWorkRan,
        worldTimingSamples,
        collision: {
          queries: activityAfter.collisionQueries - activityBefore.collisionQueries,
          corrections: activityAfter.collisionCorrections - activityBefore.collisionCorrections,
          milliseconds: activityAfter.collisionMilliseconds - activityBefore.collisionMilliseconds,
        },
      });
      this.updateGrappleAttemptReceipt();
      this.updateCombatPresentationEvents();
      this.updateGrapplePresentationEvents();
      const currentChunk = chunkKey(worldToChunk(
        Math.floor(this.motor.position.x),
        Math.floor(this.motor.position.z),
      ));
      if (currentChunk !== this.lastChunkKey) {
        const previousChunk = this.lastChunkKey;
        const beforeCrossing = this.toTransitionPlayer(this.motor.previousPosition);
        const [previousChunkX = beforeCrossing.chunkX, previousChunkZ = beforeCrossing.chunkZ] = previousChunk
          .split(':')
          .map(Number);
        beforeCrossing.chunkX = previousChunkX;
        beforeCrossing.chunkZ = previousChunkZ;
        this.world.beginChunkTransition(
          previousChunk,
          currentChunk,
          beforeCrossing,
          this.toTransitionPlayer(this.motor.position),
          performance.now(),
        );
        this.crossedBoundaries += 1;
        this.lastChunkKey = currentChunk;
        this.stateStore.setCellState(
          { x: Math.floor(this.motor.position.x), z: Math.floor(this.motor.position.z) },
          { visited: true, crossing: this.crossedBoundaries },
        );
        this.stateStore.setStableEntityState('wayfarer-trace', {
          lastChunk: currentChunk,
          crossings: this.crossedBoundaries,
        });
        persistWorldState(this.stateStore);
      }
    }

    const facingRadians = Math.atan2(-this.motor.facing.x, -this.motor.facing.y);
    this.player.update(fixedSeconds, {
      moveSpeed: Math.hypot(this.motor.velocity.x, this.motor.velocity.z),
      facingRadians,
      grounded: this.actionSnapshot.state !== 'Falling',
      actionState: this.actionSnapshot.state.toLowerCase() as Lowercase<PlayerActionState>,
      actionProgress: this.resolvePlayerActionProgress(),
      attackStep: this.actionSnapshot.attackStepIndex ?? undefined,
      playerHealth: this.actionSnapshot.health,
      combatActive: this.encounterSnapshot.active,
    });
    this.chips.update(fixedSeconds);
    const grappleFrame = this.grapplePresentationFrames.resolve(
      this.actionSnapshot,
      this.combatInterruptLatchTarget,
      this.combatInterruptLatchUpdates,
    );
    const presentedAnchorId = grappleFrame.target?.kind === 'fixed-anchor'
      ? grappleFrame.target.id
      : null;
    this.anchorView.update({
      anchors: this.getLiveGrappleEvidence().viewDefinitions,
      selectedId: presentedAnchorId,
      selectedValid: presentedAnchorId !== null,
      instructionalId: this.instructionalAnchorId,
      elapsedSeconds: this.elapsedSeconds,
    });
    this.updateTetherView();
    if (this.getLiveEncounterEvidence().definition !== null) {
      // The same pre-commit ward fact drove target selection this update. Use
      // it for the enemy ward too, so Telegraph 6/35 never presents a target
      // one update earlier or later than action/tether truth.
      this.enemyView.update(
        this.encounterSnapshot,
        this.combatPresentation.combatSocket,
        this.combatPresentation.enemy,
        this.enemyDamageReadabilityUpdates,
      );
    } else {
      this.enemyView.clear();
    }
    this.backdrop.update(this.elapsedSeconds);
    const cameraAnchor = this.resolveCameraAnchor();
    const combatCameraActive = this.hasActiveCombatCameraOwnership();
    this.camera.update(
      cameraAnchor,
      this.motor.position,
      this.motor.velocity,
      fixedSeconds,
      combatCameraActive || this.actionSnapshot.state !== 'Grounded' ? 'damped' : 'direct',
      combatCameraActive ? CINDER_COURT_CAMERA.yawOffsetDegrees : 0,
    );
  }

  /** Retains the exact callback-local sample for the active receipt. */
  private captureTargetQueryMilliseconds(milliseconds: number): number {
    this.currentTargetQueryMilliseconds.push(milliseconds);
    return milliseconds;
  }

  private render(alpha: number, nowMs: number): void {
    this.perf.frame(nowMs);
    const renderDelta = Math.min(0.05, Math.max(0, (nowMs - this.lastRenderNow) / 1000));
    this.lastRenderNow = nowMs;
    this.lastRenderAlpha = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;
    this.motor.getInterpolated(alpha, this.interpolatedPosition);
    this.player.position.copy(this.interpolatedPosition);
    this.camera.present(this.interpolatedPosition, this.lastRenderAlpha);
    this.lighting.follow(this.camera.focus);
    this.playerNdc.copy(this.interpolatedPosition).project(this.camera.camera);
    const renderSubmitStartedAt = performance.now();
    this.renderer.render(this.scene, this.camera.camera);
    const renderSubmitMilliseconds = performance.now() - renderSubmitStartedAt;
    this.perf.record('renderSubmit', renderSubmitMilliseconds);
    this.world.noteRenderedFrame(this.toTransitionPlayer(this.motor.position), nowMs);
    this.grappleReceipts.noteRenderedFrame(nowMs, this.actionSnapshot.state === 'Grounded');
    this.combatReceipts.noteRenderedFrame(
      nowMs,
      this.encounterSnapshot.enemy.defeated
        && this.actionSnapshot.state === 'Grounded'
        && this.getLiveEncounterEvidence().definition !== null,
      renderSubmitMilliseconds,
    );
    this.frameCounter += 1;

    if (this.frameCounter % 20 === 0) {
      this.updateSceneCounts();
      this.updateLocation();
      if (this.perfPanel) this.updatePerfPanel(renderDelta);
    }
  }

  private updateSceneCounts(): void {
    let objects = 0;
    let meshes = 0;
    let instancedMeshes = 0;
    let visibleInstanceCapacity = 0;
    let usedInstances = 0;
    const materials = new Set<unknown>();
    this.scene.traverse((object) => {
      objects += 1;
      if (object instanceof Mesh) meshes += 1;
      if (object instanceof Mesh) {
        const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of meshMaterials) materials.add(material);
      }
      if (object instanceof InstancedMesh) {
        instancedMeshes += 1;
        if (object.visible) visibleInstanceCapacity += object.instanceMatrix.count;
        usedInstances += typeof object.userData.usedInstances === 'number'
          ? object.userData.usedInstances
          : object === this.chips.mesh ? this.chips.activeCount : object.count;
      }
    });
    this.perf.setSceneCounts({
      objects,
      meshes,
      instancedMeshes,
      visibleInstanceCapacity,
      usedInstances,
      uniqueMaterials: materials.size,
    });
  }

  private updateLocation(): void {
    const x = this.motor.position.x;
    const z = this.motor.position.z;
    let nearestName = 'The Unlit Road';
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const landmark of LANDMARKS) {
      if (landmark.prominence !== 'major') continue;
      const distance = Math.hypot(x - landmark.anchor.x, z - landmark.anchor.z);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestName = distance < 13 ? landmark.title : 'The Unlit Road';
      }
    }
    const courtDistance = Math.hypot(x - CINDER_ROAD_ENCOUNTER.reset.x, z - CINDER_ROAD_ENCOUNTER.reset.z);
    this.locationName.textContent = courtDistance < 7.5
      ? CINDER_ROAD_ENCOUNTER.title
      : nearestName;
  }

  private getLiveGrappleEvidence(): ReturnType<GrappleResidentEvidenceCache['get']> {
    return this.grappleEvidenceCache.get(
      this.world.getGrappleEvidenceRevision(),
      () => {
        const worldStats = this.world.getStats();
        const records = this.world.getResidentGrappleAnchorEvidence();
        return Object.freeze({
          ...inspectResidentGrappleAnchors(
            records,
            worldStats.residentKeys,
          ),
          viewDefinitions: Object.freeze(records.map((record) => record.definition)),
        });
      },
    );
  }

  private getLiveGrappleIndex(): ReturnType<typeof inspectResidentGrappleAnchors>['index'] {
    return this.getLiveGrappleEvidence().index;
  }

  private getLiveEncounterEvidence(): ReturnType<EncounterResidentEvidenceCache['get']> {
    return this.encounterEvidenceCache.get(
      this.world.getEncounterEvidenceRevision(),
      () => inspectResidentEncounters(
        this.world.getResidentEncounterEvidence(),
        this.world.getStats().residentKeys,
      ),
    );
  }

  private updateTetherView(): void {
    const presentation = this.grapplePresentationFrames.resolve(
      this.actionSnapshot,
      this.combatInterruptLatchTarget,
      this.combatInterruptLatchUpdates,
    );
    const target = presentation.target;
    const state = this.actionSnapshot.state;
    if (target === null || presentation.tetherPhase === 'hidden') {
      this.tetherView.clear();
      return;
    }
    this.tetherView.update({
      visible: true,
      start: this.tetherStart.set(
        this.motor.position.x,
        this.motor.position.y + 1.25,
        this.motor.position.z,
      ),
      end: this.tetherEnd.set(target.socket.x, target.socket.y, target.socket.z),
      progress: state === 'Firing' ? this.actionSnapshot.cableProgress : 1,
      valid: true,
      mode: target.kind === 'fixed-combat-socket'
        ? this.combatInterruptLatchUpdates > 0
          ? 'interrupt'
          : 'combat'
        : 'traversal',
    });
  }

  private updateGrapplePresentationEvents(): void {
    const state = this.actionSnapshot.state;
    const eligibleId = this.grapplePresentationFrames.resolve(
      this.actionSnapshot,
      this.combatInterruptLatchTarget,
      this.combatInterruptLatchUpdates,
    ).actionableTarget?.id ?? null;
    if (state === 'Seeking' && eligibleId && eligibleId !== this.lastAudioEligibleAnchorId) {
      this.grappleAudio.play('candidate-valid');
    }
    this.lastAudioEligibleAnchorId = eligibleId;
    this.invalidHoldSeconds = state === 'Seeking' && eligibleId === null
      ? this.invalidHoldSeconds + 1 / 60
      : 0;
    if (this.invalidHoldSeconds >= 0.15 && this.invalidHoldSeconds < 0.15 + 1 / 60) {
      this.grappleAudio.play('invalid');
    }
    if (state !== this.previousActionState) {
      if (
        state === 'Grounded'
        && !this.currentInput.grapple.released
      ) {
        this.input.acknowledgeActionSettled();
      }
      const audioTransition = resolveGrappleAudioTransition(this.previousActionState, state);
      this.grappleAudio.setTensionActive(audioTransition.tensionActive);
      const combatInterrupted = this.combatEvents.some((event) => event.kind === 'grapple-interrupt');
      if (audioTransition.detached && !combatInterrupted) this.grappleAudio.play('release');
      if (state === 'Firing') this.grappleAudio.play('fire');
      if (state === 'Pulling') {
        if (!this.accessibility.grapplePromptSeen) {
          this.accessibility = Object.freeze({
            ...this.accessibility,
            grapplePromptSeen: true,
          });
          saveAccessibilitySettings(this.accessibilityStorage, this.accessibility);
        }
        this.grapplePrompt.dataset.state = 'hidden';
        this.grappleAudio.play('latch');
        const socket = this.actionSnapshot.lockedSocket;
        if (socket) this.chips.burst({
          origin: new Vector3(socket.x, socket.y, socket.z),
          role: 'beacon',
          seed: this.fixedUpdateIndex,
          count: 8,
          force: 1.35,
        });
      }
      if (state === 'Landing') {
        this.grappleAudio.play('landing');
        this.chips.burst({
          origin: this.motor.position,
          role: 'ochre',
          seed: this.fixedUpdateIndex,
          count: 7,
          force: 1.1,
        });
      }
      if (state === 'Recovering') this.grappleAudio.play('recovery');
    }
    const outbound = RETRIEVAL_SPAN.anchors.find((anchor) => anchor.priority === 0) ?? null;
    const liveEvidence = this.getLiveGrappleEvidence();
    const outboundResident = outbound !== null && liveEvidence.index.anchors.some(
      (record) => record.definition.id === outbound.id,
    );
    const outboundEvaluation = outbound === null
      ? null
      : this.actionSnapshot.selection.evaluations.find(
        (evaluation) => evaluation.anchorId === outbound.id,
      ) ?? null;
    const outboundVisible = outboundEvaluation !== null
      && !outboundEvaluation.rejectionReasons.includes('occluded')
      && !outboundEvaluation.rejectionReasons.includes('target-unavailable');
    const promptTarget = this.grapplePresentationFrames.resolve(
      this.actionSnapshot,
      this.combatInterruptLatchTarget,
      this.combatInterruptLatchUpdates,
    ).target;
    const presentedAnchorId = promptTarget?.kind === 'fixed-anchor'
      ? promptTarget.id
      : null;
    const promptState = resolveGrappleFirstUsePrompt({
      promptSeen: this.accessibility.grapplePromptSeen,
      state,
      player: this.motor.position,
      contactPoint: RETRIEVAL_SPAN.pads[0]!.landing,
      outboundResident,
      outboundVisible,
      outboundAnchorId: outbound?.id ?? '',
      selectedAnchorId: presentedAnchorId,
      invalidHoldSeconds: this.invalidHoldSeconds,
    });
    this.grapplePrompt.dataset.state = promptState;
    this.grapplePrompt.style.setProperty(
      '--grapple-pulse-scale',
      String(1.015 + resolveGrappleAnchorPulse(this.elapsedSeconds) * 0.025),
    );
    this.grapplePrompt.style.setProperty(
      '--grapple-pulse-opacity',
      String(0.88 + resolveGrappleAnchorPulse(this.elapsedSeconds) * 0.12),
    );
    this.instructionalAnchorId = promptState === 'visible' && state === 'Grounded'
      ? outbound?.id ?? null
      : null;
    this.previousActionState = state;
  }

  private applyAccessibilitySettings(): void {
    this.input.setGrappleMode(this.accessibility.grappleMode);
    this.camera.setReducedMotion(this.accessibility.reduceCameraMotion);
    this.grappleAudio.setMuted(this.accessibility.muted);
  }

  private updateAccessibilityCopy(): void {
    this.grapplePrompt.textContent = getGrapplePromptText(this.lastActiveInputSource, this.accessibility.grappleMode);
    this.controlsCopy.textContent = [
      'WASD / arrows to move',
      'J to strike',
      'K to dodge',
      getGrapplePromptText('keyboard', this.accessibility.grappleMode),
      'F for fullscreen',
    ].join(' · ');
  }

  private readonly onAccessibilityChange = (): void => {
    this.accessibility = Object.freeze({
      grappleMode: this.toggleGrappleControl.checked ? 'toggle' : 'hold',
      reduceCameraMotion: this.reduceCameraMotionControl.checked,
      muted: this.muteControl.checked,
      grapplePromptSeen: this.accessibility.grapplePromptSeen,
    });
    saveAccessibilitySettings(this.accessibilityStorage, this.accessibility);
    this.applyAccessibilitySettings();
    this.updateAccessibilityCopy();
  };

  private resolvePlayerActionProgress(): number {
    if (this.actionSnapshot.state === 'Firing') return this.actionSnapshot.cableProgress;
    if (this.actionSnapshot.state === 'Pulling') return this.actionSnapshot.pullProgress;
    const update = this.actionSnapshot.combatPhaseUpdate ?? 0;
    const totals: Partial<Record<PlayerActionState, number>> = {
      AttackWindup: this.actionSnapshot.attackStepIndex === 2 ? 4 : 5,
      AttackActive: 4,
      AttackRecovery: this.actionSnapshot.attackStepIndex === 2 ? 10 : 8,
      Dodging: 20,
      Hitstun: 18,
      Recovering: this.actionSnapshot.combatRecoveryActive ? 27 : 30,
    };
    const total = totals[this.actionSnapshot.state] ?? 1;
    return Math.max(0, Math.min(1, (update + 1) / total));
  }

  private updateCombatPresentationEvents(): void {
    if (this.actionSnapshot.state === 'Dodging' && this.previousActionState !== 'Dodging') {
      this.grappleAudio.playCombat('dodge', `dodge:${this.fixedUpdateIndex}`);
    }
    const outgoingImpulse = resolveEnemyDamagedCameraImpulse(
      this.combatEvents,
      this.motor.position,
    );
    if (outgoingImpulse !== null) {
      this.outgoingCombatCameraDirection.x = outgoingImpulse.direction.x;
      this.outgoingCombatCameraDirection.z = outgoingImpulse.direction.z;
      this.outgoingCombatCameraImpulseUpdates = outgoingImpulse.updates;
    }
    for (const event of this.combatEvents) {
      if (event.kind === 'grapple-interrupt') {
        const socket = this.currentCombatThreat.combatSocket;
        if (
          socket !== null
          && socket.id === event.targetId
          && socket.digest === event.targetDigest
        ) {
          this.combatInterruptLatchTarget = Object.freeze({
            kind: 'fixed-combat-socket' as const,
            id: socket.id,
            digest: socket.digest,
            socket: socket.socket,
            landing: null,
          });
          this.combatInterruptLatchUpdates = COMBAT_INTERRUPT_LATCH_UPDATES;
        }
        this.grappleAudio.play('latch');
      }
      const cue = resolveCombatEventAudioCue(event);
      if (cue) this.grappleAudio.playCombat(cue.event, cue.cueToken);
      if (event.kind === 'enemy-contact' && event.outcome === 'hit') {
        this.chips.burst({
          origin: this.motor.position,
          role: 'ember',
          seed: event.fixedUpdate,
          count: 14,
          force: 2.1,
          baseSize: 0.16,
          sizeJitter: 0.08,
          baseLifetime: 0.62,
          lifetimeJitter: 0.25,
        });
      } else if (event.kind === 'enemy-damaged') {
        this.enemyDamageReadabilityUpdates = GROUNDED_ENEMY_PRESENTATION.damageFlashUpdates;
        this.chips.burst({
          origin: this.tetherEnd.set(event.position.x, event.position.y + 1, event.position.z),
          role: 'saltFoam',
          seed: event.fixedUpdate,
          count: 14,
          force: 1.9,
          baseSize: 0.15,
          sizeJitter: 0.07,
          baseLifetime: 0.55,
          lifetimeJitter: 0.22,
        });
      } else if (event.kind === 'grapple-interrupt') {
        this.chips.burst({
          origin: this.tetherEnd.set(
            this.encounterSnapshot.enemy.position.x,
            this.encounterSnapshot.enemy.position.y + CINDER_ROAD_ENCOUNTER.enemy.grappleSocketHeight,
            this.encounterSnapshot.enemy.position.z,
          ),
          role: 'beacon',
          seed: event.fixedUpdate,
          count: 18,
          force: 2.2,
          baseSize: 0.18,
          sizeJitter: 0.10,
          baseLifetime: 0.72,
          lifetimeJitter: 0.28,
        });
      } else if (event.kind === 'enemy-defeated') {
        this.chips.burst({
          origin: this.tetherEnd.set(
            this.encounterSnapshot.enemy.position.x,
            this.encounterSnapshot.enemy.position.y + 0.7,
            this.encounterSnapshot.enemy.position.z,
          ),
          role: 'ochre', seed: event.fixedUpdate, count: 18, force: 1.75,
        });
      }
    }
  }

  private updateGrappleAttemptReceipt(): void {
    const nowMs = performance.now();
    const startedProductionAttempt = this.currentInput.grapple.pressed
      && this.previousActionState === 'Grounded'
      && this.actionSnapshot.state === 'Seeking';
    if (startedProductionAttempt && this.activeGrappleAttemptId === null) {
      this.activeGrappleAttemptId = this.grappleReceipts.beginAttempt({
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs: nowMs,
        inputSource: this.currentInput.source,
        edges: { ...this.currentInput.grapple },
        startPosition: { ...this.motor.position },
        aim: { ...this.actionSnapshot.grappleAimWorld },
      });
    }
    const id = this.activeGrappleAttemptId;
    if (id === null) return;
    const liveEvidence = this.getLiveGrappleEvidence();
    const selected = this.actionSnapshot.selection.selected;
    const combatSelected = this.actionSnapshot.combatSelection;
    const lockedThisUpdate = this.actionSnapshot.state === 'Firing'
      && this.previousActionState === 'Seeking';
    const combatInterrupted = this.actionSnapshot.combatIntents.some(
      (intent) => intent.kind === 'grapple-interrupt',
    );
    const phases = resolveGrappleReceiptPhases(
      this.actionSnapshot.state,
      this.previousActionState,
      this.currentInput.grapple.released,
    );
    if (combatInterrupted && !phases.includes('latch')) phases.unshift('latch');
    const phaseUpdates = phases.map((phase) => ({
      phase,
      fixedUpdate: this.fixedUpdateIndex,
      timestampMs: nowMs,
    }));
    const chunkSnapshot = phases.some((phase) => phase === 'latch' || phase === 'landing')
      ? this.captureGrappleChunkSnapshot()
      : null;
    this.grappleReceipts.updateAttempt(id, {
      fixedUpdate: this.fixedUpdateIndex,
      ...(this.currentInput.grapple.released ? {
        timestampMs: nowMs,
        inputSource: this.currentInput.source,
        edges: { ...this.currentInput.grapple },
      } : {}),
      ...(this.actionSnapshot.state === 'Seeking' || lockedThisUpdate ? {
        consideredAnchors: [
          ...this.actionSnapshot.selection.evaluations.map((evaluation) => ({
            id: evaluation.anchorId,
            rejectionReasons: evaluation.rejectionReasons,
          })),
          ...(combatSelected.definition ? [{
            id: combatSelected.definition.id,
            rejectionReasons: combatSelected.rejectionReasons.filter(
              (reason): reason is Exclude<typeof reason, 'no-window'> => reason !== 'no-window',
            ),
          }] : []),
        ],
      } : {}),
      ...(lockedThisUpdate
        && this.actionSnapshot.lockedTargetKind === 'fixed-anchor'
        && selected
        && selected.anchorId === this.actionSnapshot.lockedTargetId ? {
        lockTarget: {
          selection: { anchorId: selected.anchorId, score: selected.score },
          descriptorDigests: {
            target: selected.anchor.expectedDigest,
            landing: selected.anchor.landingDigest,
          },
        },
      } : lockedThisUpdate
        && this.actionSnapshot.lockedTargetKind === 'fixed-combat-socket'
        && combatSelected.eligible
        && combatSelected.targetId === this.actionSnapshot.lockedTargetId
        && combatSelected.score
        && combatSelected.targetId !== null ? {
          lockTarget: {
            selection: {
              anchorId: combatSelected.targetId,
              score: [
                combatSelected.score[0],
                combatSelected.score[1],
                -1,
                combatSelected.score[2],
              ],
              targetKind: 'fixed-combat-socket' as const,
            },
            descriptorDigests: {
              target: combatSelected.targetDigest ?? this.actionSnapshot.lockedTargetDigest ?? '',
              landing: null,
            },
          },
        } : {}),
      phases: phaseUpdates,
      ...(chunkSnapshot ? {
        chunkSnapshots: phases.flatMap((phase) => (
          phase === 'latch' || phase === 'landing'
            ? [{ phase, snapshot: chunkSnapshot }]
            : []
        )),
      } : {}),
      sweepSamples: {
        cable: this.actionSnapshot.cableSweepSamples,
        player: this.actionSnapshot.playerSweepSamples,
      },
      anchorIntegrity: liveEvidence.integrity,
    });

    const terminal = this.previousActionState !== 'Grounded'
      && this.actionSnapshot.state === 'Grounded';
    if (terminal) {
      this.finalizeActiveGrappleAttempt(
        nowMs,
        null,
        combatInterrupted ? 'combat-interrupt' : undefined,
      );
    }
  }

  private updateCombatEncounterReceipt(
    actionMilliseconds: number,
    encounterMilliseconds: number,
    evidence: Readonly<{
      targetQueryMilliseconds: readonly number[];
      grappleWorkRan: boolean;
      worldTimingSamples: readonly WorldViewRuntimeTimingSample[];
      collision: Readonly<{
        queries: number;
        corrections: number;
        milliseconds: number;
      }>;
    }>,
  ): void {
    const nowMs = performance.now();
    const aggro = this.combatEvents.find((event) => event.kind === 'encounter-aggro');
    const input = captureCombatInput(this.currentInput);
    const liveEvidence = this.getLiveEncounterEvidence();
    const worldStats = this.world.getStats();
    const residentIntegrity = captureCombatResidentIntegrity(
      liveEvidence,
      worldStats,
      this.world.getEncounterEvidenceRevision(),
    );
    const chunkSnapshot = this.captureGrappleChunkSnapshot();
    if (aggro && this.activeCombatReceiptId === null) {
      this.activeCombatReceiptId = this.combatReceipts.beginEncounter({
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs: nowMs,
        inputSource: input?.inputSource ?? this.lastActiveInputSource,
        edges: input?.edges ?? emptyCombatEdges(),
        encounter: {
          id: CINDER_ROAD_ENCOUNTER.id,
          digest: CINDER_ROAD_ENCOUNTER.digest,
          enemyId: CINDER_ROAD_ENCOUNTER.enemy.id,
          ownerChunk: CINDER_ROAD_ENCOUNTER.ownerChunk,
        },
        aggroEvent: aggro,
        playerPhase: this.actionSnapshot.state,
        enemyPhase: this.encounterSnapshot.enemy.phase,
        stateDigestBefore: this.currentCombatThreat.stateDigest,
        stateDigestAfter: this.encounterSnapshot.stateDigest,
        chunkSnapshot,
        residentIntegrity,
      });
      this.previousEnemyPhase = this.encounterSnapshot.enemy.phase;
      this.combatContinuityCursor = this.world.continuityFailures.length;
    }

    const id = this.activeCombatReceiptId;
    if (id === null) {
      this.updateCombatReloadEvidence(residentIntegrity, nowMs, evidence.worldTimingSamples);
      return;
    }
    const actionEvidence = deriveCombatReceiptActionEvidence(
      this.actionSnapshot.combatIntents,
      this.combatEvents,
      this.currentCombatThreat,
    );
    const inputHasEdge = input !== null && [
      input.edges.primary,
      input.edges.dodge,
      input.edges.grapple,
    ].some((edge) => edge.pressed || edge.released);
    const combatInterrupt = this.actionSnapshot.combatIntents.find(
      (intent) => intent.kind === 'grapple-interrupt',
    );
    const lockedCombatSocket = (
      this.actionSnapshot.lockedTargetKind === 'fixed-combat-socket'
      || combatInterrupt !== undefined
    ) ? this.currentCombatThreat.combatSocket : null;
    const defeated = this.combatEvents.some((event) => event.kind === 'enemy-defeated');
    const sampleResources = defeated || this.fixedUpdateIndex % 30 === 0;
    const perf = sampleResources ? this.perf.snapshot() : null;
    const continuityFailures = this.world.continuityFailures.slice(this.combatContinuityCursor);
    this.combatReceipts.updateEncounter(id, {
      fixedUpdate: this.fixedUpdateIndex,
      timestampMs: nowMs,
      ...(inputHasEdge && input ? { input } : {}),
      ...(this.actionSnapshot.state !== this.previousActionState
        ? { playerPhases: [this.actionSnapshot.state] }
        : {}),
      ...(this.encounterSnapshot.enemy.phase !== this.previousEnemyPhase
        ? { enemyPhases: [this.encounterSnapshot.enemy.phase] }
        : {}),
      intents: this.actionSnapshot.combatIntents,
      events: this.combatEvents.filter((event) => event.kind !== 'encounter-aggro'),
      attacks: actionEvidence.attacks,
      hits: actionEvidence.hits,
      ...(lockedCombatSocket ? { lockSocket: lockedCombatSocket } : {}),
      ...(combatInterrupt && lockedCombatSocket && this.activeGrappleAttemptId ? {
        grappleAttempts: [{
          grappleReceiptId: this.activeGrappleAttemptId,
          combatAttemptId: combatInterrupt.attemptId,
          socket: lockedCombatSocket,
        }],
      } : {}),
      ...(this.currentCombatThreat.stateDigest !== this.encounterSnapshot.stateDigest ? {
        stateTransitions: [{
          before: this.currentCombatThreat.stateDigest,
          after: this.encounterSnapshot.stateDigest,
        }],
      } : {}),
      ...(defeated ? {
        chunkSnapshots: [{ stage: 'defeat' as const, snapshot: chunkSnapshot }],
        residentIntegrity: [{ stage: 'defeat' as const, snapshot: residentIntegrity }],
        defeatStateDigest: this.encounterSnapshot.stateDigest,
      } : {}),
      timingSamples: [
        { name: 'actionUpdate', milliseconds: actionMilliseconds },
        ...(evidence.grappleWorkRan
          ? [{ name: 'grappleUpdate' as const, milliseconds: actionMilliseconds }]
          : []),
        { name: 'encounterUpdate', milliseconds: encounterMilliseconds },
        ...evidence.targetQueryMilliseconds.map((milliseconds) => ({
          name: 'targetQuery' as const,
          milliseconds,
        })),
        ...evidence.worldTimingSamples.map((sample) => ({
          name: sample.name,
          milliseconds: sample.milliseconds,
        })),
        ...(evidence.collision.milliseconds > 0
          ? [{ name: 'collision' as const, milliseconds: evidence.collision.milliseconds }]
          : []),
      ],
      ...(perf ? { resourceSamples: [{
        frame: {
          fps: perf.fps,
          p95Ms: perf.frameMs.p95,
          framesOver25Ms: perf.framesOver25Ms,
        },
        renderer: { ...perf.renderer },
        scene: {
          objects: perf.scene.objects,
          visibleInstances: perf.scene.usedInstances,
          liveMaterials: perf.scene.uniqueMaterials,
        },
        chunks: {
          active: worldStats.activeChunks,
          desired: worldStats.desiredChunks,
          resident: worldStats.residentChunks,
        },
        collision: {
          queries: evidence.collision.queries,
          corrections: evidence.collision.corrections,
          milliseconds: evidence.collision.milliseconds,
        },
      }] } : {}),
      continuityFailures,
    });
    this.combatContinuityCursor = this.world.continuityFailures.length;
    this.previousEnemyPhase = this.encounterSnapshot.enemy.phase;
    if (defeated) {
      this.combatReceipts.finalizeEncounter(id, {
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs: nowMs,
        outcome: 'defeated',
        finalStateDigest: this.encounterSnapshot.stateDigest,
      });
      this.activeCombatReceiptId = null;
      this.defeatedCombatReceiptId = id;
      this.combatReloadAwaitingResident = false;
      this.combatReloadEvidenceComplete = false;
    }
    this.updateCombatReloadEvidence(residentIntegrity, nowMs);
  }

  private updateCombatReloadEvidence(
    residentIntegrity: CombatReceiptResidentIntegritySnapshot,
    timestampMs: number,
    worldTimingSamples: readonly WorldViewRuntimeTimingSample[] = [],
  ): void {
    const receiptId = this.defeatedCombatReceiptId;
    const previous = this.lastCombatResidentIntegrity;
    const previousDigest = this.lastCombatStateDigest;
    if (
      receiptId !== null
      && !this.combatReloadEvidenceComplete
      && worldTimingSamples.length > 0
    ) {
      this.combatReceipts.recordPostOutcomeStreamTimings(receiptId, {
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs,
        timingSamples: worldTimingSamples,
      });
    }
    if (
      receiptId !== null
      && !this.combatReloadEvidenceComplete
      && !this.combatReloadAwaitingResident
      && previous?.ownerResident === true
      && residentIntegrity.ownerResident === false
      && previousDigest !== null
    ) {
      this.combatReceipts.recordReloadEvidence(receiptId, {
        stage: 'beforeUnload',
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs,
        stateDigest: previousDigest,
        residentIntegrity: previous,
      });
      this.combatReloadAwaitingResident = true;
    } else if (
      receiptId !== null
      && this.combatReloadAwaitingResident
      && residentIntegrity.ownerResident === true
    ) {
      this.combatReceipts.recordReloadEvidence(receiptId, {
        stage: 'afterReload',
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs,
        stateDigest: this.encounterSnapshot.stateDigest,
        residentIntegrity,
      });
      this.combatReloadAwaitingResident = false;
      this.combatReloadEvidenceComplete = true;
    }
    this.lastCombatResidentIntegrity = residentIntegrity;
    this.lastCombatStateDigest = this.encounterSnapshot.stateDigest;
  }

  private captureGrappleChunkSnapshot(): {
    active: string[];
    desired: string[];
    resident: string[];
  } {
    const stats = this.world.getStats();
    return {
      active: this.world.getActiveKeys(),
      desired: stats.desiredKeys,
      resident: stats.residentKeys,
    };
  }

  private finalizeActiveGrappleAttempt(
    timestampMs: number,
    interruptionReason: string | null = null,
    completionKind?: 'traversal' | 'combat-interrupt' | 'failure',
  ): void {
    const id = this.activeGrappleAttemptId;
    if (id === null) return;
    this.grappleReceipts.finalizeAttempt(id, {
      fixedUpdate: this.fixedUpdateIndex,
      timestampMs,
      finalPosition: { ...this.motor.position },
      failureReason: this.actionSnapshot.failureReason,
      interruptionReason,
      ...(completionKind ? { completionKind } : {}),
    });
    this.activeGrappleAttemptId = null;
  }

  private updatePerfPanel(renderDelta: number): void {
    if (!this.perfPanel) return;
    const metrics = this.perf.snapshot();
    const streaming = this.world.getStats();
    this.perfPanel.textContent = [
      'GROUNDED COMBAT COURT / LIVE',
      `fps       ${metrics.fps.toFixed(1)}`,
      `frame p95 ${metrics.frameMs.p95.toFixed(2)} ms`,
      `frame p99 ${metrics.frameMs.p99.toFixed(2)} ms`,
      `draws     ${metrics.renderer.calls}`,
      `triangles ${metrics.renderer.triangles.toLocaleString()}`,
      `objects   ${metrics.scene.objects}`,
      `chunks    ${streaming.activeChunks}/${streaming.residentChunks}`,
      `missing   ${streaming.missingVisibleChunks}`,
      `worker    ${streaming.lastWorkerBuildMs.toFixed(1)} ms`,
      `commit    ${streaming.lastCommitMs.toFixed(2)} ms`,
      `crossings ${this.crossedBoundaries}`,
      `chips     ${this.chips.activeCount}`,
      `anchors   ${this.anchorView.activeCount}`,
      `tether    ${this.tetherView.activeCount}`,
      `enemy     ${this.enemyView.activeCount} ${this.encounterSnapshot.enemy.phase}`,
      `health    ${this.actionSnapshot.health}/${this.actionSnapshot.maxHealth}`,
      `render dt ${(renderDelta * 1000).toFixed(2)} ms`,
    ].join('\n');
  }

  private getTextState(): ArdentTextState {
    const chunk = worldToChunk(Math.floor(this.motor.position.x), Math.floor(this.motor.position.z));
    const active = new Set(this.world.getActiveKeys());
    const grapplePresentation = resolveGrapplePresentationTruth(this.actionSnapshot.state);
    const grappleFrame = this.grapplePresentationFrames.resolve(
      this.actionSnapshot,
      this.combatInterruptLatchTarget,
      this.combatInterruptLatchUpdates,
    );
    const dynamicSelection = grapplePresentation === 'dynamic'
      ? this.actionSnapshot.selection.selected
      : null;
    const presentedTarget = grappleFrame.target;
    const actionableTarget = grappleFrame.actionableTarget;
    const presentedAnchorId = presentedTarget?.kind === 'fixed-anchor'
      ? presentedTarget.id
      : null;
    const presentedSocket = presentedTarget?.socket ?? null;
    const presentedLanding = presentedTarget?.landing ?? null;
    const presentedDistance = presentedTarget === null
      ? null
      : presentedTarget.kind === 'fixed-combat-socket'
        ? (
            actionableTarget?.kind === 'fixed-combat-socket'
            && actionableTarget.id === presentedTarget.id
              ? this.actionSnapshot.combatSelection.diagnostics?.horizontalDistance
              : null
          )
          ?? Math.hypot(
            presentedTarget.socket.x - this.motor.position.x,
            presentedTarget.socket.z - this.motor.position.z,
          )
        : dynamicSelection?.distance
          ?? Math.hypot(
            presentedTarget.socket.x - this.motor.position.x,
            presentedTarget.socket.z - this.motor.position.z,
          );
    const playerAttackHitVolume = (
      this.actionSnapshot.state === 'AttackActive'
      && this.actionSnapshot.attackLockedFacing !== null
    ) ? createPlayerStrikeHitVolume(
        this.motor.position,
        this.actionSnapshot.attackLockedFacing,
      )
      : null;
    const enemyAttackHitVolume = this.combatPresentation.enemyAttackHitVolume;
    const wardWindow = this.combatPresentation.wardWindow;
    const actionableCombatSocket = actionableTarget?.kind === 'fixed-combat-socket'
      ? actionableTarget
      : null;
    const cameraOffsets = this.camera.getPresentationOffsets();
    return {
      mode: this.mode,
      coordinateSystem: 'right-handed; +X east, +Y up, +Z south; chunks are 12x12 cells',
      player: {
        worldX: round(this.motor.position.x),
        worldY: round(this.motor.position.y),
        worldZ: round(this.motor.position.z),
        velocityX: round(this.motor.velocity.x),
        velocityZ: round(this.motor.velocity.z),
        chunkX: chunk.x,
        chunkZ: chunk.z,
        health: this.actionSnapshot.health,
        maxHealth: this.actionSnapshot.maxHealth,
      },
      presentation: {
        fixedUpdate: this.fixedUpdateIndex,
        renderFrame: this.frameCounter,
        alpha: roundFine(this.lastRenderAlpha),
        authority: 'shared-player-camera-alpha',
        player: {
          previous: precisePoint(this.motor.previousPosition),
          current: precisePoint(this.motor.position),
          rendered: precisePoint(this.interpolatedPosition),
          ndc: { x: roundFine(this.playerNdc.x), y: roundFine(this.playerNdc.y) },
        },
        camera: {
          previousOffset: precisePoint(cameraOffsets.previous),
          currentOffset: precisePoint(cameraOffsets.current),
          presentedOffset: precisePoint(cameraOffsets.presented),
          renderedFocus: precisePoint(this.camera.focus),
          yawOffsetDegrees: {
            previous: roundFine(cameraOffsets.yawOffsetDegrees.previous),
            current: roundFine(cameraOffsets.yawOffsetDegrees.current),
            presented: roundFine(cameraOffsets.yawOffsetDegrees.presented),
          },
        },
      },
      action: {
        state: this.actionSnapshot.state,
        grounded: this.actionSnapshot.state !== 'Falling'
          && !(this.actionSnapshot.state === 'Recovering' && !this.actionSnapshot.combatRecoveryActive),
        facing: { x: round(this.actionSnapshot.facing.x), z: round(this.actionSnapshot.facing.z) },
        aim: { x: round(this.actionSnapshot.grappleAimWorld.x), z: round(this.actionSnapshot.grappleAimWorld.z) },
        input: { ...this.currentInput.grapple },
        primaryInput: { ...this.currentInput.primary },
        dodgeInput: { ...this.currentInput.dodge },
        source: this.currentInput.source,
        selectedAnchorId: presentedAnchorId,
        selectedTargetKind: presentedTarget?.kind ?? null,
        selectedTargetId: presentedTarget?.id ?? null,
        selectedTargetDigest: presentedTarget?.digest ?? null,
        selectedSocket: presentedSocket ? { ...presentedSocket } : null,
        selectedLanding: presentedLanding ? { ...presentedLanding } : null,
        distance: presentedDistance === null ? null : round(presentedDistance),
        eligible: presentedTarget !== null
          && actionableTarget !== null
          && actionableTarget.kind === presentedTarget.kind
          && actionableTarget.id === presentedTarget.id,
        lockedTargetId: grapplePresentation === 'locked'
          ? this.actionSnapshot.lockedTargetId
          : null,
        lockedTargetKind: grapplePresentation === 'locked'
          ? this.actionSnapshot.lockedTargetKind
          : null,
        lockedTargetDigest: grapplePresentation === 'locked'
          ? this.actionSnapshot.lockedTargetDigest
          : null,
        pullProgress: round(this.actionSnapshot.pullProgress),
        cableProgress: round(this.actionSnapshot.cableProgress),
        combatPhaseUpdate: this.actionSnapshot.combatPhaseUpdate,
        tetherPhase: grappleFrame.tetherPhase,
        latestFailure: this.actionSnapshot.failureReason,
        safeRecoveryPoint: { ...this.actionSnapshot.safeRecoveryPoint },
        nearbyEligibleAnchorIds: grapplePresentation === 'dynamic'
          && this.combatInterruptLatchUpdates === 0
          && presentedTarget?.kind !== 'fixed-combat-socket'
          ? this.actionSnapshot.selection.evaluations
            .filter((evaluation) => evaluation.eligible)
            .map((evaluation) => evaluation.anchorId)
          : [],
      },
      combat: {
        resident: this.getLiveEncounterEvidence().definition !== null,
        encounterId: this.encounterSnapshot.encounterId,
        enemyId: this.combatPresentation.enemy.id,
        phase: this.combatPresentation.enemy.phase,
        phaseUpdate: this.combatPresentation.enemy.phaseUpdate,
        enemyPosition: { ...this.combatPresentation.enemy.position },
        enemyFacing: { ...this.combatPresentation.enemy.facing },
        enemyHealth: this.combatPresentation.enemy.health,
        enemyMaxHealth: this.combatPresentation.enemy.maxHealth,
        enemyDefeated: this.combatPresentation.enemy.defeated,
        enemyAttackSequenceId: this.combatPresentation.enemy.attackSequenceId,
        playerAttackSequenceId: this.actionSnapshot.attackSequenceId,
        playerAttackStepIndex: this.actionSnapshot.attackStepIndex,
        playerAttackChainQueued: this.actionSnapshot.attackChainQueued,
        dodgeInvulnerable: this.actionSnapshot.dodgeInvulnerable,
        playerAttackHitVolume,
        enemyAttackHitVolume,
        wardWindow,
        socketEligible: actionableCombatSocket !== null,
        socketId: actionableCombatSocket?.id ?? null,
        socketDigest: actionableCombatSocket?.digest ?? null,
        hitstopRemainingUpdates: this.encounterSnapshot.hitstopRemainingUpdates,
        persistenceStatus: this.encounterSnapshot.persistence.status,
        stateDigest: this.encounterSnapshot.stateDigest,
        lastEvent: this.lastCombatEvent,
      },
      world: {
        seed: stableSeedNumber(DEFAULT_WORLD_SEED),
        activeChunks: [...active],
        queuedChunks: this.world.getQueuedKeys(),
        crossedBoundaries: this.crossedBoundaries,
        landmarks: LANDMARKS.map((landmark) => ({
          id: landmark.id,
          name: landmark.title,
          worldX: landmark.anchor.x,
          worldZ: landmark.anchor.z,
          loaded: active.has(chunkKey(worldToChunk(landmark.anchor.x, landmark.anchor.z))),
        })),
        continuityFailures: [...this.world.continuityFailures],
      },
      performance: this.perf.snapshot(),
    };
  }

  private toTransitionPlayer(position: Readonly<Vector3>): TransitionPlayerState {
    const chunk = worldToChunk(Math.floor(position.x), Math.floor(position.z));
    return {
      worldX: round(position.x),
      worldY: round(position.y),
      worldZ: round(position.z),
      chunkX: chunk.x,
      chunkZ: chunk.z,
    };
  }

  private teleport(worldX: number, worldZ: number): void {
    this.finalizeActiveGrappleAttempt(performance.now(), 'debug-teleport');
    const height = this.terrainProbe.getHeight(worldX, worldZ);
    this.action.reset({ x: worldX, y: height, z: worldZ });
    this.actionSnapshot = this.action.snapshot();
    const teleportedPlayer = this.toTransitionPlayer(this.motor.position);
    this.world.cancelActiveTransition('debug-teleport', teleportedPlayer);
    this.lastChunkKey = chunkKey({ x: teleportedPlayer.chunkX, z: teleportedPlayer.chunkZ });
    this.camera.snap(this.resolveCameraAnchor(), this.motor.position);
    this.world.update(worldX, worldZ);
  }

  /**
   * Frame the nearest authored destination with the player when it is close
   * enough to matter. This is composition only: world and player coordinates
   * remain untouched and the camera never snaps between landmarks.
   */
  private resolveCameraAnchor(): Vector3 {
    this.cameraAnchor.copy(this.motor.position);
    const nearbyRoute = {
      pads: RETRIEVAL_SPAN.pads.map((pad) => ({ id: pad.id, position: pad.landing })),
      anchors: RETRIEVAL_SPAN.anchors.map((anchor) => ({
        id: anchor.id,
        socket: anchor.socket,
        landing: anchor.landing,
      })),
    };
    const presentedTarget = this.grapplePresentationFrames.resolve(
      this.actionSnapshot,
      this.combatInterruptLatchTarget,
      this.combatInterruptLatchUpdates,
    ).target;
    const cameraComposed = resolveGrappleCameraAnchor({
      state: this.actionSnapshot.state.toLowerCase() as Lowercase<PlayerActionState>,
      player: this.motor.position,
      socket: presentedTarget?.socket,
      landing: presentedTarget?.kind === 'fixed-combat-socket'
        ? presentedTarget.socket
        : presentedTarget?.landing ?? undefined,
      recovery: this.actionSnapshot.safeRecoveryPoint,
      nearbyRoute,
    });
    const combatCamera = resolveCombatCameraAnchor({
      player: this.motor.position,
      active: this.getLiveEncounterEvidence().definition !== null
        && this.combatPresentation.enemy.phase !== 'Dormant'
        && this.combatPresentation.enemy.phase !== 'Defeated',
      impactDirection: this.outgoingCombatCameraImpulseUpdates > 0
        ? this.outgoingCombatCameraDirection
        : this.actionSnapshot.hitstunSourceId
          ? this.actionSnapshot.facing
          : null,
      impactAmount: this.outgoingCombatCameraImpulseUpdates > 0
        ? this.outgoingCombatCameraImpulseUpdates / ENEMY_DAMAGED_CAMERA_IMPULSE_UPDATES
        : this.actionSnapshot.state === 'Hitstun' ? 1 : 0,
      reducedMotion: this.accessibility.reduceCameraMotion,
    });
    // The active combat court owns composition even while a legal ward cable
    // is Seeking/Firing. Target/tether presentation still uses the same ward
    // truth; only the route-oriented grapple camera yields here.
    if (combatCamera) {
      return this.cameraAnchor.set(combatCamera.x, combatCamera.y, combatCamera.z);
    }
    if (this.actionSnapshot.state !== 'Grounded') {
      return this.cameraAnchor.set(cameraComposed.x, cameraComposed.y, cameraComposed.z);
    }
    const groundedRoute = resolveGroundedRouteCameraAnchor(this.motor.position, nearbyRoute);
    if (groundedRoute) {
      return this.cameraAnchor.set(groundedRoute.x, groundedRoute.y, groundedRoute.z);
    }
    let nearest = LANDMARKS[0];
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const landmark of LANDMARKS) {
      if (landmark.prominence !== 'major') continue;
      const distance = Math.hypot(
        landmark.anchor.x - this.motor.position.x,
        landmark.anchor.z - this.motor.position.z,
      );
      if (distance < nearestDistance) {
        nearest = landmark;
        nearestDistance = distance;
      }
    }
    if (!nearest) return this.cameraAnchor;
    const maxAuthoredDy = Math.max(...nearest.blocks.map((block) => block.dy));
    this.cameraAnchor.y += resolveTallLandmarkCameraLift(maxAuthoredDy, nearestDistance);
    const landmarkAnchor = resolveMajorLandmarkCameraAnchor(
      this.cameraAnchor,
      nearest.anchor,
    );
    this.cameraAnchor.x = landmarkAnchor.x;
    this.cameraAnchor.z = landmarkAnchor.z;
    return this.cameraAnchor;
  }

  private hasActiveCombatCameraOwnership(): boolean {
    return this.getLiveEncounterEvidence().definition !== null
      && this.combatPresentation.enemy.phase !== 'Dormant'
      && this.combatPresentation.enemy.phase !== 'Defeated';
  }

  private async runTraversal(): Promise<Record<string, unknown>> {
    this.startPlaying();
    this.perf.reset();
    const before = this.getTextState();
    await holdKey('KeyA', 5_000);
    await holdKey('KeyW', 5_000);
    await holdKey('KeyD', 5_000);
    await holdKey('KeyS', 5_000);
    const after = this.getTextState();
    return {
      before,
      after,
      metrics: this.perf.snapshot(),
      streaming: this.world.getStats(),
      transitions: this.world.getTransitionLedger(),
    };
  }

  private readonly resize = (): void => {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.resize(window.innerWidth, window.innerHeight);
  };

  private async toggleFullscreen(): Promise<void> {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await this.shell.requestFullscreen();
  }
}

function createShellMarkup(showPerf: boolean, accessibility: AccessibilitySettings): string {
  return `
    <div class="intro" data-state="visible">
      <div class="intro-card">
        <p class="eyebrow">The Unanswered Court · Slice 2B</p>
        <h1>Ardent<br />Isle</h1>
        <p class="intro-copy">The coast remembers two monuments. Nobody agrees which one was built first.</p>
        <button class="enter-button" id="enter-btn" type="button" disabled>Sounding the coast…</button>
        <p class="controls-copy">WASD / arrows to move · J to strike · K to dodge · Hold Space to retrieve · F for fullscreen</p>
        <details class="accessibility-panel">
          <summary>Access</summary>
          <div class="accessibility-options" role="group" aria-label="Accessibility options">
            <label><input id="toggle-grapple" type="checkbox" ${accessibility.grappleMode === 'toggle' ? 'checked' : ''} /> Toggle retrieval</label>
            <label><input id="reduce-camera-motion" type="checkbox" ${accessibility.reduceCameraMotion ? 'checked' : ''} /> Reduce camera motion</label>
            <label><input id="mute-audio" type="checkbox" ${accessibility.muted ? 'checked' : ''} /> Mute</label>
          </div>
        </details>
      </div>
    </div>
    <div class="hud" data-visible="false" aria-live="polite">
      <div class="location">
        <span class="location-label">Ardent Isle</span>
        <span class="location-name">The Unlit Road</span>
      </div>
      <span class="world-mark">Grounded combat proof · one watcher</span>
      <span class="grapple-prompt" data-state="hidden">Hold Space / R2 to retrieve</span>
    </div>
    ${showPerf ? '<pre class="perf-panel" aria-label="Performance metrics"></pre>' : ''}
  `;
}

function requireElement<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required element: ${selector}`);
  return element;
}

function restoreWorldState(): WorldStateStore {
  try {
    const serialized = localStorage.getItem(STATE_STORAGE_KEY);
    return serialized ? WorldStateStore.fromSnapshot(JSON.parse(serialized)) : new WorldStateStore();
  } catch {
    return new WorldStateStore();
  }
}

function persistWorldState(store: WorldStateStore): void {
  try {
    localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(store.snapshot()));
  } catch {
    // Storage is optional; scene-independent in-memory state remains authoritative.
  }
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function roundFine(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function precisePoint(value: Readonly<{ x: number; y: number; z: number }>): {
  x: number;
  y: number;
  z: number;
} {
  return { x: roundFine(value.x), y: roundFine(value.y), z: roundFine(value.z) };
}

function stableSeedNumber(seed: string | number): number {
  if (typeof seed === 'number') return seed;
  let value = 0;
  for (let index = 0; index < seed.length; index += 1) value = Math.imul(value ^ seed.charCodeAt(index), 16777619);
  return value >>> 0;
}

function idleInputSnapshot(): PlayerInputSnapshot {
  return Object.freeze({
    move: Object.freeze({ screenX: 0, screenY: 0, active: false }),
    grappleAimWorld: Object.freeze({ x: 0, z: 0, active: false }),
    grapple: Object.freeze({ held: false, pressed: false, released: false, forcedRelease: 'none' }),
    primary: Object.freeze({ held: false, pressed: false, released: false }),
    dodge: Object.freeze({ held: false, pressed: false, released: false }),
    source: 'none',
    gamepadConnected: false,
  });
}

function emptyCombatEdges() {
  const button = Object.freeze({ held: false, pressed: false, released: false });
  return Object.freeze({ primary: button, dodge: button, grapple: button });
}

async function holdKey(code: string, milliseconds: number): Promise<void> {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  await new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
}

function getBrowserStorage(): AccessibilityStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function prefersReducedCameraMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
