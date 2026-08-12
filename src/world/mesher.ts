import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { ARDENT_PALETTE } from "../style/palette.ts";
import { MAX_VOXEL_Y, WORLD_FLOOR_Y } from "./constants.ts";
import { createVoxelSampler } from "./generator.ts";
import { valueNoise2D } from "./hash.ts";
import type {
  ChunkData,
  VoxelMaterialRole,
  VoxelSampler,
  VoxelSample,
  WorldSeed,
} from "./types.ts";

export const MATERIAL_BASE_COLORS: Readonly<Record<VoxelMaterialRole, number>> = Object.freeze({
  bedrock: ARDENT_PALETTE.basalt,
  earth: ARDENT_PALETTE.weatheredLeather,
  grass: ARDENT_PALETTE.seaGlass,
  heath: ARDENT_PALETTE.granite,
  moss: ARDENT_PALETTE.moss,
  sand: ARDENT_PALETTE.dune,
  path: ARDENT_PALETTE.ochre,
  stone: ARDENT_PALETTE.stormSlate,
  "pale-stone": ARDENT_PALETTE.quartz,
  "dark-stone": ARDENT_PALETTE.wetSlate,
  "cinder-stone": ARDENT_PALETTE.cinderStone,
  "dark-wood": ARDENT_PALETTE.weatheredLeather,
  leaf: ARDENT_PALETTE.kelp,
  ember: ARDENT_PALETTE.ember,
});

export interface MaterialColorWeathering {
  readonly valueMin: number;
  readonly valueMax: number;
  readonly patinaMin: number;
  readonly patinaMax: number;
  readonly patinaColor: number;
  /** Maximum low-amplitude Y-band offset, already included in the value bounds. */
  readonly strata: number;
}

type WeatheringBand = 0 | 1 | 2;

interface ColorTerrace {
  readonly value: readonly [number, number, number];
  readonly patina: readonly [number, number, number];
}

function terrace(
  value: ColorTerrace["value"],
  patina: ColorTerrace["patina"],
): Readonly<ColorTerrace> {
  return Object.freeze({ value: Object.freeze(value), patina: Object.freeze(patina) });
}

/**
 * Eleven-cell fields survive the isometric camera's normal exploration scale.
 * Quantizing those fields gives terrain three broad mineral/vegetation values
 * without introducing cell-by-cell speckle or another rendering resource.
 */
export const SURFACE_COLOR_TERRACES = Object.freeze({
  grass: terrace([0.82, 1, 1.18], [0.025, 0.085, 0.16]),
  heath: terrace([0.84, 1, 1.16], [0.02, 0.075, 0.14]),
  moss: terrace([0.82, 1, 1.18], [0.025, 0.085, 0.16]),
  sand: terrace([0.9, 1, 1.1], [0.01, 0.05, 0.09]),
  path: terrace([0.92, 1, 1.09], [0.01, 0.04, 0.075]),
} as const satisfies Readonly<Partial<Record<VoxelMaterialRole, Readonly<ColorTerrace>>>>);

const CINDER_COURSE_TERRACE = terrace([0.86, 1.02, 1.2], [0.04, 0.1, 0.18]);
const CROWN_DARK_TERRACE = terrace([0.9, 1.08, 1.25], [0.04, 0.12, 0.2]);
const TERRACE_SCALE = 11;
const TERRACE_LOW_THRESHOLD = 0.42;
const TERRACE_HIGH_THRESHOLD = 0.6;
const TERRACE_PATINA_FINE_AMPLITUDE = 0.012;

function weathering(
  valueMin: number,
  valueMax: number,
  patinaMin: number,
  patinaMax: number,
  patinaColor: number,
  strata = 0,
): Readonly<MaterialColorWeathering> {
  return Object.freeze({ valueMin, valueMax, patinaMin, patinaMax, patinaColor, strata });
}

/**
 * Restrained role-specific color envelopes. These affect only the existing
 * vertex-color attribute: they do not allocate materials, objects, or draws.
 */
export const MATERIAL_COLOR_WEATHERING: Readonly<Record<VoxelMaterialRole, Readonly<MaterialColorWeathering>>> =
  Object.freeze({
    bedrock: weathering(0.97, 1.05, 0.01, 0.05, ARDENT_PALETTE.stormSlate, 0.015),
    earth: weathering(0.93, 1.07, 0.01, 0.07, ARDENT_PALETTE.ochre, 0.018),
    grass: weathering(0.82, 1.18, 0.013, 0.172, ARDENT_PALETTE.lichen),
    heath: weathering(0.84, 1.16, 0.008, 0.152, ARDENT_PALETTE.lichen),
    moss: weathering(0.82, 1.18, 0.013, 0.172, ARDENT_PALETTE.lichen),
    sand: weathering(0.9, 1.1, 0, 0.102, ARDENT_PALETTE.saltFoam),
    path: weathering(0.92, 1.09, 0, 0.087, ARDENT_PALETTE.dune),
    stone: weathering(0.94, 1.1, 0.02, 0.1, ARDENT_PALETTE.granite, 0.018),
    "pale-stone": weathering(0.97, 1.06, 0.01, 0.045, ARDENT_PALETTE.saltFoam, 0.012),
    "dark-stone": weathering(0.9, 1.25, 0.028, 0.212, ARDENT_PALETTE.granite, 0.035),
    "cinder-stone": weathering(0.86, 1.2, 0.028, 0.192, ARDENT_PALETTE.granite, 0.025),
    "dark-wood": weathering(0.94, 1.08, 0.01, 0.055, ARDENT_PALETTE.dune, 0.022),
    leaf: weathering(0.98, 1.12, 0.025, 0.1, ARDENT_PALETTE.moss, 0.018),
    ember: weathering(0.99, 1.04, 0.01, 0.035, ARDENT_PALETTE.beacon),
  });

