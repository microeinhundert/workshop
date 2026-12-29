// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

/**
 * What draws a layer of a picture on the screens.
 */
export const ScreenGenerator = Schema.Literals([
  'lines',
  'chevrons',
  'rings',
  'frames',
  'polygon',
  'wires',
  'gradient',
  'plasma',
  'aurora',
  'sweep',
  'smoke',
  'liquid',
  'filaments',
  'corona',
  'cells',
  'starfield',
  'embers',
  'rain',
  'burst',
  'tunnel',
  'floor-grid',
  'corridor',
  'columns',
  'patchwork',
  'stripes',
  'truchet',
  'dots',
  'vortex',
  'scanner',
  'barcode',
  'static',
  'flash',
  'panel-chase',
  'blinders',
  'waveform',
  'beams',
  'horizon',
  'drawing',
]);

/**
 * What draws a layer.
 */
export type ScreenGenerator = typeof ScreenGenerator.Type;

/**
 * How a layer's light goes over what lies beneath it: added to it, in its place, the brighter of the two, taken from
 * it, as a filter before it, added and held below full, or as a window through which it shows.
 */
export const ScreenBlend = Schema.Literals(['add', 'normal', 'max', 'subtract', 'multiply', 'screen', 'mask']);

/**
 * How a layer's light goes over what lies beneath it.
 */
export type ScreenBlend = typeof ScreenBlend.Type;

/**
 * Which way a layer's cycle runs: from its start to its end, back, or there in one cycle and back in the next.
 */
export const ScreenDirection = Schema.Literals(['forward', 'backward', 'alternate']);

/**
 * Which way a layer's cycle runs.
 */
export type ScreenDirection = typeof ScreenDirection.Type;

/**
 * How a layer's cycle runs through: evenly, slow at both ends, fast from its start, or past its end and back.
 */
export const ScreenCurve = Schema.Literals(['linear', 'sine', 'snap', 'swing']);

/**
 * How a layer's cycle runs through.
 */
export type ScreenCurve = typeof ScreenCurve.Type;

/**
 * Which colours a drawing on the screens has: those of its file, the layer's palette from its first shape to its last,
 * or the palette by how light each of the file's colours is.
 */
export const DrawingPaint = Schema.Literals(['own', 'palette', 'luminance']);

/**
 * Which colours a drawing has.
 */
export type DrawingPaint = typeof DrawingPaint.Type;

/**
 * In which order the lines of a drawing are drawn: all at once, or one after the other, as its file has them.
 */
export const DrawingOrder = Schema.Literals(['together', 'in-turn']);

/**
 * In which order the lines of a drawing are drawn.
 */
export type DrawingOrder = typeof DrawingOrder.Type;

/**
 * How a drawing is uncovered: behind an edge that moves across it, or from its centre out.
 */
export const DrawingReveal = Schema.Literals(['across', 'from-centre']);

/**
 * How a drawing is uncovered.
 */
export type DrawingReveal = typeof DrawingReveal.Type;

/**
 * A group of LED panels.
 */
export const ScreenSurfaces = Schema.Literals(['all', 'wall', 'wings', 'booth', 'rails', 'battens']);

/**
 * A group of LED panels.
 */
export type ScreenSurfaces = typeof ScreenSurfaces.Type;

/**
 * What a picture is laid out in: one frame for all the panels, or one for each.
 */
export const ScreenFrame = Schema.Literals(['canvas', 'panel']);

/**
 * What a picture is laid out in.
 */
export type ScreenFrame = typeof ScreenFrame.Type;

/**
 * How a picture stands in its frame.
 */
export const ScreenFit = Schema.Literals(['fill', 'fit', 'stretch', 'repeat', 'mirror']);

/**
 * How a picture stands in its frame.
 */
export type ScreenFit = typeof ScreenFit.Type;

/**
 * How a picture comes in over the one before it.
 */
export const ScreenCrossingKind = Schema.Literals(['cut', 'cross', 'dip', 'wipe', 'iris']);

/**
 * How a picture comes in over the one before it.
 */
export type ScreenCrossingKind = typeof ScreenCrossingKind.Type;

/**
 * When a crossing begins, on the show's clock: with the command, or on the next beat, bar or phrase.
 */
export const ScreenCrossingStart = Schema.Literals(['now', 'beat', 'bar', 'phrase']);

/**
 * When a crossing begins.
 */
export type ScreenCrossingStart = typeof ScreenCrossingStart.Type;
