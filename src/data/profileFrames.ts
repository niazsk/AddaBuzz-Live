import { GENERATED_FRAMES } from './generatedFrames';
import { INDIVIDUAL_FRAMES } from './individualFrames';

export interface ProfileFrame {
  id: string;
  name: string;
  price: number; // Coins; 0 = free default
  ring: string; // CSS border/box-shadow accent for the overlay
  image?: string; // optional PNG frame artwork (public URL) layered on top
  glow?: string; // optional glow accent color for the ring
  filter?: string; // optional CSS filter for hue-shifted artwork editions
  zoom?: number; // artwork size as a multiple of the avatar box (image only)
  offsetY?: number; // artwork vertical nudge, % of artwork height (image only)
  pattern?: 'double' | 'dashed'; // ring layering variant
  /** Gentle 3D sway animation when rendered (see .frame-3d in index.css). */
  animated3d?: boolean;
  description: string;
}

// Frames sold in the Store today.
export const PROFILE_FRAMES: ProfileFrame[] = [
  { id: 'none', name: 'No Frame', price: 0, ring: 'transparent', description: 'Default, no frame' },
  ...GENERATED_FRAMES,
];

// Artwork frames sold earlier. Kept only so purchases made back then stay
// owned and keep rendering forever — they are not re-listed for sale.
export const LEGACY_FRAMES: ProfileFrame[] = INDIVIDUAL_FRAMES;

export const ALL_PROFILE_FRAMES: ProfileFrame[] = [...PROFILE_FRAMES, ...LEGACY_FRAMES];

export const PROFILE_FRAME_BY_ID = new Map(ALL_PROFILE_FRAMES.map((f) => [f.id, f]));

export function getFrameById(frameId: string): ProfileFrame | undefined {
  return PROFILE_FRAME_BY_ID.get(frameId);
}

export const FRAME_CHANGE_EVENT = 'addabuzz:profile-frame-changed';

const ownedKey = (uid: string) => `addabuzz.frames.owned.${uid}`;
const equippedKey = (uid: string) => `addabuzz.frames.equipped.${uid}`;

function readList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function getOwnedFrames(uid: string): string[] {
  return Array.from(new Set(['none', ...readList(ownedKey(uid))]));
}

export function isFrameOwned(uid: string, frameId: string): boolean {
  return frameId === 'none' || getOwnedFrames(uid).includes(frameId);
}

export function addOwnedFrame(uid: string, frameId: string): void {
  const owned = getOwnedFrames(uid);
  if (!owned.includes(frameId)) {
    owned.push(frameId);
    try {
      localStorage.setItem(ownedKey(uid), JSON.stringify(owned));
    } catch {
      /* ignore quota */
    }
  }
}

export function getEquippedFrame(uid: string): string {
  try {
    const raw = localStorage.getItem(equippedKey(uid)) || 'none';
    // Removed/legacy frame ids resolve safely to the default frame.
    return raw === 'none' || PROFILE_FRAME_BY_ID.has(raw) ? raw : 'none';
  } catch {
    return 'none';
  }
}

export function setEquippedFrame(uid: string, frameId: string): void {
  try {
    localStorage.setItem(equippedKey(uid), frameId);
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new CustomEvent(FRAME_CHANGE_EVENT, { detail: { uid, frameId } }));
  } catch {
    /* ignore */
  }
}

/** Replace the owned list (server copy) while always keeping the free default. */
export function setOwnedFrames(uid: string, frameIds: string[]): void {
  const merged = Array.from(new Set(['none', ...getOwnedFrames(uid), ...frameIds]));
  try {
    localStorage.setItem(ownedKey(uid), JSON.stringify(merged));
  } catch {
    /* ignore quota */
  }
}

/** Merge server-owned ids into local state; returns the merged list. */
export function mergeOwnedFrames(uid: string, frameIds: string[]): string[] {
  setOwnedFrames(uid, frameIds);
  return getOwnedFrames(uid);
}

/**
 * Hydrate local ownership/equipped state from the user's Firestore profile.
 * Purchases are permanent: once a frame id is on the profile it stays owned
 * across reinstall/device changes and never has to be bought again.
 */
export function syncFrameStateFromServer(
  uid: string,
  server: { frameId?: string | null; ownedFrameIds?: string[] | null }
): void {
  if (Array.isArray(server.ownedFrameIds) && server.ownedFrameIds.length > 0) {
    mergeOwnedFrames(uid, server.ownedFrameIds.filter((id) => typeof id === 'string' && id));
  }
  const serverEquipped = typeof server.frameId === 'string' ? server.frameId : '';
  const localEquipped = getEquippedFrame(uid);
  const localValid = localEquipped === 'none' || PROFILE_FRAME_BY_ID.has(localEquipped);
  if (serverEquipped && PROFILE_FRAME_BY_ID.has(serverEquipped) && !localValid) {
    try {
      localStorage.setItem(equippedKey(uid), serverEquipped);
    } catch {
      /* ignore */
    }
  }
}