const PATINA_COLORS: Readonly<Record<VoxelMaterialRole, Color>> = Object.freeze(
  Object.fromEntries(
    Object.entries(MATERIAL_COLOR_WEATHERING).map(([role, profile]) => [
      role,
      new Color(profile.patinaColor),
    ]),
  ) as Record<VoxelMaterialRole, Color>,
);

export interface VoxelWeatheringSample {
  readonly valueScale: number;
  readonly patinaMix: number;
  /** Three deliberate broad-field or masonry-course values at normal scale. */
  readonly valueBand: WeatheringBand;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(start: number, end: number, amount: number): number {
  return start + (end - start) * amount;
}

function weatheringBand(field: number): WeatheringBand {
  if (field < TERRACE_LOW_THRESHOLD) return 0;
  if (field < TERRACE_HIGH_THRESHOLD) return 1;
  return 2;
}

function cinderCourseBand(y: number): WeatheringBand {
  if (y <= 10) return 0;
  if (y <= 13) return 1;
  return 2;
}

/**
 * Pure coordinate weathering: no mutable PRNG and no chunk-local term. Two
 * smooth fields create broad exposure and close patina rather than speckle.
 */
export function sampleVoxelWeathering(
  seed: WorldSeed,
  worldX: number,
  y: number,
  worldZ: number,
  voxel: Pick<VoxelSample, "material" | "source" | "landmarkId">,
): Readonly<VoxelWeatheringSample> {
  const profile = MATERIAL_COLOR_WEATHERING[voxel.material];
  const salt = `${voxel.source}:${voxel.material}`;
  const surfaceTerrace = voxel.source === "terrain"
    ? SURFACE_COLOR_TERRACES[voxel.material as keyof typeof SURFACE_COLOR_TERRACES]
    : undefined;
  const isCinderCrown = voxel.source === "landmark" && voxel.landmarkId === "cinder-crown";
  const crownTerrace = isCinderCrown && voxel.material === "dark-stone"
    ? CROWN_DARK_TERRACE
    : isCinderCrown && voxel.material === "cinder-stone"
      ? CINDER_COURSE_TERRACE
      : undefined;
  const activeTerrace = surfaceTerrace ?? crownTerrace;
  const broad = valueNoise2D(
    seed,
    worldX,
    worldZ,
    activeTerrace ? TERRACE_SCALE : 18,
    activeTerrace ? `weather:terrace:${salt}` : `weather:broad:${salt}`,
  );
  const fine = valueNoise2D(seed, worldX, worldZ, 5, `weather:fine:${salt}`);

  if (activeTerrace) {
    const fieldBand = weatheringBand(broad);
    const valueBand = isCinderCrown && voxel.material === "cinder-stone"
      ? cinderCourseBand(y)
      : fieldBand;
    const patinaMix = activeTerrace.patina[fieldBand]
      + (fine * 2 - 1) * TERRACE_PATINA_FINE_AMPLITUDE;
    return Object.freeze({
      valueScale: activeTerrace.value[valueBand],
      patinaMix: clamp(patinaMix, profile.patinaMin, profile.patinaMax),
      valueBand,
    });
  }

  const exposure = broad * 0.68 + fine * 0.32;
  const patinaField = broad * 0.35 + fine * 0.65;
  // Keep the pre-terrace dark-stone envelope for every other monument. Only
  // the Crown is allowed to use the wider lower-mass contrast above.
  const smoothValueMin = voxel.material === "dark-stone" ? 1 : profile.valueMin;
  const smoothValueMax = voxel.material === "dark-stone" ? 1.14 : profile.valueMax;
  const smoothPatinaMin = voxel.material === "dark-stone" ? 0.04 : profile.patinaMin;
  const smoothPatinaMax = voxel.material === "dark-stone" ? 0.12 : profile.patinaMax;
  const safeMin = smoothValueMin + profile.strata;
  const safeMax = smoothValueMax - profile.strata;
  const strataField = valueNoise2D(
    seed,
    worldX + y * 7,
    worldZ - y * 5,
    11,
    `weather:strata:${salt}`,
  );
  const strataOffset = (strataField * 2 - 1) * profile.strata;

  return Object.freeze({
    valueScale: clamp(
      lerp(safeMin, safeMax, exposure) + strataOffset,
      smoothValueMin,
      smoothValueMax,
    ),
    patinaMix: lerp(smoothPatinaMin, smoothPatinaMax, patinaField),
    valueBand: weatheringBand(exposure),
  });
}

/** Bakes the stable weathering envelope into an existing geometry color. */
export function sampleVoxelColor(
  seed: WorldSeed,
  worldX: number,
  y: number,
  worldZ: number,
  voxel: Pick<VoxelSample, "material" | "source" | "landmarkId">,
  target = new Color(),
): Color {
  const sampled = sampleVoxelWeathering(seed, worldX, y, worldZ, voxel);
  return target
    .set(MATERIAL_BASE_COLORS[voxel.material])
    .lerp(PATINA_COLORS[voxel.material], sampled.patinaMix)
    .multiplyScalar(sampled.valueScale);
}

interface FaceDefinition {
  readonly normal: readonly [number, number, number];
  readonly neighbor: readonly [number, number, number];
  readonly tint: number;
  readonly corners: readonly (readonly [number, number, number])[];
}

function face(
  normal: FaceDefinition["normal"],
  neighbor: FaceDefinition["neighbor"],
  tint: number,
  corners: FaceDefinition["corners"],
): FaceDefinition {
  return Object.freeze({ normal, neighbor, tint, corners });
}

const FACES: readonly FaceDefinition[] = Object.freeze([
  // Every plane retains an authored value. Lighting adds atmosphere without
  // turning the away faces into black, unreadable trenches.
  face([1, 0, 0], [1, 0, 0], 0.94, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]),
  face([-1, 0, 0], [-1, 0, 0], 0.82, [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]),
  face([0, 1, 0], [0, 1, 0], 1.04, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]),
  face([0, -1, 0], [0, -1, 0], 0.76, [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]),
  face([0, 0, 1], [0, 0, 1], 0.9, [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]),
  face([0, 0, -1], [0, 0, -1], 0.8, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]),
]);

