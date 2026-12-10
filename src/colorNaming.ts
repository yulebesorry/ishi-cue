// Typed wrapper around extension/colornames.js, so the web app and the Chrome
// extension name colors with exactly the same list and math.
import '../extension/colornames.js';

export interface ColorDescription {
  hex: string;       // the sampled color
  name: string;      // closest common name, e.g. "Pine green"
  nameHex: string;   // reference value for that name
  family: string;    // plain description, e.g. "dark green"
  distance: number;  // OKLab distance to the named reference
}

interface Namer { describe(a: string | number, b?: number, c?: number): ColorDescription | null }

export function describeColor(hex: string): ColorDescription | null;
export function describeColor(r: number, g: number, b: number): ColorDescription | null;
export function describeColor(a: string | number, b?: number, c?: number): ColorDescription | null {
  return (globalThis as unknown as { IshiQColorNames: Namer }).IshiQColorNames.describe(a, b, c);
}
