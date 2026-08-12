import {
  DirectionalLight,
  Fog,
  type FogExp2,
  Group,
  HemisphereLight,
  Scene,
  Vector3,
} from 'three';

import { ARDENT_PALETTE } from './palette.ts';

export interface IsleLightingOptions {
  readonly fogNear?: number;
  readonly fogFar?: number;
  readonly shadowRadius?: number;
  readonly shadowMapSize?: 1024 | 2048 | 4096;
}

export interface IsleLightingRig {
  readonly group: Group;
  readonly key: DirectionalLight;
  readonly fill: DirectionalLight;
  readonly ambient: HemisphereLight;
  readonly fog: Fog;
  follow(anchor: Vector3): void;
  dispose(): void;
}

export function createIsleLighting(
  scene: Scene,
  options: IsleLightingOptions = {},
): IsleLightingRig {
  const fogNear = options.fogNear ?? 38;
  const fogFar = options.fogFar ?? 92;
  const shadowRadius = options.shadowRadius ?? 24;
  if (!(fogNear >= 0 && fogFar > fogNear)) {
    throw new RangeError(`Fog bounds must satisfy 0 <= near < far; received ${fogNear}, ${fogFar}`);
  }
  if (!(shadowRadius > 0 && Number.isFinite(shadowRadius))) {
    throw new RangeError(`Shadow radius must be positive and finite; received ${shadowRadius}`);
  }

  const previousFog: Fog | FogExp2 | null = scene.fog;
  const fog = new Fog(ARDENT_PALETTE.deepSea, fogNear, fogFar);
  scene.fog = fog;

  const group = new Group();
  group.name = 'Ardent/MaritimeLightRig';

  const key = new DirectionalLight(0xffd3a2, 2.65);
  key.name = 'Ardent/WarmKey';
  key.position.set(-16, 28, 12);
  key.castShadow = true;
  key.shadow.mapSize.set(options.shadowMapSize ?? 2048, options.shadowMapSize ?? 2048);
  key.shadow.camera.left = -shadowRadius;
  key.shadow.camera.right = shadowRadius;
  key.shadow.camera.top = shadowRadius;
  key.shadow.camera.bottom = -shadowRadius;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 72;
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 2;

  const fill = new DirectionalLight(0x88afba, 1.2);
  fill.name = 'Ardent/CoolFill';
  fill.position.set(14, 9, -18);

  const ambient = new HemisphereLight(0xb6ccc2, 0x2d4142, 1.45);
  ambient.name = 'Ardent/SkyGroundAmbient';

  key.target.name = 'Ardent/WarmKeyTarget';
  fill.target.name = 'Ardent/CoolFillTarget';
  group.add(key, key.target, fill, fill.target, ambient);
  scene.add(group);

  let disposed = false;
  return {
    group,
    key,
    fill,
    ambient,
    fog,
    follow(anchor: Vector3) {
      group.position.set(anchor.x, anchor.y, anchor.z);
      group.updateMatrixWorld();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.remove(group);
      key.shadow.map?.dispose();
      if (scene.fog === fog) scene.fog = previousFog;
    },
  };
}
