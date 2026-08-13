export interface CameraPoint3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface GrappleCameraRoutePad {
  readonly id: string;
  readonly position: CameraPoint3;
}

export interface GrappleCameraRouteAnchor {
  readonly id: string;
  readonly socket: CameraPoint3;
  readonly landing: CameraPoint3;
}

export interface NearbyGrappleRouteComposition {
  readonly pads: readonly GrappleCameraRoutePad[];
  readonly anchors: readonly GrappleCameraRouteAnchor[];
}

export const GROUNDED_ROUTE_CAMERA = Object.freeze({
  fullInfluenceRadius: 9,
  activationRadius: 13,
  maximumPull: 3.5,
});

export type GrappleCameraActionState =
  | 'grounded'
  | 'seeking'
  | 'firing'
  | 'pulling'
  | 'landing'
  | 'falling'
  | 'recovering'
  | 'attackwindup'
  | 'attackactive'
  | 'attackrecovery'
  | 'dodging'
  | 'hitstun';

export interface GrappleCameraCompositionInput {
  readonly state: GrappleCameraActionState;
  readonly player: CameraPoint3;
  readonly socket?: CameraPoint3 | null;
  readonly landing?: CameraPoint3 | null;
  readonly recovery?: CameraPoint3 | null;
  /** Authored route facts only; this is never a selected-target result. */
  readonly nearbyRoute?: NearbyGrappleRouteComposition | null;
}

/** Pure composition rule; target selection never receives this output. */
export function resolveGrappleCameraAnchor(input: GrappleCameraCompositionInput): CameraPoint3 {
  if (input.state === 'seeking' && input.socket) {
    return pullToward(input.player, input.socket, 3.5, 0.42);
  }
  if ((input.state === 'firing' || input.state === 'pulling') && input.landing) {
    return pullToward(input.player, input.landing, 3.5, 0.46);
  }
  if ((input.state === 'falling' || input.state === 'recovering') && input.recovery) {
    return pullToward(input.player, input.recovery, 2.25, 0.36);
  }
  if (input.state === 'grounded' && input.nearbyRoute) {
    return resolveGroundedRouteCameraAnchor(input.player, input.nearbyRoute)
      ?? freezePoint(input.player.x, input.player.y, input.player.z);
  }
  return freezePoint(input.player.x, input.player.y, input.player.z);
}

/**
 * Gives a nearby authored traversal beat camera ownership before the player
 * selects anything. The deterministic departure is the anchor whose landing
 * is farthest from the nearest pad; route-array order cannot change framing.
 */
export function resolveGroundedRouteCameraAnchor(
  player: CameraPoint3,
  route: NearbyGrappleRouteComposition,
): CameraPoint3 | null {
  const nearestPad = [...route.pads]
    .map((pad) => ({ pad, distance: horizontalDistance(player, pad.position) }))
    .sort((left, right) => left.distance - right.distance || compareIds(left.pad.id, right.pad.id))[0];
  if (!nearestPad || nearestPad.distance >= GROUNDED_ROUTE_CAMERA.activationRadius) return null;

  const departure = [...route.anchors]
    .map((anchor) => ({
      anchor,
      landingDistance: horizontalDistance(nearestPad.pad.position, anchor.landing),
    }))
    .sort((left, right) => (
      right.landingDistance - left.landingDistance
      || compareIds(left.anchor.id, right.anchor.id)
    ))[0];
  if (!departure) return null;

  const frameCenter = freezePoint(
    (player.x + departure.anchor.socket.x + departure.anchor.landing.x) / 3,
    (player.y + departure.anchor.socket.y + departure.anchor.landing.y) / 3,
    (player.z + departure.anchor.socket.z + departure.anchor.landing.z) / 3,
  );
  const framed = pullToward(player, frameCenter, GROUNDED_ROUTE_CAMERA.maximumPull, 1);
  const influence = resolveGroundedRouteInfluence(nearestPad.distance);
  return freezePoint(
    player.x + (framed.x - player.x) * influence,
    player.y + (framed.y - player.y) * influence,
    player.z + (framed.z - player.z) * influence,
  );
}

export function resolveGroundedRouteInfluence(distance: number): number {
  if (distance <= GROUNDED_ROUTE_CAMERA.fullInfluenceRadius) return 1;
  if (distance >= GROUNDED_ROUTE_CAMERA.activationRadius) return 0;
  const amount = (
    distance - GROUNDED_ROUTE_CAMERA.fullInfluenceRadius
  ) / (
    GROUNDED_ROUTE_CAMERA.activationRadius - GROUNDED_ROUTE_CAMERA.fullInfluenceRadius
  );
  const eased = amount * amount * (3 - 2 * amount);
  return 1 - eased;
}

function pullToward(
  player: CameraPoint3,
  destination: CameraPoint3,
  maximumDistance: number,
  weight: number,
): CameraPoint3 {
  const dx = destination.x - player.x;
  const dy = destination.y - player.y;
  const dz = destination.z - player.z;
  const desiredX = dx * weight;
  const desiredY = dy * weight;
  const desiredZ = dz * weight;
  const length = Math.hypot(desiredX, desiredY, desiredZ);
  const scale = length > maximumDistance ? maximumDistance / length : 1;
  return freezePoint(
    player.x + desiredX * scale,
    player.y + desiredY * scale,
    player.z + desiredZ * scale,
  );
}

function horizontalDistance(left: CameraPoint3, right: CameraPoint3): number {
  return Math.hypot(right.x - left.x, right.z - left.z);
}

function compareIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function freezePoint(x: number, y: number, z: number): CameraPoint3 {
  return Object.freeze({ x, y, z });
}
