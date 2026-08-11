import {
  BoxGeometry,
  BufferAttribute,
  Color,
  Mesh,
  type BufferGeometry,
  type ColorRepresentation,
  type Material,
} from 'three';

import {
  ARDENT_PALETTE,
  CUBOID_FACE_TINT,
  type PaletteRole,
} from './palette.ts';

export interface CuboidGeometryOptions {
  /** Darken the lower vertices of vertical faces so blocks meet the ground. */
  readonly lowerContact?: boolean;
}

export interface CuboidMeshOptions extends CuboidGeometryOptions {
  readonly role: PaletteRole;
  readonly size?: readonly [x: number, y: number, z: number];
  readonly name?: string;
  readonly castShadow?: boolean;
  readonly receiveShadow?: boolean;
}

function faceTint(nx: number, ny: number, lowerVertex: boolean, lowerContact: boolean): number {
  let tint: number;
  if (ny > 0.5) {
    tint = CUBOID_FACE_TINT.top;
  } else if (ny < -0.5) {
    tint = CUBOID_FACE_TINT.bottom;
  } else if (Math.abs(nx) > 0.5) {
    tint = CUBOID_FACE_TINT.x;
  } else {
    tint = CUBOID_FACE_TINT.z;
  }

  if (lowerContact && Math.abs(ny) < 0.5 && lowerVertex) {
    tint *= CUBOID_FACE_TINT.lowerContact;
  }
  return tint;
}

/**
 * Build a unit cuboid with deterministic per-face vertex tinting.
 * Scaling the resulting mesh is the intended way to create other dimensions.
 */
export function createUnitCuboidGeometry(
  color: ColorRepresentation,
  options: CuboidGeometryOptions = {},
): BoxGeometry {
  const geometry = new BoxGeometry(1, 1, 1, 1, 1, 1);
  geometry.name = 'Ardent/StrictCuboid';
  geometry.clearGroups();

  const base = new Color(color);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const colors = new Float32Array(position.count * 3);

  for (let index = 0; index < position.count; index += 1) {
    const tint = faceTint(
      normal.getX(index),
      normal.getY(index),
      position.getY(index) < 0,
      options.lowerContact === true,
    );
    const offset = index * 3;
    colors[offset] = base.r * tint;
    colors[offset + 1] = base.g * tint;
    colors[offset + 2] = base.b * tint;
  }

  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.userData.ardentStyle = Object.freeze({
    primitive: 'strict-cuboid',
    faceTint: CUBOID_FACE_TINT,
    lowerContact: options.lowerContact === true,
  });
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Owns the small set of unit geometries shared by styled meshes. */
export class CuboidGeometryCache {
  readonly #geometries = new Map<string, BoxGeometry>();

  get(role: PaletteRole, options: CuboidGeometryOptions = {}): BoxGeometry {
    const lowerContact = options.lowerContact === true;
    const key = `${role}:${lowerContact ? 'contact' : 'flat'}`;
    let geometry = this.#geometries.get(key);
    if (geometry === undefined) {
      geometry = createUnitCuboidGeometry(ARDENT_PALETTE[role], { lowerContact });
      geometry.name = `Ardent/Cuboid/${role}/${lowerContact ? 'contact' : 'flat'}`;
      this.#geometries.set(key, geometry);
    }
    return geometry;
  }

  get size(): number {
    return this.#geometries.size;
  }

  dispose(): void {
    for (const geometry of this.#geometries.values()) {
      geometry.dispose();
    }
    this.#geometries.clear();
  }
}

function assertSize(size: readonly [number, number, number]): void {
  if (size.some((component) => !Number.isFinite(component) || component <= 0)) {
    throw new RangeError(`Cuboid size must contain three positive finite values; received ${size.join(', ')}`);
  }
}

export function createCuboidMesh(
  cache: CuboidGeometryCache,
  material: Material,
  options: CuboidMeshOptions,
): Mesh<BufferGeometry, Material> {
  const size = options.size ?? [1, 1, 1];
  assertSize(size);

  const mesh = new Mesh(cache.get(options.role, options), material);
  mesh.name = options.name ?? `Ardent/${options.role}Cuboid`;
  mesh.scale.set(size[0], size[1], size[2]);
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  mesh.userData.paletteRole = options.role;
  mesh.userData.strictVoxel = true;
  return mesh;
}

