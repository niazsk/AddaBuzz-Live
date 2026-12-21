import type { ProfileFrame } from './profileFrames';

// Legacy individual artwork frames were removed: their PNGs shipped with an
// opaque center (instead of a transparent opening), so they covered the
// avatar instead of framing it. The catalog stays empty on purpose; any
// previously-owned id simply renders no overlay.
export const INDIVIDUAL_FRAMES: ProfileFrame[] = [];
