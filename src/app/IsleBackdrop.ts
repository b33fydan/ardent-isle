import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  Scene,
} from 'three';

export interface IsleBackdrop {
  readonly group: Group;
  update(timeSeconds: number, emissiveScale?: number): void;
  dispose(): void;
}

export function createIsleBackdrop(scene: Scene): IsleBackdrop {
  const group = new Group();
  group.name = 'Ardent/EndlessShoals';

  const waterGeometry = new BoxGeometry(420, 0.8, 420, 1, 1, 1);
  const waterMaterial = new MeshStandardMaterial({
    color: 0x244f51,
    emissive: new Color(0x0d2224),
    emissiveIntensity: 0.24,
    roughness: 0.84,
    metalness: 0,
    transparent: true,
    opacity: 0.94,
    dithering: true,
  });
  waterMaterial.name = 'Ardent/TidalPlane';
  const water = new Mesh(waterGeometry, waterMaterial);
  water.name = 'Ardent/TidalPlane';
  water.position.y = -0.72;
  water.receiveShadow = true;
  water.userData.strictVoxel = true;
  group.add(water);

  const deepGeometry = new BoxGeometry(390, 3, 390, 1, 1, 1);
  const deepMaterial = new MeshStandardMaterial({
    color: 0x102a2e,
    roughness: 1,
    metalness: 0,
  });
  deepMaterial.name = 'Ardent/DeepShelf';
  const deep = new Mesh(deepGeometry, deepMaterial);
  deep.name = 'Ardent/DeepShelf';
  deep.position.y = -2.55;
  deep.userData.strictVoxel = true;
  group.add(deep);
  scene.add(group);

  return {
    group,
    update(timeSeconds: number, emissiveScale = 1) {
      const scale = Number.isFinite(emissiveScale) ? Math.max(0, emissiveScale) : 1;
      waterMaterial.emissiveIntensity = (0.22 + Math.sin(timeSeconds * 0.28) * 0.025) * scale;
    },
    dispose() {
      scene.remove(group);
      waterGeometry.dispose();
      waterMaterial.dispose();
      deepGeometry.dispose();
      deepMaterial.dispose();
    },
  };
}
