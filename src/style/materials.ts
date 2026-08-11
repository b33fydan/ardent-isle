import {
  ACESFilmicToneMapping,
  Color,
  FrontSide,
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

  return {
    voxel,
    signal,
    dispose() {
      voxel.dispose();
      signal.dispose();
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

