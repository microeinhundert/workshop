import { Schema } from 'effect';

import { ScreenBlend, ScreenCrossingKind, ScreenCrossingStart, ScreenCurve, ScreenDirection, ScreenFit, ScreenFrame, ScreenGenerator, ScreenSurfaces } from '#src/shared/model/screen-words.ts';

/**
 * `EPerihelionScreenGenerator` by the names Remote Control reads and writes.
 */
export const WireScreenGenerator = Schema.Literals([
  'Lines',
  'Chevrons',
  'Rings',
  'Frames',
  'Polygon',
  'Wires',
  'Gradient',
  'Plasma',
  'Aurora',
  'Sweep',
  'Smoke',
  'Liquid',
  'Filaments',
  'Corona',
  'Cells',
  'Starfield',
  'Embers',
  'Rain',
  'Burst',
  'Tunnel',
  'FloorGrid',
  'Corridor',
  'Columns',
  'Patchwork',
  'Stripes',
  'Truchet',
  'Dots',
  'Vortex',
  'Scanner',
  'Barcode',
  'Static',
  'Flash',
  'PanelChase',
  'Blinders',
  'Waveform',
  'Beams',
  'Horizon',
]).transform(ScreenGenerator.literals);

/**
 * `EPerihelionScreenBlend` by the names Remote Control reads and writes.
 */
export const WireScreenBlend = Schema.Literals(['Add', 'Normal', 'Max', 'Subtract', 'Multiply', 'Screen', 'Mask']).transform(ScreenBlend.literals);

/**
 * `EPerihelionScreenDirection` by the names Remote Control reads and writes.
 */
export const WireScreenDirection = Schema.Literals(['Forward', 'Backward', 'Alternate']).transform(ScreenDirection.literals);

/**
 * `EPerihelionScreenCurve` by the names Remote Control reads and writes.
 */
export const WireScreenCurve = Schema.Literals(['Linear', 'Sine', 'Snap', 'Swing']).transform(ScreenCurve.literals);

/**
 * `EPerihelionScreenSurfaces` by the names Remote Control reads and writes.
 */
export const WireScreenSurfaces = Schema.Literals(['All', 'Wall', 'Wings', 'Booth', 'Rails', 'Battens']).transform(ScreenSurfaces.literals);

/**
 * `EPerihelionScreenFrame` by the names Remote Control reads and writes.
 */
export const WireScreenFrame = Schema.Literals(['Canvas', 'Panel']).transform(ScreenFrame.literals);

/**
 * `EPerihelionScreenFit` by the names Remote Control reads and writes.
 */
export const WireScreenFit = Schema.Literals(['Fill', 'Fit', 'Stretch', 'Repeat', 'Mirror']).transform(ScreenFit.literals);

/**
 * `EPerihelionScreenCrossingKind` by the names Remote Control reads and writes.
 */
export const WireScreenCrossingKind = Schema.Literals(['Cut', 'Cross', 'Dip', 'Wipe', 'Iris']).transform(ScreenCrossingKind.literals);

/**
 * `EPerihelionScreenCrossingStart` by the names Remote Control reads and writes.
 */
export const WireScreenCrossingStart = Schema.Literals(['Now', 'Beat', 'Bar', 'Phrase']).transform(ScreenCrossingStart.literals);
