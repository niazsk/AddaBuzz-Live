import type { ProfileFrame } from './profileFrames';

// 90 ornate artwork frames: 10 designs x 9 color editions.
// Each design is a transparent PNG ring artwork (public/frames/modern/<key>.png);
// editions beyond the first reuse the artwork with a CSS hue-rotate filter.

export interface FrameDesign {
  key: string;
  name: string;
  accent: string;
  zoom: number; // artwork / avatar size ratio (opening hugs the avatar edge)
  offsetY: number; // % of artwork height; centers the artwork's opening on the avatar
}

export const FRAME_DESIGNS: FrameDesign[] = [
  { key: 'royal', name: 'Royal', accent: '#F59E0B', zoom: 1.61, offsetY: -2.5 },
  { key: 'neon', name: 'Neon', accent: '#8B5CF6', zoom: 1.44, offsetY: 1.0 },
  { key: 'sakura', name: 'Sakura', accent: '#F9A8D4', zoom: 1.52, offsetY: 0 },
  { key: 'dragon', name: 'Dragon', accent: '#F97316', zoom: 1.39, offsetY: 3.9 },
  { key: 'crystal', name: 'Crystal', accent: '#7DD3FC', zoom: 1.46, offsetY: 2.8 },
  { key: 'angel', name: 'Angel', accent: '#E2E8F0', zoom: 1.61, offsetY: 2.3 },
  { key: 'jade', name: 'Jade', accent: '#10B981', zoom: 1.38, offsetY: 1.8 },
  { key: 'cyber', name: 'Cyber', accent: '#22D3EE', zoom: 1.28, offsetY: 0.3 },
  { key: 'cosmic', name: 'Cosmic', accent: '#818CF8', zoom: 1.42, offsetY: 2.2 },
  { key: 'heart', name: 'Heart', accent: '#F43F5E', zoom: 1.44, offsetY: 0.5 },
];

const EDITION_LABELS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
const EDITION_HUES = [0, 40, 80, 120, 160, 200, 240, 280, 320];

function rotateHue(hex: string, deg: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  h = (h + deg) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rr = 0;
  let gg = 0;
  let bb = 0;
  if (h < 60) { rr = c; gg = x; }
  else if (h < 120) { rr = x; gg = c; }
  else if (h < 180) { gg = c; bb = x; }
  else if (h < 240) { gg = x; bb = c; }
  else if (h < 300) { rr = x; bb = c; }
  else { rr = c; bb = x; }
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${to(rr)}${to(gg)}${to(bb)}`;
}

export const GENERATED_FRAMES: ProfileFrame[] = FRAME_DESIGNS.flatMap((design, di) =>
  EDITION_LABELS.map((label, ei) => {
    const hue = EDITION_HUES[ei];
    return {
      id: `art_${design.key}_${ei + 1}`,
      name: `${design.name} ${label}`,
      price: 10000 + di * 900 + ei * 550,
      ring: design.accent,
      glow: rotateHue(design.accent, hue),
      image: `/frames/modern/${design.key}.png`,
      filter: hue === 0 ? undefined : `hue-rotate(${hue}deg) saturate(1.08)`,
      zoom: design.zoom,
      offsetY: design.offsetY,
      description: `Ornate ${design.name.toLowerCase()} frame, edition ${ei + 1} of 9`,
    };
  })
);