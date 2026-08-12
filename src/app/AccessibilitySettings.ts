import type { GrappleInteractionMode } from '../player/Input.ts';

export const ACCESSIBILITY_STORAGE_KEY = 'ardent-isle.slice-2a.accessibility';

export interface AccessibilitySettings {
  readonly grappleMode: GrappleInteractionMode;
  readonly muted: boolean;
  readonly reduceCameraMotion: boolean;
  readonly grapplePromptSeen: boolean;
}

export interface AccessibilityStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type PromptInputSource = 'keyboard' | 'gamepad';

export function loadAccessibilitySettings(
  storage: AccessibilityStorage | null,
  prefersReducedMotion: boolean,
): AccessibilitySettings {
  const defaults = createDefaults(prefersReducedMotion);
  if (!storage) return defaults;
  try {
    const serialized = storage.getItem(ACCESSIBILITY_STORAGE_KEY);
    if (!serialized) return defaults;
    const value = JSON.parse(serialized) as Partial<AccessibilitySettings>;
    if (
      (value.grappleMode !== 'hold' && value.grappleMode !== 'toggle')
      || typeof value.muted !== 'boolean'
      || typeof value.reduceCameraMotion !== 'boolean'
      || typeof value.grapplePromptSeen !== 'boolean'
    ) return defaults;
    return Object.freeze({
      grappleMode: value.grappleMode,
      muted: value.muted,
      reduceCameraMotion: value.reduceCameraMotion,
      grapplePromptSeen: value.grapplePromptSeen,
    });
  } catch {
    return defaults;
  }
}

export function saveAccessibilitySettings(
  storage: AccessibilityStorage | null,
  settings: AccessibilitySettings,
): void {
  if (!storage) return;
  try {
    storage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Preferences are optional presentation state; in-memory values remain valid.
  }
}

export function getGrapplePromptText(
  source: PromptInputSource,
  mode: GrappleInteractionMode,
): string {
  const control = source === 'gamepad' ? 'R2' : 'Space';
  return mode === 'toggle'
    ? `Press ${control} to attach · press again to release`
    : `Hold ${control} to retrieve`;
}

function createDefaults(prefersReducedMotion: boolean): AccessibilitySettings {
  return Object.freeze({
    grappleMode: 'hold',
    muted: false,
    reduceCameraMotion: prefersReducedMotion,
    grapplePromptSeen: false,
  });
}
