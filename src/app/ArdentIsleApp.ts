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
  ArchiveLoopView,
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
  ARCHIVE_THRESHOLD_DEFINITION,
  FIRST_NIGHT_DEFINITION,
  WARD_EMBER_DEFINITION,
  LANDMARKS,
  RETRIEVAL_SPAN,
  WorldStateStore,
  chunkKey,
  containsPointInArchiveThreshold,
  createTraversalWorldAdapter,
  getGroundingBeaconPositionForCell,
  sampleVoxel,
  sampleWorldCell,
  worldToChunk,
} from '../world/index.ts';
import { hashString } from '../world/hash.ts';
import {
  resolveGrappleCameraAnchor,
  resolveGroundedRouteCameraAnchor,
} from '../camera/GrappleCameraComposition.ts';
import {
  CINDER_COURT_CAMERA,
  ENEMY_DAMAGED_CAMERA_IMPULSE_UPDATES,
  FIRST_NIGHT_CAMERA,
  hasCombatCameraOwnership,
  resolveCombatCameraAnchor,
  resolveEnemyDamagedCameraImpulse,
} from '../camera/CombatCameraComposition.ts';
import { resolveMajorLandmarkCameraAnchor } from '../camera/LandmarkCameraComposition.ts';
import {
  createPlayerStrikeHitVolume,
  Slice3EncounterCoordinator,
  type CombatEvent,
  type CombatThreatSnapshot,
  type EnemyPhase,
  type GroundedEncounterDefinition,
  type GroundedEncounterSnapshot,
  type Slice3EncounterKind,
  type Slice3EncounterLifecycle,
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
import {
  loadArchiveFirstNightPersistentState,
  writeArchiveFirstNightPersistentState,
  type ArchiveFirstNightLoadResult,
  type ArchiveFirstNightPersistentState,
} from './ArchiveFirstNightPersistence.ts';
import {
  ArchiveFirstNightController,
  CLEAN_ARCHIVE_FIRST_NIGHT_STATE,
  type ArchiveFirstNightEvent,
  type ArchiveFirstNightSnapshot,
  type ArchiveFirstNightState,
  type ArchiveFirstNightWorldQueries,
  type ArchiveInteractionPlan,
  type ArchiveResidentFactEvidence,
  type HigherPriorityAction,
  type InteractionBufferClearReason,
} from '../archive/ArchiveFirstNightController.ts';
import {
  inspectResidentArchiveFirstNightDefinition,
  type LiveArchiveFirstNightEvidence,
} from './ArchiveFirstNightResidentEvidence.ts';
import { resolveCyclePresentation } from './CyclePresentation.ts';
import { ArchiveOwnerReloadTracker } from './ArchiveOwnerReloadTracker.ts';
import {
  FIRST_NIGHT_PULSE_CHIP_COUNTS,
  resolveCombatChipActiveLimit,
} from './CombatChipPresentationBudget.ts';
import {
  ArchiveLoopReceiptLedger,
  resolveArchiveReceiptRenderedAtMs,
} from '../perf/ArchiveLoopReceiptLedger.ts';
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
  private readonly archiveReceipts = new ArchiveLoopReceiptLedger(createArchivePageSessionId());
  private readonly archiveOwnerReloadTracker = new ArchiveOwnerReloadTracker();
  private readonly grappleEvidenceCache = new GrappleResidentEvidenceCache();
  private readonly encounterEvidenceCache = new EncounterResidentEvidenceCache();
  private readonly firstNightEncounterEvidenceCache = new EncounterResidentEvidenceCache();
  private readonly grapplePresentationFrames = new GrapplePresentationFrameCache();
  private readonly voxelOccupancy = new ImmutableVoxelOccupancyCache(
    (x, y, z) => sampleVoxel(DEFAULT_WORLD_SEED, x, y, z)?.solid ?? false,
  );
  private readonly player: PlayerView;
  private readonly chips: VoxelChipPool;
  private readonly anchorView: GrappleAnchorView;
  private readonly tetherView: GrappleTetherView;
  private readonly enemyView: GroundedEnemyView;
  private readonly archiveView: ArchiveLoopView;
  private readonly grappleAudio = new GrappleAudio();
  private readonly encounterCoordinator: Slice3EncounterCoordinator;
  private readonly archiveController: ArchiveFirstNightController;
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
  private currentEncounterKind: Slice3EncounterKind | null = null;
  private currentEncounterDefinition: GroundedEncounterDefinition | null = null;
  private currentEncounterResident = false;
  private encounterLifecycle: Slice3EncounterLifecycle = 'cinder';
  private archiveSnapshot!: ArchiveFirstNightSnapshot;
  private archiveEvents: readonly ArchiveFirstNightEvent[] = Object.freeze([]);
  private currentArchivePlan: ArchiveInteractionPlan | null = null;
  private readonly archivePersistenceLoad: ArchiveFirstNightLoadResult;
  private lastArchiveEvent: ArchiveFirstNightEvent | null = null;
  private archiveFactEvidence: Readonly<{
    wardEmber: LiveArchiveFirstNightEvidence;
    archiveThreshold: LiveArchiveFirstNightEvidence;
    firstNight: LiveArchiveFirstNightEvidence;
    revision: number;
  }> | null = null;
  private archivePulsePresentationUpdates = 0;
  private archiveBackdropEmissiveScale = 1;
  private archiveReturnBoundaryRecorded = false;
  private archiveContinuityCursor = 0;
  private previousEnemyPhase: EnemyPhase = 'Dormant';
  private activeCombatReceiptId: string | null = null;
  private activeCombatDefinition: GroundedEncounterDefinition | null = null;
  private defeatedCombatReceiptId: string | null = null;
  private defeatedCombatDefinition: GroundedEncounterDefinition | null = null;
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
    this.archivePersistenceLoad = loadArchiveFirstNightPersistentState(this.stateStore);
    const archiveInitialState = this.archivePersistenceLoad.state === null
      ? CLEAN_ARCHIVE_FIRST_NIGHT_STATE
      : archiveControllerState(this.archivePersistenceLoad.state);
    this.archiveController = new ArchiveFirstNightController(archiveInitialState);
    this.archiveSnapshot = this.archiveController.snapshot();
    if (this.archivePersistenceLoad.status === 'migrated') persistWorldState(this.stateStore);
    const cinderPersistence = readEncounterPersistentState(this.stateStore, CINDER_ROAD_ENCOUNTER);
    const firstNightPersistence = readEncounterPersistentState(this.stateStore, FIRST_NIGHT_DEFINITION);
    this.encounterCoordinator = new Slice3EncounterCoordinator({
      cinderPersistence,
      firstNightPersistence,
      archiveState: this.archivePersistenceLoad.status === 'quarantined'
        ? null
        : archivePersistentState(this.archiveSnapshot),
    });
    this.encounterLifecycle = this.encounterCoordinator.snapshot().lifecycle;
    const encounterSeed = this.encounterCoordinator.presentationSeed();
    this.encounterSnapshot = encounterSeed.snapshot;
    this.currentCombatThreat = threatFromEncounterSnapshot(
      encounterSeed.snapshot,
      0,
      false,
    );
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
    this.archiveView = new ArchiveLoopView(this.materials.voxel);
    this.scene.add(this.archiveView.object);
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
    window.addEventListener('pagehide', this.onPageHide);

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
          archive: this.archiveReceipts.getLedger(),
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
    if (this.archivePersistenceLoad.status === 'quarantined') {
      this.mode = 'error';
      this.enterButton.disabled = true;
      this.enterButton.textContent = 'Archive state quarantined — clear this save to restart';
      return;
    }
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
    window.removeEventListener('pagehide', this.onPageHide);
    this.world.dispose();
    this.player.dispose();
    this.chips.dispose();
    this.anchorView.dispose();
    this.tetherView.dispose();
    this.enemyView.dispose();
    this.archiveView.dispose();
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
    this.world.setPrewarmSuspended(this.chips.activeCount > 0);
    this.world.update(this.motor.position.x, this.motor.position.z);
    const worldTimingSamples = this.world.consumeRuntimeTimingSamples();
    if (this.world.readyForPlay) {
      if (this.archivePersistenceLoad.status === 'quarantined') {
        this.mode = 'error';
        this.enterButton.disabled = true;
        this.enterButton.textContent = 'Archive state quarantined — clear this save to restart';
      } else {
        this.enterButton.disabled = false;
        this.enterButton.textContent = 'Enter the isle';
        if (this.wantsToPlay && this.mode !== 'exploring') this.startPlaying();
      }
    }

    if (this.mode === 'exploring') {
      let shouldPersistWorldState = false;
      this.currentInput = this.input.sample();
      if (
        this.currentInput.source !== 'none'
        && this.currentInput.source !== this.lastActiveInputSource
      ) {
        this.lastActiveInputSource = this.currentInput.source;
        this.updateAccessibilityCopy();
      }
      const cinderEvidence = this.getLiveEncounterEvidence(CINDER_ROAD_ENCOUNTER);
      const firstNightEvidence = this.getLiveEncounterEvidence(FIRST_NIGHT_DEFINITION);
      const encounterPlanStartedAt = performance.now();
      const encounterPlan = this.encounterCoordinator.plan({
        fixedUpdate: this.fixedUpdateIndex,
        archiveState: archivePersistentState(this.archiveSnapshot),
        playerPosition: this.motor.position,
        playerActionState: this.actionSnapshot.state,
        lockedGrappleTargetId: this.actionSnapshot.lockedTargetId,
        cinderEvidence: cinderEvidence.definition,
        firstNightEvidence: firstNightEvidence.definition,
      });
      const encounterPlanMilliseconds = performance.now() - encounterPlanStartedAt;
      const archiveWorld = this.createArchiveWorldQueries();
      const inputClearReason = this.input.consumeInteractionBufferClearReason();
      const archiveClearReason: InteractionBufferClearReason | null = document.hidden
        ? 'page-suspended'
        : inputClearReason;
      const archiveActivityBeforePlan = this.perf.getActivityTotals();
      const archivePlanStartedAt = performance.now();
      this.currentArchivePlan = this.archiveController.plan({
        fixedUpdate: this.fixedUpdateIndex,
        interact: this.currentInput.interact,
        inputSource: this.currentInput.source,
        playerPosition: this.motor.position,
        world: archiveWorld,
        clearBuffer: archiveClearReason,
      });
      const interactionQueryMilliseconds = performance.now() - archivePlanStartedAt;
      const archivePulseStartedAt = performance.now();
      const groundingPulse = this.archiveController.planGroundingPulse({
        fixedUpdate: this.fixedUpdateIndex,
        threat: encounterPlan.actionFrame.kind === 'inert'
          ? null
          : encounterPlan.actionFrame.threat,
      });
      const archivePulseMilliseconds = performance.now() - archivePulseStartedAt;
      const archiveActivityAfterPlan = this.perf.getActivityTotals();
      const actionStateBeforeUpdate = this.actionSnapshot.state;
      const activityBefore = this.perf.getActivityTotals();
      this.currentTargetQueryMilliseconds.length = 0;
      const actionStartedAt = performance.now();
      this.actionSnapshot = this.action.update(
        this.currentInput,
        fixedSeconds,
        encounterPlan.actionFrame,
      );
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
      const encounterStep = this.encounterCoordinator.commit({
        plan: encounterPlan,
        playerPosition: this.motor.position,
        intents: this.actionSnapshot.combatIntents,
        groundingPulse,
      });
      const encounterCommitMilliseconds = performance.now() - encounterCommitStartedAt;
      const encounterMilliseconds = encounterPlanMilliseconds + encounterCommitMilliseconds;
      this.perf.record('encounterUpdate', encounterMilliseconds);
      const activityAfter = this.perf.getActivityTotals();
      this.combatEvents = encounterStep.events;
      this.encounterLifecycle = encounterStep.lifecycle;
      this.currentEncounterKind = encounterStep.presentation?.kind ?? null;
      this.currentEncounterDefinition = encounterStep.presentation?.definition ?? null;
      this.currentEncounterResident = this.currentEncounterKind === 'cinder'
        ? cinderEvidence.definition !== null
        : this.currentEncounterKind === 'first-night'
          ? firstNightEvidence.definition !== null
          : false;
      if (encounterStep.presentation !== null) {
        this.encounterSnapshot = encounterStep.presentation.snapshot;
        this.currentCombatThreat = encounterPlan.actionFrame.kind === 'encounter'
          ? encounterPlan.actionFrame.threat
          : threatFromEncounterSnapshot(
              encounterStep.presentation.snapshot,
              this.fixedUpdateIndex,
              this.currentEncounterResident,
            );
        this.combatPresentation = resolveCombatPresentationFrame(
          this.currentCombatThreat,
          this.encounterSnapshot,
          this.combatEvents,
        );
      }
      this.lastCombatEvent = encounterStep.events.at(-1) ?? this.lastCombatEvent;
      if (encounterStep.terminalPersistentState !== null) {
        writeEncounterPersistentState(this.stateStore, encounterStep.terminalPersistentState);
        shouldPersistWorldState = true;
      }
      const encounterTruth = this.encounterCoordinator.snapshot();
      const archiveActivityBeforeCommit = this.perf.getActivityTotals();
      const archiveCommitStartedAt = performance.now();
      const archiveStep = this.archiveController.commit({
        plan: this.currentArchivePlan,
        postPlayerPosition: this.motor.position,
        action: {
          beforeState: actionStateBeforeUpdate,
          afterState: this.actionSnapshot.state,
          startedAction: resolveHigherPriorityAction(
            this.currentInput,
            actionStateBeforeUpdate,
            this.actionSnapshot.state,
          ),
          lockedGrappleTargetId: this.actionSnapshot.lockedTargetId,
        },
        cycle: {
          playableExploration: true,
          inputEnabled: true,
          visibleTerrainComplete: this.world.readyForPlay,
          pageSuspended: document.hidden,
        },
        outcomes: {
          cinder: {
            id: CINDER_ROAD_ENCOUNTER.id,
            digest: CINDER_ROAD_ENCOUNTER.digest,
            state: encounterTruth.cinderTerminalPersistence === null ? 'pending' : 'defeated',
            durable: encounterTruth.cinderTerminalPersistence !== null,
          },
          firstNight: {
            id: FIRST_NIGHT_DEFINITION.id,
            digest: FIRST_NIGHT_DEFINITION.digest,
            state: encounterTruth.firstNightTerminalPersistence === null ? 'pending' : 'defeated',
            durable: encounterTruth.firstNightTerminalPersistence !== null,
          },
        },
        world: archiveWorld,
      });
      const archiveCommitMilliseconds = performance.now() - archiveCommitStartedAt;
      const archiveLoopMilliseconds = interactionQueryMilliseconds
        + archivePulseMilliseconds
        + archiveCommitMilliseconds;
      this.perf.record('interactionQuery', interactionQueryMilliseconds);
      this.perf.record('archiveLoopUpdate', archiveLoopMilliseconds);
      const archiveActivityAfterCommit = this.perf.getActivityTotals();
      this.archiveSnapshot = archiveStep.snapshot;
      this.archiveEvents = archiveStep.events;
      this.lastArchiveEvent = archiveStep.events.at(-1) ?? this.lastArchiveEvent;
      if (this.archivePersistenceLoad.status !== 'quarantined') {
        writeArchiveFirstNightPersistentState(
          this.stateStore,
          archivePersistentState(this.archiveSnapshot),
        );
        if (archiveStep.events.some(isDurableArchiveEvent)) shouldPersistWorldState = true;
      }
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
        shouldPersistWorldState = true;
      }
      const persistenceIssue = shouldPersistWorldState
        ? persistWorldState(this.stateStore)
        : null;
      const archiveReceiptStatusBeforePresentation = this.archiveReceipts.getStatus();
      this.updateArchivePresentationEvents();
      const archiveReceiptOpenedThisUpdate = archiveReceiptStatusBeforePresentation === 'idle'
        && this.archiveReceipts.getStatus() !== 'idle';
      this.updateArchiveLoopReceiptMeasurements({
        openedThisUpdate: archiveReceiptOpenedThisUpdate,
        interactionQueryMilliseconds,
        archiveLoopMilliseconds,
        encounterMilliseconds,
        worldTimingSamples,
        collision: {
          queries: (
            archiveActivityAfterPlan.collisionQueries - archiveActivityBeforePlan.collisionQueries
          ) + (
            archiveActivityAfterCommit.collisionQueries - archiveActivityBeforeCommit.collisionQueries
          ),
          corrections: (
            archiveActivityAfterPlan.collisionCorrections - archiveActivityBeforePlan.collisionCorrections
          ) + (
            archiveActivityAfterCommit.collisionCorrections - archiveActivityBeforeCommit.collisionCorrections
          ),
          milliseconds: (
            archiveActivityAfterPlan.collisionMilliseconds - archiveActivityBeforePlan.collisionMilliseconds
          ) + (
            archiveActivityAfterCommit.collisionMilliseconds - archiveActivityBeforeCommit.collisionMilliseconds
          ),
        },
        persistenceIssue,
      });
      this.updateCombatEncounterReceipt(
        encounterStep.selectedDefinition,
        actionMilliseconds,
        encounterMilliseconds,
        {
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
      combatActive: this.currentEncounterResident && this.encounterSnapshot.active,
    });
    this.chips.update(fixedSeconds);
    this.world.setPrewarmSuspended(this.chips.activeCount > 0);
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
    if (this.currentEncounterResident && this.currentEncounterDefinition !== null) {
      // The same pre-commit ward fact drove target selection this update. Use
      // it for the enemy ward too, so Telegraph 6/35 never presents a target
      // one update earlier or later than action/tether truth.
      this.enemyView.update(
        this.encounterSnapshot,
        this.combatPresentation.combatSocket,
        this.combatPresentation.enemy,
        this.enemyDamageReadabilityUpdates,
        this.currentEncounterKind === 'first-night' ? 'ash-prowler' : 'watcher',
      );
    } else {
      this.enemyView.clear();
    }
    this.updateArchivePresentation();
    this.backdrop.update(this.elapsedSeconds, this.archiveBackdropEmissiveScale);
    const cameraAnchor = this.resolveCameraAnchor();
    const combatCameraActive = this.hasActiveCombatCameraOwnership();
    this.camera.update(
      cameraAnchor,
      this.motor.position,
      this.motor.velocity,
      fixedSeconds,
      combatCameraActive || this.actionSnapshot.state !== 'Grounded' ? 'damped' : 'direct',
      combatCameraActive
        ? this.currentEncounterKind === 'first-night'
          ? FIRST_NIGHT_CAMERA.yawOffsetDegrees
          : CINDER_COURT_CAMERA.yawOffsetDegrees
        : 0,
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
    this.updateArchiveView(this.interpolatedPosition);
    this.camera.present(this.interpolatedPosition, this.lastRenderAlpha);
    this.lighting.follow(this.camera.focus);
    this.playerNdc.copy(this.interpolatedPosition).project(this.camera.camera);
    const renderSubmitStartedAt = performance.now();
    this.renderer.render(this.scene, this.camera.camera);
    const renderSubmittedAtMs = performance.now();
    const renderSubmitMilliseconds = renderSubmittedAtMs - renderSubmitStartedAt;
    const archiveReceiptRenderedAtMs = resolveArchiveReceiptRenderedAtMs(
      nowMs,
      renderSubmittedAtMs,
    );
    this.perf.record('renderSubmit', renderSubmitMilliseconds);
    const archiveReceiptStatus = this.archiveReceipts.getStatus();
    if (archiveReceiptStatus === 'tracking' || archiveReceiptStatus === 'settling') {
      this.archiveReceipts.recordTiming({
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs: archiveReceiptRenderedAtMs,
        name: 'renderSubmit',
        milliseconds: renderSubmitMilliseconds,
      });
    }
    this.world.noteRenderedFrame(this.toTransitionPlayer(this.motor.position), nowMs);
    this.grappleReceipts.noteRenderedFrame(nowMs, this.actionSnapshot.state === 'Grounded');
    this.combatReceipts.noteRenderedFrame(
      nowMs,
      this.encounterSnapshot.enemy.defeated
        && this.actionSnapshot.state === 'Grounded'
        && this.currentEncounterResident,
      renderSubmitMilliseconds,
    );
    if (
      this.archiveReceipts.getStatus() === 'tracking'
      && !this.archiveReceipts.hasFrozenFirstDawn()
      && this.archiveSnapshot.cyclePhase === 'first-dawn'
      && this.archiveSnapshot.phaseUpdate === 240
    ) {
      this.archiveReceipts.markFirstDawnFrozen({
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs: archiveReceiptRenderedAtMs,
        phaseUpdate: this.archiveSnapshot.phaseUpdate,
        stateDigest: archiveStateDigest(this.archiveSnapshot),
      });
    }
    this.archiveReceipts.noteRenderedFrame({
      timestampMs: archiveReceiptRenderedAtMs,
      stable: this.mode === 'exploring'
        && this.world.readyForPlay
        && this.actionSnapshot.state === 'Grounded'
        && this.archiveSnapshot.cyclePhase === 'first-dawn'
        && this.archiveSnapshot.phaseUpdate === 240,
      stateDigest: archiveStateDigest(this.archiveSnapshot),
    });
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

  private getLiveEncounterEvidence(
    expected: GroundedEncounterDefinition = CINDER_ROAD_ENCOUNTER,
  ): ReturnType<EncounterResidentEvidenceCache['get']> {
    const cache = expected.id === FIRST_NIGHT_DEFINITION.id
      ? this.firstNightEncounterEvidenceCache
      : this.encounterEvidenceCache;
    return cache.get(
      this.world.getEncounterEvidenceRevision(),
      () => inspectResidentEncounters(
        this.world.getResidentEncounterEvidence(),
        this.world.getStats().residentKeys,
        expected,
      ),
      expected,
    );
  }

  private getLiveArchiveFactEvidence(): NonNullable<ArdentIsleApp['archiveFactEvidence']> {
    const revision = this.world.getArchiveFirstNightEvidenceRevision();
    if (this.archiveFactEvidence?.revision === revision) return this.archiveFactEvidence;
    const records = this.world.getResidentArchiveFirstNightEvidence();
    const residentKeys = this.world.getStats().residentKeys;
    this.archiveFactEvidence = Object.freeze({
      wardEmber: inspectResidentArchiveFirstNightDefinition(
        records,
        residentKeys,
        WARD_EMBER_DEFINITION,
      ),
      archiveThreshold: inspectResidentArchiveFirstNightDefinition(
        records,
        residentKeys,
        ARCHIVE_THRESHOLD_DEFINITION,
      ),
      firstNight: inspectResidentArchiveFirstNightDefinition(
        records,
        residentKeys,
        FIRST_NIGHT_DEFINITION,
      ),
      revision,
    });
    return this.archiveFactEvidence;
  }

  private createArchiveWorldQueries(): ArchiveFirstNightWorldQueries {
    const evidence = this.getLiveArchiveFactEvidence();
    const facts = Object.freeze({
      'ward-ember': archiveResidentFacts(evidence.wardEmber.definition, 'ward-ember'),
      'archive-threshold': archiveResidentFacts(evidence.archiveThreshold.definition, 'archive-threshold'),
      'first-night': archiveResidentFacts(evidence.firstNight.definition, 'first-night'),
    });
    const queries: ArchiveFirstNightWorldQueries = {
      residentFacts: (kind) => facts[kind],
      supportHeightAt: (cell) => sampleWorldCell(DEFAULT_WORLD_SEED, cell.x, cell.z)?.height ?? null,
      isClearAt: (position, radius) => this.terrainProbe.sampleSupport(position, radius).clear,
      isRoadCell: (cell) => sampleWorldCell(DEFAULT_WORLD_SEED, cell.x, cell.z)?.path ?? false,
      hasBlockerAt: (cell) => sampleWorldCell(DEFAULT_WORLD_SEED, cell.x, cell.z)?.blocker != null,
      hasLandmarkAt: (cell) => sampleWorldCell(DEFAULT_WORLD_SEED, cell.x, cell.z)?.landmarkId != null,
    };
    return Object.freeze(queries);
  }

  private updateArchivePresentation(): void {
    if (this.archivePulsePresentationUpdates > 0) this.archivePulsePresentationUpdates -= 1;

    const cycle = resolveCyclePresentation({
      phase: this.archiveSnapshot.cyclePhase,
      phaseUpdate: this.archiveSnapshot.phaseUpdate,
    });
    if (this.scene.background instanceof Color) this.scene.background.set(cycle.background);
    this.lighting.fog.color.set(cycle.fog);
    this.lighting.key.color.set(cycle.keyColor);
    this.lighting.key.intensity = cycle.keyIntensity;
    this.lighting.fill.color.set(cycle.fillColor);
    this.lighting.fill.intensity = cycle.fillIntensity;
    this.lighting.ambient.intensity = cycle.ambientIntensity;
    this.archiveBackdropEmissiveScale = cycle.backdropEmissiveScale;

    const instruction = archiveInstruction(this.archiveSnapshot, this.motor.position);
    if (instruction !== null) {
      this.grapplePrompt.textContent = instruction;
      this.grapplePrompt.dataset.state = 'visible';
    }
  }

  private updateArchiveView(playerPosition: Readonly<Vector3>): void {
    const facts = this.getLiveArchiveFactEvidence();
    const beaconPosition = this.archiveSnapshot.beaconCell === null
      ? null
      : getGroundingBeaconPositionForCell(this.archiveSnapshot.beaconCell);
    const preview = this.archiveSnapshot.previewTarget?.kind === 'beacon-cell'
      ? Object.freeze({
          position: this.archiveSnapshot.previewTarget.position,
          valid: this.archiveSnapshot.previewTarget.eligible,
        })
      : null;
    this.archiveView.update({
      wardEmber: {
        visible: this.archiveSnapshot.resourceState === 'available'
          && facts.wardEmber.definition !== null,
        position: WARD_EMBER_DEFINITION.position,
      },
      carried: {
        visible: this.archiveSnapshot.resourceState === 'carried',
        playerPosition,
        playerFacing: {
          x: this.actionSnapshot.facing.x,
          z: this.actionSnapshot.facing.z,
        },
      },
      preview,
      beacon: beaconPosition === null ? null : { position: beaconPosition },
      pulse: beaconPosition === null || this.archivePulsePresentationUpdates <= 0
        ? null
        : {
            position: beaconPosition,
            progress: 1 - this.archivePulsePresentationUpdates / 24,
        },
    });
  }

  private updateArchivePresentationEvents(): void {
    const nowMs = performance.now();
    const stateDigest = archiveStateDigest(this.archiveSnapshot);

    this.openArchiveReceiptForAvailableWardEmber(nowMs, stateDigest);

    for (const event of this.archiveEvents) {
      const cueToken = `${event.type}:${event.fixedUpdate}`;
      if (event.type === 'ward-ember-collected') {
        this.grappleAudio.playArchive('collect', cueToken);
        this.grappleAudio.playArchive('dusk', cueToken);
        this.chips.burst({
          origin: this.tetherEnd.set(
            WARD_EMBER_DEFINITION.position.x,
            WARD_EMBER_DEFINITION.position.y,
            WARD_EMBER_DEFINITION.position.z,
          ),
          role: 'beacon',
          seed: event.fixedUpdate,
          count: 14,
          force: 1.55,
        });
      } else if (event.type === 'beacon-placed') {
        this.grappleAudio.playArchive('placement', cueToken);
        this.chips.burst({
          origin: this.tetherEnd.set(event.position.x, event.position.y, event.position.z),
          role: 'beacon',
          seed: event.fixedUpdate,
          count: 18,
          force: 1.75,
        });
      } else if (event.type === 'cycle-phase-changed' && event.to === 'night') {
        this.grappleAudio.playArchive('night-threat', cueToken);
      } else if (event.type === 'cycle-phase-changed' && event.to === 'first-dawn') {
        this.grappleAudio.playArchive('first-dawn', cueToken);
      }

      const receiptStatus = this.archiveReceipts.getStatus();
      if (receiptStatus !== 'tracking' && receiptStatus !== 'settling') continue;
      if (event.type === 'resource-changed') {
        this.archiveReceipts.recordTransition({
          fixedUpdate: event.fixedUpdate,
          timestampMs: nowMs,
          kind: 'resource',
          before: event.from,
          after: event.to,
          detail: event.cause,
        });
      } else if (event.type === 'ward-ember-collected') {
        this.archiveReceipts.recordInput({
          fixedUpdate: event.fixedUpdate,
          timestampMs: nowMs,
          source: event.source === 'gamepad' ? 'gamepad' : 'keyboard',
          edges: this.currentInput.interact,
          targetId: event.targetId,
          result: 'accepted',
          reason: null,
        });
        this.archiveReceipts.recordAction({
          fixedUpdate: event.fixedUpdate,
          timestampMs: nowMs,
          kind: 'collect',
          sourceId: event.source,
          targetId: event.targetId,
          result: 'carried',
        });
        this.archiveReceipts.recordBoundary({
          stage: 'collect',
          fixedUpdate: event.fixedUpdate,
          timestampMs: nowMs,
          stateDigest,
          chunks: archiveChunkSnapshot(this.world),
        });
      } else if (event.type === 'beacon-placed') {
        this.archiveReceipts.recordInput({
          fixedUpdate: event.fixedUpdate,
          timestampMs: nowMs,
          source: event.source === 'gamepad' ? 'gamepad' : 'keyboard',
          edges: this.currentInput.interact,
          targetId: event.beaconId,
          result: 'accepted',
          reason: null,
        });
        this.archiveReceipts.recordAction({
          fixedUpdate: event.fixedUpdate,
          timestampMs: nowMs,
          kind: 'place',
          sourceId: WARD_EMBER_DEFINITION.id,
          targetId: event.beaconId,
          result: `${event.cell.x}:${event.cell.z}`,
        });
        this.archiveReceipts.recordTransition({
          fixedUpdate: event.fixedUpdate,
          timestampMs: nowMs,
          kind: 'placement',
          before: 'unplaced',
          after: `${event.cell.x}:${event.cell.z}`,
          detail: event.beaconId,
        });
        this.archiveReceipts.recordBoundary({
          stage: 'place',
          fixedUpdate: event.fixedUpdate,
          timestampMs: nowMs,
          stateDigest,
          chunks: archiveChunkSnapshot(this.world),
        });
      } else if (event.type === 'interaction-rejected') {
        if (event.source === 'keyboard' || event.source === 'gamepad') {
          this.archiveReceipts.recordInput({
            fixedUpdate: event.fixedUpdate,
            timestampMs: nowMs,
            source: event.source,
            edges: this.currentInput.interact,
            targetId: event.targetKey,
            result: 'rejected',
            reason: event.reason,
          });
        }
      } else if (event.type === 'cycle-phase-changed') {
        this.archiveReceipts.recordTransition({
          fixedUpdate: event.fixedUpdate,
          timestampMs: nowMs,
          kind: event.to === 'first-dawn' ? 'night-outcome' : 'cycle',
          before: event.from,
          after: event.to,
          detail: event.cause,
        });
        if (event.to === 'night' || event.to === 'first-dawn') {
          this.archiveReceipts.recordBoundary({
            stage: event.to === 'night' ? 'night' : 'first-dawn',
            fixedUpdate: event.fixedUpdate,
            timestampMs: nowMs,
            stateDigest,
            chunks: archiveChunkSnapshot(this.world),
          });
        }
      }
    }

    const receiptStatus = this.archiveReceipts.getStatus();
    if (receiptStatus === 'tracking' || receiptStatus === 'settling') {
      this.archiveReceipts.recordConservation(
        this.fixedUpdateIndex,
        nowMs,
        archiveConservation(this.archiveSnapshot),
      );
      if (
        !this.archiveReturnBoundaryRecorded
        && this.archiveSnapshot.resourceState === 'carried'
        && containsPointInArchiveThreshold(this.motor.position)
      ) {
        this.archiveReceipts.recordBoundary({
          stage: 'return',
          fixedUpdate: this.fixedUpdateIndex,
          timestampMs: nowMs,
          stateDigest,
          chunks: archiveChunkSnapshot(this.world),
        });
        this.archiveReturnBoundaryRecorded = true;
      }
    }
  }

  private openArchiveReceiptForAvailableWardEmber(nowMs: number, stateDigest: string): void {
    if (
      this.archiveReceipts.getStatus() !== 'idle'
      || this.archiveSnapshot.resourceState !== 'available'
    ) return;
    const facts = this.getLiveArchiveFactEvidence();
    const evidence = facts.wardEmber;
    const integrity = evidence.integrity;
    const issues = Object.entries(integrity)
      .filter(([key, value]) => key !== 'inspectedRecordCount' && value !== 0)
      .map(([key, value]) => `${key}:${value}`);
    if (evidence.definition === null || issues.length > 0) return;
    this.archiveReceipts.beginAtWardEmberReveal({
      fixedUpdate: this.fixedUpdateIndex,
      timestampMs: nowMs,
      stateDigest,
      wardEmberFact: {
        id: WARD_EMBER_DEFINITION.id,
        digest: WARD_EMBER_DEFINITION.digest,
        owner: WARD_EMBER_DEFINITION.ownerChunk,
        residentRevision: facts.revision,
        valid: true,
        validationIssues: issues,
      },
      conservation: archiveConservation(this.archiveSnapshot),
    });
    this.archiveReceipts.recordBoundary({
      stage: 'reveal',
      fixedUpdate: this.fixedUpdateIndex,
      timestampMs: nowMs,
      stateDigest,
      chunks: archiveChunkSnapshot(this.world),
    });
    this.archiveReceipts.recordFact(archiveReceiptFact(
      ARCHIVE_THRESHOLD_DEFINITION,
      facts.archiveThreshold,
      facts.revision,
    ));
    this.archiveReceipts.recordFact(archiveReceiptFact(
      FIRST_NIGHT_DEFINITION,
      facts.firstNight,
      facts.revision,
    ));
  }

  private updateArchiveLoopReceiptMeasurements(evidence: Readonly<{
    openedThisUpdate: boolean;
    interactionQueryMilliseconds: number;
    archiveLoopMilliseconds: number;
    encounterMilliseconds: number;
    worldTimingSamples: readonly WorldViewRuntimeTimingSample[];
    collision: Readonly<{
      queries: number;
      corrections: number;
      milliseconds: number;
    }>;
    persistenceIssue: string | null;
  }>): void {
    const status = this.archiveReceipts.getStatus();
    if (status !== 'tracking' && status !== 'settling') return;
    const timestampMs = performance.now();

    for (const sample of [
      { name: 'interactionQuery' as const, milliseconds: evidence.interactionQueryMilliseconds },
      { name: 'archiveLoopUpdate' as const, milliseconds: evidence.archiveLoopMilliseconds },
      { name: 'encounterUpdate' as const, milliseconds: evidence.encounterMilliseconds },
      ...evidence.worldTimingSamples.map((sample) => ({
        name: sample.name,
        milliseconds: sample.milliseconds,
      })),
      ...(evidence.collision.queries > 0 || evidence.collision.milliseconds > 0
        ? [{ name: 'collision' as const, milliseconds: evidence.collision.milliseconds }]
        : []),
    ]) {
      this.archiveReceipts.recordTiming({
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs,
        name: sample.name,
        milliseconds: sample.milliseconds,
      });
    }

    if (
      evidence.openedThisUpdate
      || this.archiveEvents.length > 0
      || this.fixedUpdateIndex % 60 === 0
    ) {
      const performance = this.perf.snapshot();
      const streaming = this.world.getStats();
      this.archiveReceipts.recordResources({
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs,
        fps: performance.fps,
        frameP95Ms: performance.frameMs.p95,
        framesOver25Ms: performance.framesOver25Ms,
        rendererCalls: performance.renderer.calls,
        triangles: performance.renderer.triangles,
        geometries: performance.renderer.geometries,
        textures: performance.renderer.textures,
        sceneObjects: performance.scene.objects,
        visibleInstances: performance.scene.usedInstances,
        liveMaterials: performance.scene.uniqueMaterials,
        activeChunks: streaming.activeChunks,
        desiredChunks: streaming.desiredChunks,
        residentChunks: streaming.residentChunks,
        collisionQueries: evidence.collision.queries,
        collisionCorrections: evidence.collision.corrections,
      });
    }

    if (evidence.openedThisUpdate) {
      this.archiveContinuityCursor = this.world.continuityFailures.length;
    } else {
      for (const failure of this.world.continuityFailures.slice(this.archiveContinuityCursor)) {
        this.archiveReceipts.recordIssue({
          fixedUpdate: this.fixedUpdateIndex,
          timestampMs,
          kind: 'runtime',
          message: `world-continuity:${failure}`,
        });
      }
      this.archiveContinuityCursor = this.world.continuityFailures.length;
    }

    if (evidence.persistenceIssue !== null) {
      this.archiveReceipts.recordIssue({
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs,
        kind: 'persistence',
        message: evidence.persistenceIssue,
      });
    }

    const streaming = this.world.getStats();
    const ownerReload = this.archiveOwnerReloadTracker.observe({
      fixedUpdate: this.fixedUpdateIndex,
      timestampMs,
      resourceState: this.archiveSnapshot.resourceState,
      ownerResident: streaming.residentKeys.includes(chunkKey(WARD_EMBER_DEFINITION.ownerChunk)),
      stateDigest: archiveStateDigest(this.archiveSnapshot),
    });
    if (ownerReload !== null) {
      this.archiveReceipts.recordOwnerReload({
        ...ownerReload,
        ownerId: WARD_EMBER_DEFINITION.id,
      });
      if (!ownerReload.equal) {
        this.archiveReceipts.recordIssue({
          fixedUpdate: ownerReload.fixedUpdate,
          timestampMs: ownerReload.timestampMs,
          kind: 'runtime',
          message: 'ward-ember-owner-reload-state-digest-mismatch',
        });
      }
    }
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
      'E / A to interact',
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
    this.chips.setActiveLimit(resolveCombatChipActiveLimit({
      encounterKind: this.currentEncounterKind,
      pulsePresentationUpdates: this.archivePulsePresentationUpdates,
      events: this.combatEvents,
    }) ?? this.chips.capacity);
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
      if (event.kind === 'grounding-pulse') {
        this.archivePulsePresentationUpdates = 24;
        this.grappleAudio.playArchive(
          'pulse',
          `grounding-pulse:${event.encounterId}:${event.attemptId}`,
        );
        this.chips.burst({
          origin: this.tetherEnd.set(
            event.sourcePosition.x,
            event.sourcePosition.y + 0.35,
            event.sourcePosition.z,
          ),
          role: 'beacon',
          seed: event.fixedUpdate,
          count: FIRST_NIGHT_PULSE_CHIP_COUNTS.source,
          force: 1.8,
          baseLifetime: 0.62,
        });
        this.chips.burst({
          origin: this.tetherEnd.set(
            event.targetPosition.x,
            event.targetPosition.y + 0.75,
            event.targetPosition.z,
          ),
          role: 'saltFoam',
          seed: event.fixedUpdate + event.attemptId,
          count: FIRST_NIGHT_PULSE_CHIP_COUNTS.target,
          force: 1.45,
          baseLifetime: 0.5,
        });
        const receiptStatus = this.archiveReceipts.getStatus();
        if (receiptStatus === 'tracking' || receiptStatus === 'settling') {
          this.archiveReceipts.recordTransition({
            fixedUpdate: event.fixedUpdate,
            timestampMs: performance.now(),
            kind: 'pulse',
            before: `armed:${event.attemptId}`,
            after: `spent:${event.attemptId}`,
            detail: `${event.sourceId}->${event.targetId}`,
          });
        }
      }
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
            this.encounterSnapshot.enemy.position.y + CINDER_ROAD_ENCOUNTER.enemy.grappleSocketHeight!,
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
    selectedDefinition: GroundedEncounterDefinition | null,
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
    const expected = this.activeCombatDefinition
      ?? (aggro ? selectedDefinition : null)
      ?? this.defeatedCombatDefinition
      ?? selectedDefinition;
    if (expected === null) return;
    const input = captureCombatInput(this.currentInput);
    const liveEvidence = this.getLiveEncounterEvidence(expected);
    const worldStats = this.world.getStats();
    const residentIntegrity = captureCombatResidentIntegrity(
      liveEvidence,
      worldStats,
      this.world.getEncounterEvidenceRevision(),
      expected,
    );
    const chunkSnapshot = this.captureGrappleChunkSnapshot();
    if (aggro && this.activeCombatReceiptId === null) {
      this.activeCombatReceiptId = this.combatReceipts.beginEncounter({
        fixedUpdate: this.fixedUpdateIndex,
        timestampMs: nowMs,
        inputSource: input?.inputSource ?? this.lastActiveInputSource,
        edges: input?.edges ?? emptyCombatEdges(),
        encounter: {
          id: expected.id,
          digest: expected.digest,
          enemyId: expected.enemy.id,
          ownerChunk: expected.ownerChunk,
        },
        aggroEvent: aggro,
        playerPhase: this.actionSnapshot.state,
        enemyPhase: this.encounterSnapshot.enemy.phase,
        stateDigestBefore: this.currentCombatThreat.stateDigest,
        stateDigestAfter: this.encounterSnapshot.stateDigest,
        chunkSnapshot,
        residentIntegrity,
      });
      this.activeCombatDefinition = expected;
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
      expected,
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
      this.activeCombatDefinition = null;
      this.defeatedCombatReceiptId = id;
      this.defeatedCombatDefinition = expected;
      this.combatReloadAwaitingResident = false;
      this.combatReloadEvidenceComplete = false;
      const archiveReceiptStatus = this.archiveReceipts.getStatus();
      if (archiveReceiptStatus === 'tracking' || archiveReceiptStatus === 'settling') {
        this.archiveReceipts.recordCombatCrossReference({
          encounter: expected.id === FIRST_NIGHT_DEFINITION.id ? 'first-night' : 'cinder',
          encounterId: expected.id,
          definitionDigest: expected.digest,
          receiptId: id,
          outcome: 'defeated',
        });
      }
      this.updateCombatReloadEvidence(residentIntegrity, nowMs);
    }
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
      `enemy     ${this.enemyView.activeCount} ${this.currentEncounterKind ?? 'none'} ${this.currentEncounterResident ? this.encounterSnapshot.enemy.phase : 'unloaded'}`,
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
        interactInput: { ...this.currentInput.interact },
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
        resident: this.currentEncounterResident,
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
      archive: {
        resourceState: this.archiveSnapshot.resourceState,
        interactionTarget: this.archiveSnapshot.previewTarget === null
          ? null
          : {
              kind: this.archiveSnapshot.previewTarget.kind,
              id: this.archiveSnapshot.previewTarget.id,
              eligible: this.archiveSnapshot.previewTarget.eligible,
              invalidReason: this.archiveSnapshot.previewTarget.invalidReason,
              cell: this.archiveSnapshot.previewTarget.kind === 'beacon-cell'
                ? { ...this.archiveSnapshot.previewTarget.cell }
                : null,
            },
        carriedCount: this.archiveSnapshot.carriedCount,
        previewCell: this.archiveSnapshot.previewTarget?.kind === 'beacon-cell'
          ? { ...this.archiveSnapshot.previewTarget.cell }
          : null,
        beaconCell: this.archiveSnapshot.beaconCell === null
          ? null
          : { ...this.archiveSnapshot.beaconCell },
        beaconPlaced: this.archiveSnapshot.beaconPlaced,
        cyclePhase: this.archiveSnapshot.cyclePhase,
        phaseUpdate: this.archiveSnapshot.phaseUpdate,
        duskRemainingUpdates: archiveDuskRemainingUpdates(this.archiveSnapshot),
        pulse: {
          active: this.archivePulsePresentationUpdates > 0,
          remainingPresentationUpdates: this.archivePulsePresentationUpdates,
        },
        encounterLifecycle: this.encounterLifecycle,
        nightEnemy: this.currentEncounterKind === 'first-night' && this.currentEncounterResident
          ? {
              id: this.combatPresentation.enemy.id,
              phase: this.combatPresentation.enemy.phase,
            }
          : null,
        nightOutcome: this.archiveSnapshot.nightOutcome,
        lastEvent: this.lastArchiveEvent === null
          ? null
          : {
              type: this.lastArchiveEvent.type,
              fixedUpdate: this.lastArchiveEvent.fixedUpdate,
            },
        persistence: {
          status: this.archivePersistenceLoad.status,
          errorCode: this.archivePersistenceLoad.error?.code ?? null,
          issues: this.archivePersistenceLoad.error?.issues ?? [],
        },
        stateDigest: archiveStateDigest(this.archiveSnapshot),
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
    this.world.setPrewarmSuspended(this.chips.activeCount > 0);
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
      active: this.hasActiveCombatCameraOwnership(),
      profile: this.currentEncounterKind === 'first-night'
        ? FIRST_NIGHT_CAMERA
        : CINDER_COURT_CAMERA,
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
    return hasCombatCameraOwnership({
      resident: this.currentEncounterResident,
      enemyPhase: this.combatPresentation.enemy.phase,
      playerActionState: this.actionSnapshot.state,
    });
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

  private readonly onPageHide = (): void => {
    if (this.archivePersistenceLoad.status === 'quarantined') return;
    writeArchiveFirstNightPersistentState(
      this.stateStore,
      archivePersistentState(this.archiveSnapshot),
    );
    persistWorldState(this.stateStore);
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
        <p class="eyebrow">Archive Return · Slice 3A</p>
        <h1>Ardent<br />Isle</h1>
        <p class="intro-copy">The coast remembers two monuments. Nobody agrees which one was built first.</p>
        <button class="enter-button" id="enter-btn" type="button" disabled>Sounding the coast…</button>
        <p class="controls-copy">WASD / arrows to move · J to strike · K to dodge · E / A to interact · Hold Space to retrieve · F for fullscreen</p>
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
      <span class="world-mark">Return proof · one Ember · one Beacon · one Night</span>
      <span class="grapple-prompt" data-state="hidden">Hold Space / R2 to retrieve</span>
    </div>
    ${showPerf ? '<pre class="perf-panel" aria-label="Performance metrics"></pre>' : ''}
  `;
}

function archiveControllerState(
  state: ArchiveFirstNightPersistentState,
): ArchiveFirstNightState {
  return Object.freeze({
    resourceState: state.resourceState,
    beaconPlaced: state.beaconPlaced,
    beaconCellX: state.beaconCellX,
    beaconCellZ: state.beaconCellZ,
    cyclePhase: state.cyclePhase,
    phaseUpdate: state.phaseUpdate,
    nightOutcome: state.nightOutcome,
  });
}

function archivePersistentState(
  state: ArchiveFirstNightSnapshot,
): ArchiveFirstNightPersistentState {
  return Object.freeze({
    version: 1 as const,
    definitionDigest: 'archive-first-night-v1:cc69ab3d' as const,
    resourceState: state.resourceState,
    beaconPlaced: state.beaconPlaced,
    beaconCellX: state.beaconCellX,
    beaconCellZ: state.beaconCellZ,
    cyclePhase: state.cyclePhase,
    phaseUpdate: state.phaseUpdate,
    nightOutcome: state.nightOutcome,
  });
}

function archiveStateDigest(state: ArchiveFirstNightSnapshot): string {
  const scalarState = archivePersistentState(state);
  return `archive-state-v1:${hashString(JSON.stringify(scalarState)).toString(16).padStart(8, '0')}`;
}

function archiveConservation(state: ArchiveFirstNightSnapshot): Readonly<{
  resourceState: ArchiveFirstNightSnapshot['resourceState'];
  availableCount: number;
  carriedCount: number;
  spentCount: number;
}> {
  return Object.freeze({
    resourceState: state.resourceState,
    availableCount: state.resourceState === 'available' ? 1 : 0,
    carriedCount: state.resourceState === 'carried' ? 1 : 0,
    spentCount: state.resourceState === 'spent' ? 1 : 0,
  });
}

function archiveChunkSnapshot(world: WorldView): Readonly<{
  active: readonly string[];
  desired: readonly string[];
  resident: readonly string[];
  continuityFailures: number;
}> {
  const stats = world.getStats();
  return Object.freeze({
    active: Object.freeze([...world.getActiveKeys()]),
    desired: Object.freeze([...stats.desiredKeys]),
    resident: Object.freeze([...stats.residentKeys]),
    continuityFailures: world.continuityFailures.length,
  });
}

function archiveReceiptFact(
  expected: Readonly<{
    id: string;
    digest: string;
    ownerChunk: Readonly<{ x: number; z: number }>;
  }>,
  evidence: LiveArchiveFirstNightEvidence,
  revision: number,
): Readonly<{
  id: string;
  digest: string;
  owner: Readonly<{ x: number; z: number }>;
  residentRevision: number;
  valid: boolean;
  validationIssues: readonly string[];
}> {
  const validationIssues = Object.entries(evidence.integrity)
    .filter(([key, value]) => key !== 'inspectedRecordCount' && value !== 0)
    .map(([key, value]) => `${key}:${value}`);
  return Object.freeze({
    id: expected.id,
    digest: expected.digest,
    owner: expected.ownerChunk,
    residentRevision: revision,
    valid: evidence.definition !== null,
    validationIssues: Object.freeze(validationIssues),
  });
}

function resolveHigherPriorityAction(
  input: PlayerInputSnapshot,
  beforeState: PlayerActionState,
  afterState: PlayerActionState,
): HigherPriorityAction | null {
  if (afterState === 'Hitstun' && beforeState !== 'Hitstun') return 'forced-response';
  if (input.dodge.pressed) return 'dodge';
  if (input.primary.pressed) return 'primary';
  if (input.grapple.pressed) return 'grapple';
  return null;
}

function isDurableArchiveEvent(event: ArchiveFirstNightEvent): boolean {
  return event.type === 'resource-changed'
    || event.type === 'ward-ember-collected'
    || event.type === 'beacon-placed'
    || event.type === 'cycle-phase-changed';
}

function threatFromEncounterSnapshot(
  snapshot: GroundedEncounterSnapshot,
  fixedUpdate: number,
  resident: boolean,
): CombatThreatSnapshot {
  return Object.freeze({
    encounterId: snapshot.encounterId,
    definitionDigest: snapshot.definitionDigest,
    fixedUpdate,
    resident,
    entryEligible: snapshot.active,
    hitstopActive: snapshot.hitstopRemainingUpdates > 0,
    hitstopRemainingUpdates: snapshot.hitstopRemainingUpdates,
    enemy: snapshot.enemy,
    enemyContact: null,
    combatSocket: snapshot.combatSocket,
    ...(snapshot.groundingPulseAttempt === undefined
      ? {}
      : { groundingPulseAttempt: snapshot.groundingPulseAttempt }),
    stateDigest: snapshot.stateDigest,
  });
}

function createArchivePageSessionId(): string {
  const origin = Number.isFinite(performance.timeOrigin) ? Math.floor(performance.timeOrigin) : Date.now();
  return `archive-page:${origin.toString(36)}`;
}

function archiveResidentFacts(
  definition: Readonly<{
    id: string;
    digest: string;
    ownerChunk: Readonly<{ x: number; z: number }>;
  }> | null,
  kind: ArchiveResidentFactEvidence['kind'],
): readonly ArchiveResidentFactEvidence[] {
  if (definition === null) return Object.freeze([]);
  return Object.freeze([Object.freeze({
    kind,
    id: definition.id,
    digest: definition.digest,
    ownerChunk: Object.freeze({ ...definition.ownerChunk }),
    revisionValid: true,
  })]);
}

function archiveInstruction(
  snapshot: ArchiveFirstNightSnapshot,
  player: Readonly<{ x: number; z: number }>,
): string | null {
  if (snapshot.cyclePhase === 'first-dawn') return 'First Dawn — the Beacon holds';
  if (snapshot.cyclePhase === 'night') return 'Hold the Threshold';
  if (snapshot.cyclePhase === 'dusk-arming') return 'The First Night approaches';
  if (snapshot.resourceState === 'available' && snapshot.previewTarget?.kind === 'ward-ember') {
    return 'E / A — take the Ward Ember';
  }
  if (snapshot.resourceState === 'carried') {
    const distanceHome = Math.hypot(
      player.x - ARCHIVE_THRESHOLD_DEFINITION.arrival.x,
      player.z - ARCHIVE_THRESHOLD_DEFINITION.arrival.z,
    );
    if (distanceHome > 6) return 'Return across the Retrieval Span';
    if (snapshot.previewTarget?.kind === 'beacon-cell') {
      return snapshot.previewTarget.eligible
        ? 'E / A — raise the Grounding Beacon'
        : 'Move within the Threshold to choose a Beacon cell';
    }
    return 'Move within the Threshold to choose a Beacon cell';
  }
  return null;
}

function archiveDuskRemainingUpdates(snapshot: ArchiveFirstNightSnapshot): number {
  if (snapshot.cyclePhase === 'dusk-return') return Math.max(0, 240 - snapshot.phaseUpdate);
  if (snapshot.cyclePhase === 'dusk-arming') return Math.max(0, 480 - snapshot.phaseUpdate);
  return 0;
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

function persistWorldState(store: WorldStateStore): string | null {
  try {
    localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(store.snapshot()));
    return null;
  } catch (error) {
    // Storage is optional; scene-independent in-memory state remains authoritative.
    return `local-storage-write:${error instanceof Error && error.message.trim()
      ? error.message
      : String(error)}`;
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
    interact: Object.freeze({ held: false, pressed: false, released: false }),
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