export interface ChunkGeometryStats {
  readonly solidVoxelCount: number;
  readonly exposedFaceCount: number;
  readonly triangleCount: number;
  readonly vertexCount: number;
}

/**
 * Emits one non-interleaved BufferGeometry for the chunk. Coordinates are local
 * to the chunk origin, so consumers position one Mesh at `chunk.origin`.
 */
export function buildChunkGeometry(
  chunk: ChunkData,
  sampler: VoxelSampler = createVoxelSampler(chunk.seed),
): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const weatheredColor = new Color();
  const faceColor = new Color();
  let solidVoxelCount = 0;
  let exposedFaceCount = 0;

  for (let localZ = 0; localZ < chunk.size; localZ += 1) {
    for (let localX = 0; localX < chunk.size; localX += 1) {
      const worldX = chunk.origin.x + localX;
      const worldZ = chunk.origin.z + localZ;
      for (let y = WORLD_FLOOR_Y; y <= MAX_VOXEL_Y; y += 1) {
        const voxel = sampler(worldX, y, worldZ);
        if (!voxel) continue;
        solidVoxelCount += 1;

        let exposedFaceMask = 0;
        for (let faceIndex = 0; faceIndex < FACES.length; faceIndex += 1) {
          const face = FACES[faceIndex]!;
          const [neighborX, neighborY, neighborZ] = face.neighbor;
          if (!sampler(worldX + neighborX, y + neighborY, worldZ + neighborZ)) {
            exposedFaceMask |= 1 << faceIndex;
          }
        }
        if (exposedFaceMask === 0) continue;

        // Buried voxels still count toward mesh statistics, but only emitted
        // voxels pay for deterministic color sampling.
        sampleVoxelColor(chunk.seed, worldX, y, worldZ, voxel, weatheredColor);

        for (let faceIndex = 0; faceIndex < FACES.length; faceIndex += 1) {
          if ((exposedFaceMask & (1 << faceIndex)) === 0) continue;
          const face = FACES[faceIndex]!;

          const vertexOffset = positions.length / 3;
          faceColor.copy(weatheredColor).multiplyScalar(face.tint);
          for (const corner of face.corners) {
            positions.push(localX + corner[0], y + corner[1], localZ + corner[2]);
            normals.push(face.normal[0], face.normal[1], face.normal[2]);
            colors.push(faceColor.r, faceColor.g, faceColor.b);
          }
          indices.push(
            vertexOffset,
            vertexOffset + 1,
            vertexOffset + 2,
            vertexOffset,
            vertexOffset + 2,
            vertexOffset + 3,
          );
          exposedFaceCount += 1;
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const stats: ChunkGeometryStats = Object.freeze({
    solidVoxelCount,
    exposedFaceCount,
    triangleCount: indices.length / 3,
    vertexCount: positions.length / 3,
  });
  geometry.userData = {
    ...geometry.userData,
    chunkKey: chunk.key,
    chunkOrigin: Object.freeze({ ...chunk.origin }),
    stats,
  };
  return geometry;
}

export function getChunkGeometryStats(geometry: BufferGeometry): ChunkGeometryStats | null {
  const stats = geometry.userData.stats as ChunkGeometryStats | undefined;
  return stats ?? null;
}
