import type { CSSProperties } from 'react';

// Studio-light placeholders stand in for photography until real images are uploaded.

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channel(c: number) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function isDark(hex: string): boolean {
  return luminance(hex) < 0.18;
}

function mix(hex: string, withHex: string, amount: number): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(withHex);
  const out = a.map((v, i) => Math.round(v + (b[i]! - v) * amount));
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** A studio-gradient background derived from a garment colour. */
export function placeholderStyle(colourHex: string): CSSProperties {
  if (isDark(colourHex)) {
    return { background: 'radial-gradient(110% 80% at 50% 30%, #3B3937 0%, #1C1B1A 100%)' };
  }
  const base = mix(colourHex, '#D9D5CE', 0.35);
  return { background: `radial-gradient(110% 80% at 50% 30%, ${mix(base, '#FFFFFF', 0.45)} 0%, ${base} 100%)` };
}

export const STUDIO_LIGHT: CSSProperties = {
  background: 'radial-gradient(110% 80% at 50% 30%, #EDEAE5 0%, #D9D5CE 100%)',
};
export const STUDIO_DARK: CSSProperties = {
  background: 'radial-gradient(110% 80% at 50% 30%, #3B3937 0%, #1C1B1A 100%)',
};
export const STUDIO_STONE: CSSProperties = {
  background: 'radial-gradient(110% 80% at 50% 30%, #E4DFD7 0%, #CBC5BC 100%)',
};
