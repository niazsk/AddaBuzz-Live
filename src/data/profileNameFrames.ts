// Ornate VIP name-plate frames (SVIP banner style) shown behind the profile name.
// 10 artwork designs x 3 hue editions = 30 frames.

export interface ProfileNameFrame {
  id: string;
  name: string;
  price: number; // Coins
  image: string; // transparent PNG plaque artwork (public URL)
  accent: string;
  filter?: string; // CSS filter for hue-shifted editions
  description: string;
}

interface NamePlateDesign {
  key: string;
  name: string;
  accent: string;
}

const NAME_PLATE_DESIGNS: NamePlateDesign[] = [
  { key: 'jade', name: 'Jade Crest', accent: '#10B981' },
  { key: 'frostwolf', name: 'Frost Wolf', accent: '#7DD3FC' },
  { key: 'goldtiger', name: 'Gold Tiger', accent: '#F59E0B' },
  { key: 'phoenix', name: 'Ember Phoenix', accent: '#F97316' },
  { key: 'lion', name: 'Royal Lion', accent: '#84CC16' },
  { key: 'onyxdragon', name: 'Onyx Dragon', accent: '#A855F7' },
  { key: 'peacock', name: 'Peacock Dream', accent: '#F9A8D4' },
  { key: 'seadrake', name: 'Sea Drake', accent: '#38BDF8' },
  { key: 'silverangel', name: 'Silver Angel', accent: '#E2E8F0' },
  { key: 'crownjewel', name: 'Crown Jewel', accent: '#F43F5E' },
];

const EDITIONS = [
  { label: 'I', hue: 0 },
  { label: 'II', hue: 120 },
  { label: 'III', hue: 240 },
];

export const PROFILE_NAME_FRAMES: ProfileNameFrame[] = NAME_PLATE_DESIGNS.flatMap((base, bi) =>
  EDITIONS.map((edition, ei) => ({
    id: `plate_${base.key}_${ei + 1}`,
    name: `${base.name} ${edition.label}`,
    price: 50000 + bi * 3500 + ei * 2500,
    image: `/frames/nameframes/${base.key}.png`,
    accent: base.accent,
    filter: edition.hue === 0 ? undefined : `hue-rotate(${edition.hue}deg) saturate(1.1)`,
    description: `${base.name} name plate, edition ${ei + 1} of 3`,
  }))
);

export const PROFILE_NAME_FRAME_BY_ID = new Map(PROFILE_NAME_FRAMES.map((f) => [f.id, f]));

export const NAME_FRAME_CHANGE_EVENT = 'addabuzz:profile-name-frame-changed';

const ownedKey = (uid: string) => `addabuzz.nameframes.owned.${uid}`;
const equippedKey = (uid: string) => `addabuzz.nameframes.equipped.${uid}`;

function readList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function getNameFramesOwned(uid: string): string[] {
  return Array.from(new Set(['none', ...readList(ownedKey(uid))]));
}

export function isNameFrameOwned(uid: string, frameId: string): boolean {
  return frameId === 'none' || getNameFramesOwned(uid).includes(frameId);
}

export function addOwnedNameFrame(uid: string, frameId: string): void {
  const owned = getNameFramesOwned(uid);
  if (!owned.includes(frameId)) {
    owned.push(frameId);
    try {
      localStorage.setItem(ownedKey(uid), JSON.stringify(owned));
    } catch {
      /* ignore quota */
    }
  }
}

export function getEquippedNameFrame(uid: string): string {
  try {
    const raw = localStorage.getItem(equippedKey(uid)) || 'none';
    // Removed/legacy name-frame ids resolve safely to the default.
    return raw === 'none' || PROFILE_NAME_FRAME_BY_ID.has(raw) ? raw : 'none';
  } catch {
    return 'none';
  }
}

export function setEquippedNameFrame(uid: string, frameId: string): void {
  try {
    localStorage.setItem(equippedKey(uid), frameId);
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new CustomEvent(NAME_FRAME_CHANGE_EVENT, { detail: { uid, frameId } }));
  } catch {
    /* ignore */
  }
}

/** Replace the owned list (server copy) while always keeping the free default. */
export function setOwnedNameFrames(uid: string, frameIds: string[]): void {
  const merged = Array.from(new Set(['none', ...getNameFramesOwned(uid), ...frameIds]));
  try {
    localStorage.setItem(ownedKey(uid), JSON.stringify(merged));
  } catch {
    /* ignore quota */
  }
}

export function mergeOwnedNameFrames(uid: string, frameIds: string[]): string[] {
  setOwnedNameFrames(uid, frameIds);
  return getNameFramesOwned(uid);
}

/** Hydrate local name-frame state from the user's Firestore profile. */
export function syncNameFrameStateFromServer(
  uid: string,
  server: { nameFrameId?: string | null; ownedNameFrameIds?: string[] | null }
): void {
  if (Array.isArray(server.ownedNameFrameIds) && server.ownedNameFrameIds.length > 0) {
    mergeOwnedNameFrames(uid, server.ownedNameFrameIds.filter((id) => typeof id === 'string' && id));
  }
  const serverEquipped = typeof server.nameFrameId === 'string' ? server.nameFrameId : '';
  const localEquipped = getEquippedNameFrame(uid);
  const localValid = localEquipped === 'none' || PROFILE_NAME_FRAME_BY_ID.has(localEquipped);
  if (serverEquipped && PROFILE_NAME_FRAME_BY_ID.has(serverEquipped) && !localValid) {
    try {
      localStorage.setItem(equippedKey(uid), serverEquipped);
    } catch {
      /* ignore */
    }
  }
}
