import { GENERATED_FRAMES } from './generatedFrames';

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
  description: string;
}

// Stylish profile frames purchasable with Coins in the Store (10k Coins+).
export const PROFILE_FRAMES: ProfileFrame[] = [
  { id: 'none', name: 'No Frame', price: 0, ring: 'transparent', description: 'Default, no frame' },
  ...GENERATED_FRAMES,
];

export const PROFILE_FRAME_BY_ID = new Map(PROFILE_FRAMES.map((f) => [f.id, f]));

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
    return localStorage.getItem(equippedKey(uid)) || 'none';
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
