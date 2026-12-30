// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import type { ScreenGenerator } from '#src/shared/model/screen-words.ts';

/**
 * What a layer of a generator takes for each parameter it leaves out whose value hangs on its generator.
 */
export interface ScreenGeneratorDefaults {
  readonly beats: number;
  readonly count: number;
  readonly density: number;
  readonly detail: number;
  readonly distortion: number;
  readonly first: number;
  readonly generator: ScreenGenerator;
  readonly glow: number;
  readonly second: number;
  readonly softness: number;
  readonly width: number;
}

/**
 * What a layer takes for each parameter it leaves out whose value hangs on
 * its generator, generator by generator in the order of `ScreenGenerator`.
 */
export const SCREEN_GENERATOR_DEFAULTS: readonly ScreenGeneratorDefaults[] = [
  { beats: 4, count: 8, density: 1, detail: 3, distortion: 0, first: 1, generator: 'lines', glow: 0.6, second: 0.5, softness: 0.4, width: 0.1 },
  { beats: 2, count: 3, density: 1, detail: 3, distortion: 0, first: 0.4, generator: 'chevrons', glow: 0.5, second: 0.5, softness: 0.3, width: 0.8 },
  { beats: 4, count: 4, density: 0.5, detail: 2, distortion: 0.1, first: 0.4, generator: 'rings', glow: 0.6, second: 0.5, softness: 0.4, width: 0.1 },
  { beats: 4, count: 4, density: 1, detail: 3, distortion: 0, first: 0.3, generator: 'frames', glow: 0.6, second: 0, softness: 0.3, width: 0.1 },
  { beats: 4, count: 2, density: 0.5, detail: 3, distortion: 0, first: 0.2, generator: 'polygon', glow: 0.7, second: 0, softness: 0.3, width: 0.3 },
  { beats: 4, count: 10, density: 0.4, detail: 3, distortion: 0, first: 0.4, generator: 'wires', glow: 0.5, second: 0.5, softness: 0.3, width: 0.1 },
  { beats: 16, count: 8, density: 0.5, detail: 3, distortion: 0, first: 0, generator: 'gradient', glow: 0.3, second: 0.6, softness: 0.6, width: 0.3 },
  { beats: 16, count: 3, density: 0.5, detail: 3, distortion: 0, first: 0.5, generator: 'plasma', glow: 0.3, second: 0.5, softness: 0.2, width: 0.6 },
  { beats: 32, count: 24, density: 0.6, detail: 3, distortion: 0.5, first: 0.5, generator: 'aurora', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 4, count: 12, density: 0.5, detail: 3, distortion: 0.5, first: 0.5, generator: 'sweep', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 32, count: 8, density: 0.85, detail: 4, distortion: 0.6, first: 0.3, generator: 'smoke', glow: 0.3, second: 0.5, softness: 0.6, width: 0.3 },
  { beats: 32, count: 6, density: 0.5, detail: 3, distortion: 1, first: 0.3, generator: 'liquid', glow: 0.3, second: 0.5, softness: 0.1, width: 0.5 },
  { beats: 16, count: 8, density: 0.5, detail: 4, distortion: 0.6, first: 0.5, generator: 'filaments', glow: 0.5, second: 0.5, softness: 0.1, width: 0.15 },
  { beats: 16, count: 8, density: 0.5, detail: 4, distortion: 0.5, first: 0.4, generator: 'corona', glow: 0.5, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 8, count: 6, density: 0.5, detail: 3, distortion: 0.3, first: 0.3, generator: 'cells', glow: 0.3, second: 0.5, softness: 0.1, width: 0.15 },
  { beats: 8, count: 32, density: 0.5, detail: 3, distortion: 0, first: 0.4, generator: 'starfield', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 16, count: 16, density: 0.5, detail: 3, distortion: 0.5, first: 0.7, generator: 'embers', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 4, count: 40, density: 0.5, detail: 3, distortion: 0, first: 0.5, generator: 'rain', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 4, count: 32, density: 0.5, detail: 3, distortion: 0, first: 0.5, generator: 'burst', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 4, count: 8, density: 0.5, detail: 3, distortion: 0.3, first: 0, generator: 'tunnel', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 4, count: 12, density: 0.5, detail: 3, distortion: 0, first: 0.4, generator: 'floor-grid', glow: 0.3, second: 0.4, softness: 0.1, width: 0.3 },
  { beats: 8, count: 4, density: 0.7, detail: 3, distortion: 0, first: 0, generator: 'corridor', glow: 0.3, second: 0.5, softness: 0.1, width: 1 },
  { beats: 1, count: 24, density: 0.5, detail: 3, distortion: 0, first: 1, generator: 'columns', glow: 0.3, second: 0.15, softness: 0.1, width: 0.7 },
  { beats: 2, count: 12, density: 0.4, detail: 3, distortion: 0, first: 0.7, generator: 'patchwork', glow: 0.3, second: 0.5, softness: 0.1, width: 0.9 },
  { beats: 4, count: 40, density: 0.5, detail: 3, distortion: 0.15, first: 0.5, generator: 'stripes', glow: 0.3, second: 0.5, softness: 0.3, width: 0.6 },
  { beats: 8, count: 12, density: 0.6, detail: 3, distortion: 0, first: 0.5, generator: 'truchet', glow: 0.5, second: 0.5, softness: 0.1, width: 0.2 },
  { beats: 4, count: 16, density: 1, detail: 3, distortion: 0, first: 0.6, generator: 'dots', glow: 0.3, second: 0.5, softness: 0.1, width: 0.6 },
  { beats: 16, count: 5, density: 0.5, detail: 3, distortion: 0.4, first: 0.5, generator: 'vortex', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 4, count: 12, density: 0.5, detail: 3, distortion: 0, first: 0.5, generator: 'scanner', glow: 0.3, second: 0, softness: 0.1, width: 0.15 },
  { beats: 4, count: 32, density: 0.5, detail: 3, distortion: 0, first: 0.4, generator: 'barcode', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 4, count: 8, density: 0.2, detail: 3, distortion: 0, first: 0.4, generator: 'static', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 4, count: 8, density: 0.5, detail: 3, distortion: 0, first: 0, generator: 'flash', glow: 0.3, second: 0.4, softness: 0.1, width: 0.8 },
  { beats: 8, count: 8, density: 0.5, detail: 3, distortion: 0, first: 0, generator: 'panel-chase', glow: 0.3, second: 0.3, softness: 0.1, width: 0.4 },
  { beats: 4, count: 8, density: 1, detail: 3, distortion: 0, first: 0.4, generator: 'blinders', glow: 0.3, second: 0.5, softness: 0.1, width: 0.7 },
  { beats: 4, count: 3, density: 0.5, detail: 3, distortion: 0, first: 0.7, generator: 'waveform', glow: 0.5, second: 0.3, softness: 0.4, width: 0.5 },
  { beats: 8, count: 12, density: 0.5, detail: 3, distortion: 0, first: 0.6, generator: 'beams', glow: 0.3, second: 0.5, softness: 0.1, width: 0.2 },
  { beats: 16, count: 8, density: 0.5, detail: 4, distortion: 0.5, first: 0.5, generator: 'horizon', glow: 0.3, second: 0.5, softness: 0.1, width: 0.3 },
  { beats: 4, count: 8, density: 0.5, detail: 3, distortion: 0, first: 0.5, generator: 'drawing', glow: 0, second: 0.5, softness: 0, width: 0.3 },
];
