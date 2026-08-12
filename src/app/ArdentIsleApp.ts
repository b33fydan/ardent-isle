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
import { PerfMonitor } from '../perf/PerfMonitor.ts';
import { DebugPlayerMotor } from '../player/DebugPlayerMotor.ts';
import { Input } from '../player/Input.ts';
import {
  PlayerView,
  WAYFARER_PRESENTATION_SCALE,
} from '../player/PlayerView.ts';
import {
  ARDENT_PALETTE,
  CuboidGeometryCache,
  VoxelChipPool,
  configureVoxelRenderer,
  createIsleLighting,
  createVoxelMaterials,
} from '../style/index.ts';
import {
  DEFAULT_WORLD_SEED,
  LANDMARKS,
  WorldStateStore,
  chunkKey,
  worldToChunk,
} from '../world/index.ts';
import { GameLoop } from './GameLoop.ts';
import { createIsleBackdrop } from './IsleBackdrop.ts';
import { HeightfieldTerrainProbe } from './TerrainProbe.ts';
import { WorldView, type TransitionPlayerState } from './WorldView.ts';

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
  private readonly motor: DebugPlayerMotor;
  private readonly player: PlayerView;
  private readonly chips: VoxelChipPool;
  private readonly camera = new IsoFollowCamera();
  private readonly input = new Input();
  private readonly loop: GameLoop;
  private readonly shell: HTMLElement;
  private readonly intro: HTMLElement;
  private readonly enterButton: HTMLButtonElement;
  private readonly hud: HTMLElement;
  private readonly locationName: HTMLElement;
  private readonly perfPanel: HTMLElement | null;
  private readonly interpolatedPosition = new Vector3();
  private readonly cameraAnchor = new Vector3();
  private readonly params = new URLSearchParams(window.location.search);
  private readonly deterministic = this.params.get('test') === '1';
  private readonly autoPlay = this.params.get('play') === '1' || this.params.get('benchmark') === '1';
  private readonly showPerf = this.params.get('debug') === '1' || this.params.get('benchmark') === '1';
  private mode: ArdentTextState['mode'] = 'intro';
  private wantsToPlay = false;
  private crossedBoundaries = 0;
  private lastChunkKey = '';
  private frameCounter = 0;
  private elapsedSeconds = 0;
  private lastRenderNow = performance.now();

  constructor(private readonly root: HTMLElement) {
    this.shell = document.createElement('section');
    this.shell.className = 'game-shell';
    this.shell.innerHTML = createShellMarkup(this.showPerf);
    this.root.replaceChildren(this.shell);
    this.intro = requireElement(this.shell, '.intro');
    this.enterButton = requireElement<HTMLButtonElement>(this.shell, '#enter-btn');
    this.hud = requireElement(this.shell, '.hud');
    this.locationName = requireElement(this.shell, '.location-name');
    this.perfPanel = this.shell.querySelector('.perf-panel');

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
    this.motor = new DebugPlayerMotor(this.terrainProbe, {
      speed: 6.15,
      acceleration: 44,
      deceleration: 56,
      radius: 0.32,
    });
    this.motor.spawn(0.5, 0.5);
    this.player = new PlayerView({
      material: this.materials.voxel,
      occlusionMaterial: this.materials.occludedWayfarer,
      geometryCache: this.geometryCache,
    });
    this.player.scale.setScalar(WAYFARER_PRESENTATION_SCALE);
    this.scene.add(this.player);
    this.chips = new VoxelChipPool({ material: this.materials.voxel, capacity: 96 });
    this.scene.add(this.chips.object);
    this.motor.onFootstep((position) => {
      this.chips.burst({ origin: position, role: 'moss', seed: Math.floor(this.elapsedSeconds * 1000), count: 3, force: 0.8 });
    });
    this.camera.snap(this.resolveCameraAnchor());
    this.world.update(this.motor.position.x, this.motor.position.z);
    this.lastChunkKey = chunkKey(worldToChunk(Math.floor(this.motor.position.x), Math.floor(this.motor.position.z)));

    this.input.attach();
    this.input.onFullscreen(() => void this.toggleFullscreen());
    this.enterButton.addEventListener('click', () => this.startPlaying());
    window.addEventListener('resize', this.resize);

    this.loop = new GameLoop(
      (fixedSeconds) => this.update(fixedSeconds),
      (alpha, nowMs) => this.render(alpha, nowMs),
      { deterministic: this.deterministic },
    );
    installDebugApi({
      getState: () => this.getTextState(),
      getMetrics: () => this.perf.snapshot(),
      getInstrumentation: () => ({
        performance: this.perf.snapshot(),
        streaming: this.world.getStats(),
        transitions: this.world.getTransitionLedger(),
      }),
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
    window.removeEventListener('resize', this.resize);
    this.world.dispose();
    this.player.dispose();
    this.chips.dispose();
    this.geometryCache.dispose();
    this.materials.dispose();
    this.lighting.dispose();
    this.backdrop.dispose();
    this.renderer.dispose();
  }

  private update(fixedSeconds: number): void {
    this.elapsedSeconds += fixedSeconds;
    this.world.update(this.motor.position.x, this.motor.position.z);
    if (this.world.readyForPlay) {
      this.enterButton.disabled = false;
      this.enterButton.textContent = 'Enter the isle';
      if (this.wantsToPlay && this.mode !== 'exploring') this.startPlaying();
    }

    if (this.mode === 'exploring') {
      this.motor.update(this.input.getMove(), fixedSeconds);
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
      grounded: true,
    });
    this.chips.update(fixedSeconds);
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
        usedInstances += object === this.chips.mesh ? this.chips.activeCount : object.count;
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

  private updatePerfPanel(renderDelta: number): void {
    if (!this.perfPanel) return;
    const metrics = this.perf.snapshot();
    const streaming = this.world.getStats();
    this.perfPanel.textContent = [
      'WORLD FOUNDATION / LIVE',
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
      `render dt ${(renderDelta * 1000).toFixed(2)} ms`,
    ].join('\n');
  }

  private getTextState(): ArdentTextState {
    const chunk = worldToChunk(Math.floor(this.motor.position.x), Math.floor(this.motor.position.z));
    const active = new Set(this.world.getActiveKeys());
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
    this.motor.spawn(worldX, worldZ);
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

function createShellMarkup(showPerf: boolean): string {
  return `
    <div class="intro" data-state="visible">
      <div class="intro-card">
        <p class="eyebrow">World foundation · Slice 01</p>
        <h1>Ardent<br />Isle</h1>
        <p class="intro-copy">The coast remembers two monuments. Nobody agrees which one was built first.</p>
        <button class="enter-button" id="enter-btn" type="button" disabled>Sounding the coast…</button>
        <p class="controls-copy">WASD / arrows to move · F for fullscreen</p>
      </div>
    </div>
    <div class="hud" data-visible="false" aria-live="polite">
      <div class="location">
        <span class="location-label">Ardent Isle</span>
        <span class="location-name">The Unlit Road</span>
      </div>
      <span class="world-mark">World foundation · no combat systems</span>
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

async function holdKey(code: string, milliseconds: number): Promise<void> {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  await new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
}
