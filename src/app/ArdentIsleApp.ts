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
import { GameLoop } from './GameLoop.ts';
import { createIsleBackdrop } from './IsleBackdrop.ts';
import { HeightfieldTerrainProbe } from './TerrainProbe.ts';
import { inspectResidentGrappleAnchors } from './GrappleResidentEvidence.ts';
import { GrappleResidentEvidenceCache } from './GrappleResidentEvidenceCache.ts';
import { ImmutableVoxelOccupancyCache } from './ImmutableWorldQueryCache.ts';
import { resolveGrappleReceiptPhases } from './GrappleReceiptPhases.ts';
import {
  resolveGrappleFirstUsePrompt,
  resolveGrapplePresentationTruth,
  resolvePresentedGrappleAnchorId,
} from './GrapplePresentationTruth.ts';
import { WorldView, type TransitionPlayerState } from './WorldView.ts';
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
  private readonly grappleEvidenceCache = new GrappleResidentEvidenceCache();
  private readonly voxelOccupancy = new ImmutableVoxelOccupancyCache(
    (x, y, z) => sampleVoxel(DEFAULT_WORLD_SEED, x, y, z)?.solid ?? false,
  );
  private readonly player: PlayerView;
  private readonly chips: VoxelChipPool;
  private readonly anchorView: GrappleAnchorView;
  private readonly tetherView: GrappleTetherView;
  private readonly grappleAudio = new GrappleAudio();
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
  private elapsedSeconds = 0;
  private lastRenderNow = performance.now();
  private fixedUpdateIndex = 0;
  private currentInput: PlayerInputSnapshot = idleInputSnapshot();
  private actionSnapshot!: PlayerActionSnapshot;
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
      recordTargetQueryMilliseconds: (milliseconds) => this.perf.record('targetQuery', milliseconds),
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
    this.motor.onFootstep((position) => {
      this.chips.burst({ origin: position, role: 'moss', seed: Math.floor(this.elapsedSeconds * 1000), count: 3, force: 0.8 });
    });
    this.camera.snap(this.resolveCameraAnchor());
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
      getInstrumentation: () => {
        const performance = this.perf.snapshot();
        const targetQuery = performance.timings.targetQuery ?? null;
        const grappleUpdate = performance.timings.grappleUpdate ?? null;
        return {
          performance,
          streaming: this.world.getStats(),
          transitions: this.world.getTransitionLedger(),
          grapple: this.grappleReceipts.getLedger(),
          grapplePerformance: {
            status: targetQuery && grappleUpdate ? 'measured' : 'pending',
            targetQuery,
            grappleUpdate,
            gatesP95Ms: { targetQuery: 0.25, grappleUpdate: 0.5 },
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
    this.world.update(this.motor.position.x, this.motor.position.z);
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
      const actionStartedAt = performance.now();
      this.actionSnapshot = this.action.update(this.currentInput, fixedSeconds);
      this.perf.record('grappleUpdate', performance.now() - actionStartedAt);
      this.updateGrappleAttemptReceipt();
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
      grounded: ['Grounded', 'Seeking', 'Firing', 'Landing'].includes(this.actionSnapshot.state),
      actionState: this.actionSnapshot.state.toLowerCase() as Lowercase<PlayerActionState>,
      actionProgress: this.actionSnapshot.state === 'Firing'
        ? this.actionSnapshot.cableProgress
        : this.actionSnapshot.pullProgress,
    });
    this.chips.update(fixedSeconds);
    const presentedAnchorId = resolvePresentedGrappleAnchorId(this.actionSnapshot);
    this.anchorView.update({
      anchors: this.getLiveGrappleEvidence().viewDefinitions,
      selectedId: presentedAnchorId,
      selectedValid: presentedAnchorId !== null,
      instructionalId: this.instructionalAnchorId,
      elapsedSeconds: this.elapsedSeconds,
    });
    this.updateTetherView();
    this.backdrop.update(this.elapsedSeconds);
    this.camera.update(this.resolveCameraAnchor(), this.motor.velocity, fixedSeconds);
    this.lighting.follow(this.camera.focus);
  }

  private render(alpha: number, nowMs: number): void {
    this.perf.frame(nowMs);
    const renderDelta = Math.min(0.05, Math.max(0, (nowMs - this.lastRenderNow) / 1000));
    this.lastRenderNow = nowMs;
    this.motor.getInterpolated(alpha, this.interpolatedPosition);
    this.player.position.copy(this.interpolatedPosition);
    this.perf.measure('renderSubmit', () => this.renderer.render(this.scene, this.camera.camera));
    this.world.noteRenderedFrame(this.toTransitionPlayer(this.motor.position), nowMs);
    this.grappleReceipts.noteRenderedFrame(nowMs, this.actionSnapshot.state === 'Grounded');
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
    this.locationName.textContent = nearestName;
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

  private updateTetherView(): void {
    const selected = this.actionSnapshot.selection.selected?.anchor.definition ?? null;
    const socket = this.actionSnapshot.lockedSocket ?? selected?.socket ?? null;
    const state = this.actionSnapshot.state;
    if (!socket || !['Seeking', 'Firing', 'Pulling'].includes(state)) {
      this.tetherView.clear();
      return;
    }
    this.tetherView.update({
      visible: state !== 'Seeking' || selected !== null,
      start: this.tetherStart.set(
        this.motor.position.x,
        this.motor.position.y + 1.25,
        this.motor.position.z,
      ),
      end: this.tetherEnd.set(socket.x, socket.y, socket.z),
      progress: state === 'Firing' ? this.actionSnapshot.cableProgress : 1,
      valid: this.actionSnapshot.selection.selected !== null || this.actionSnapshot.lockedTargetId !== null,
    });
  }

  private updateGrapplePresentationEvents(): void {
    const state = this.actionSnapshot.state;
    const eligibleId = this.actionSnapshot.selection.selected?.anchorId ?? null;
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
      if (audioTransition.detached) this.grappleAudio.play('release');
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
    const presentedAnchorId = resolvePresentedGrappleAnchorId(this.actionSnapshot);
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
    const lockedThisUpdate = this.actionSnapshot.state === 'Firing'
      && this.previousActionState === 'Seeking';
    const phases = resolveGrappleReceiptPhases(
      this.actionSnapshot.state,
      this.previousActionState,
      this.currentInput.grapple.released,
    );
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
        consideredAnchors: this.actionSnapshot.selection.evaluations.map((evaluation) => ({
          id: evaluation.anchorId,
          rejectionReasons: evaluation.rejectionReasons,
        })),
      } : {}),
      ...(lockedThisUpdate && selected && selected.anchorId === this.actionSnapshot.lockedTargetId ? {
        lockTarget: {
          selection: { anchorId: selected.anchorId, score: selected.score },
          descriptorDigests: {
            target: selected.anchor.expectedDigest,
            landing: selected.anchor.landingDigest,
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
      this.finalizeActiveGrappleAttempt(nowMs);
    }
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
  ): void {
    const id = this.activeGrappleAttemptId;
    if (id === null) return;
    this.grappleReceipts.finalizeAttempt(id, {
      fixedUpdate: this.fixedUpdateIndex,
      timestampMs,
      finalPosition: { ...this.motor.position },
      failureReason: this.actionSnapshot.failureReason,
      interruptionReason,
    });
    this.activeGrappleAttemptId = null;
  }

  private updatePerfPanel(renderDelta: number): void {
    if (!this.perfPanel) return;
    const metrics = this.perf.snapshot();
    const streaming = this.world.getStats();
    this.perfPanel.textContent = [
        'PLAYER / GRAPPLE PROOF / LIVE',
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
      `render dt ${(renderDelta * 1000).toFixed(2)} ms`,
    ].join('\n');
  }

  private getTextState(): ArdentTextState {
    const chunk = worldToChunk(Math.floor(this.motor.position.x), Math.floor(this.motor.position.z));
    const active = new Set(this.world.getActiveKeys());
    const grapplePresentation = resolveGrapplePresentationTruth(this.actionSnapshot.state);
    const dynamicSelection = grapplePresentation === 'dynamic'
      ? this.actionSnapshot.selection.selected
      : null;
    const presentedAnchorId = resolvePresentedGrappleAnchorId(this.actionSnapshot);
    const presentedSocket = grapplePresentation === 'locked'
      ? this.actionSnapshot.lockedSocket
      : dynamicSelection?.anchor.definition.socket ?? null;
    const presentedLanding = grapplePresentation === 'locked'
      ? this.actionSnapshot.lockedLanding
      : dynamicSelection?.anchor.definition.landing ?? null;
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
      },
      action: {
        state: this.actionSnapshot.state,
        grounded: ['Grounded', 'Seeking', 'Firing', 'Landing'].includes(this.actionSnapshot.state),
        facing: { x: round(this.actionSnapshot.facing.x), z: round(this.actionSnapshot.facing.z) },
        aim: { x: round(this.actionSnapshot.grappleAimWorld.x), z: round(this.actionSnapshot.grappleAimWorld.z) },
        input: { ...this.currentInput.grapple },
        source: this.currentInput.source,
        selectedAnchorId: presentedAnchorId,
        selectedSocket: presentedSocket ? { ...presentedSocket } : null,
        selectedLanding: presentedLanding ? { ...presentedLanding } : null,
        distance: dynamicSelection ? round(dynamicSelection.distance) : null,
        eligible: presentedAnchorId !== null,
        lockedTargetId: grapplePresentation === 'locked'
          ? this.actionSnapshot.lockedTargetId
          : null,
        pullProgress: round(this.actionSnapshot.pullProgress),
        cableProgress: round(this.actionSnapshot.cableProgress),
        tetherPhase: this.actionSnapshot.state === 'Seeking'
          ? 'preview'
          : this.actionSnapshot.state === 'Firing'
            ? 'flight'
            : this.actionSnapshot.state === 'Pulling'
              ? 'taut'
              : 'hidden',
        latestFailure: this.actionSnapshot.failureReason,
        safeRecoveryPoint: { ...this.actionSnapshot.safeRecoveryPoint },
        nearbyEligibleAnchorIds: grapplePresentation === 'dynamic'
          ? this.actionSnapshot.selection.evaluations
            .filter((evaluation) => evaluation.eligible)
            .map((evaluation) => evaluation.anchorId)
          : [],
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
    this.camera.snap(this.resolveCameraAnchor());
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
    const cameraComposed = resolveGrappleCameraAnchor({
      state: this.actionSnapshot.state.toLowerCase() as Lowercase<PlayerActionState>,
      player: this.motor.position,
      socket: this.actionSnapshot.lockedSocket ?? this.actionSnapshot.selection.selected?.anchor.definition.socket,
      landing: this.actionSnapshot.lockedLanding ?? this.actionSnapshot.selection.selected?.anchor.definition.landing,
      recovery: this.actionSnapshot.safeRecoveryPoint,
      nearbyRoute,
    });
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
    if (!nearest || nearestDistance >= 24) return this.cameraAnchor;
    const maxAuthoredDy = Math.max(...nearest.blocks.map((block) => block.dy));
    this.cameraAnchor.y += resolveTallLandmarkCameraLift(maxAuthoredDy, nearestDistance);
    // Far landmarks receive more shared frame space; once the player reaches
    // one, the pull relaxes so the Wayfarer remains the readable focal point.
    if (nearestDistance > 0.001) {
      const pull = Math.min(6.5, Math.max(1.5, nearestDistance - 4));
      this.cameraAnchor.x += ((nearest.anchor.x - this.motor.position.x) / nearestDistance) * pull;
      this.cameraAnchor.z += ((nearest.anchor.z - this.motor.position.z) / nearestDistance) * pull;
    }
    return this.cameraAnchor;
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
