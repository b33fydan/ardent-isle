import {
  ACESFilmicToneMapping,
  Color,
  FrontSide,
  GreaterDepth,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  SRGBColorSpace,
  type WebGLRenderer,
} from 'three';

export interface VoxelMaterialSet {
  /** Default shared material. Color comes entirely from geometry/instance data. */
  readonly voxel: MeshStandardMaterial;
  /** Restrained emissive variant for rare navigational signals. */
  readonly signal: MeshStandardMaterial;
  /**
   * Shared selective Wayfarer cue. GreaterDepth means it can draw only where
   * an opaque world surface already won the normal depth test.
   */
  readonly occludedWayfarer: MeshBasicMaterial;
  dispose(): void;
}

function createMatteVertexMaterial(name: string): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0,
    flatShading: true,
    dithering: true,
    side: FrontSide,
  });
  material.name = name;
  material.userData.ardentStyle = 'shared-matte-vertex-color';
  return material;
}

export function createVoxelMaterials(): VoxelMaterialSet {
  const voxel = createMatteVertexMaterial('Ardent/MatteVoxel');
  const signal = createMatteVertexMaterial('Ardent/QuietSignal');
  signal.emissive = new Color(0x2d1408);
  signal.emissiveIntensity = 0.7;
  const occludedWayfarer = new MeshBasicMaterial({
    color: 0xf1bd58,
    transparent: true,
    opacity: 0.76,
    depthTest: true,
    depthWrite: false,
    depthFunc: GreaterDepth,
    // Pull the comparison fragments a fraction toward the camera. This keeps
    // coplanar clones strictly in front of their visible source surfaces (and
    // therefore failing GreaterDepth) while a real canopy/monument occluder
    // remains comfortably nearer and still reveals the cue.
    polygonOffset: true,
    polygonOffsetFactor: -32,
    polygonOffsetUnits: -32,
    fog: false,
    side: FrontSide,
  });
  occludedWayfarer.name = 'Ardent/OccludedWayfarer';
  occludedWayfarer.userData.ardentStyle = 'occluded-wayfarer-greater-depth';

  return {
    voxel,
    signal,
    occludedWayfarer,
    dispose() {
      voxel.dispose();
      signal.dispose();
      occludedWayfarer.dispose();
    },
  };
}

/** Apply the small, deterministic renderer settings that belong to the style. */
export function configureVoxelRenderer(renderer: WebGLRenderer): void {
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
}
