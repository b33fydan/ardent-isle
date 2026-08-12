import { Color, type ColorRepresentation } from 'three';

/**
 * Maritime and mineral color roles for Ardent Isle.
 *
 * World code should request a role instead of embedding a hex value. This keeps
 * landmarks, feedback, and the player visually related without coupling them
 * to a particular asset or surface-region implementation.
 */
export const ARDENT_PALETTE = Object.freeze({
  abyss: 0x102a2e,
  deepSea: 0x194447,
  tidePool: 0x2f6862,
  seaGlass: 0x78977a,
  saltFoam: 0xe8e1c5,
  stormSlate: 0x354b50,
  wetSlate: 0x2c4348,
  cinderStone: 0x607274,
  basalt: 0x17272c,
  granite: 0x687a78,
  quartz: 0xc7c2a8,
  dune: 0xad9874,
  ochre: 0xc18448,
  ember: 0xe4653f,
  beacon: 0xf1bd58,
  kelp: 0x314d3e,
  moss: 0x50694e,
  lichen: 0x81945d,
  ink: 0x0d181b,
  weatheredLeather: 0x584037,
  claySkin: 0xb88065,
} as const satisfies Readonly<Record<string, ColorRepresentation>>);

export type PaletteRole = keyof typeof ARDENT_PALETTE;

/** The face-value contract shared by every styled cuboid. */
export const CUBOID_FACE_TINT = Object.freeze({
  top: 1.0,
  x: 0.96,
  z: 0.9,
  bottom: 0.78,
  lowerContact: 0.9,
} as const);

export function paletteColor(role: PaletteRole, target = new Color()): Color {
  return target.set(ARDENT_PALETTE[role]);
}
