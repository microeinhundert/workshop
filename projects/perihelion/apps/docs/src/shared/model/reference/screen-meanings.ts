import { LookupTable } from '@microeinhundert/effect-kit';
import type { DrawingOrder, DrawingPaint, DrawingReveal, ScreenBlend, ScreenCrossingKind, ScreenCrossingStart, ScreenCurve, ScreenDirection, ScreenEffect, ScreenFit, ScreenFrame, ScreenSurfaces } from '@microeinhundert/perihelion-remote-control';

/**
 * Which LED panels a group holds. This table and the ones below hold what each value of a set of words of the screens
 * means by the client's word, so a word the client adds fails the type check until it has a meaning here.
 */
const SURFACES = LookupTable.make<ScreenSurfaces, string>({
  all: 'All 39 panels.',
  battens: 'The 20 screens on the Flown battens, over the audience. Each has a front and a back.',
  booth: 'The front of the booth.',
  rails: 'The seven screens on the Rails, over the Stage.',
  wall: 'The main wall behind the Stage.',
  wings: 'The ten panels beside the main wall, five a side.',
});

/**
 * How a layer goes over what lies beneath it.
 */
const BLENDS = LookupTable.make<ScreenBlend, string>({
  add: 'Added to it, as light is.',
  mask: 'A window: what lies beneath shows only where this layer is light.',
  max: 'The brighter of the two shows.',
  multiply: 'A filter: what lies beneath keeps only the light this layer has.',
  normal: 'In its place.',
  screen: 'Added to it and held below full, so bright places do not burn out.',
  subtract: 'Taken from it.',
});

/**
 * Which way a layer's cycle runs.
 */
const DIRECTIONS = LookupTable.make<ScreenDirection, string>({
  alternate: 'There in one cycle and back in the next.',
  backward: 'From its end to its start.',
  forward: 'From its start to its end.',
});

/**
 * How a layer runs through its cycle.
 */
const CURVES = LookupTable.make<ScreenCurve, string>({
  linear: 'Evenly.',
  sine: 'Slow at both ends.',
  snap: 'Fast from the start, then it settles.',
  swing: 'Past its end and back.',
});

/**
 * Which colours a drawing has.
 */
const PAINTS = LookupTable.make<DrawingPaint, string>({
  luminance: 'The layer’s palette by how light each colour of the file is: its first colour where the file is black, its last where the file is white.',
  own: 'Those of the file.',
  palette: 'The layer’s palette by the order of the shapes: the first shape of the file has its first colour, the last shape its last.',
});

/**
 * In which order the lines of a drawing are drawn.
 */
const DRAW_ORDERS = LookupTable.make<DrawingOrder, string>({
  'in-turn': 'One after the other, as the file has them.',
  together: 'All at once.',
});

/**
 * How a drawing is uncovered.
 */
const REVEALS = LookupTable.make<DrawingReveal, string>({
  across: 'An edge moves across it, the way `RevealAngle` says.',
  'from-centre': 'A circle grows from its centre. It takes no `RevealAngle`.',
});

/**
 * What a picture is laid out in.
 */
const FRAMES = LookupTable.make<ScreenFrame, string>({
  canvas: 'One picture for all the panels. The frame is the main wall with its wings, and each panel shows the part of the picture that lies where it hangs.',
  panel: 'A whole picture on every panel.',
});

/**
 * How a picture stands in its frame.
 */
const FITS = LookupTable.make<ScreenFit, string>({
  fill: 'Drawn for the proportions of the frame. It fills the frame and goes on past its edges.',
  fit: 'The whole picture, as large as the frame lets it, with black around it.',
  mirror: 'Side by side, every second one mirrored, so no seam shows.',
  repeat: 'Side by side, over and over.',
  stretch: 'The whole picture, stretched to the frame. On the canvas it stretches over all the panels of the use.',
});

/**
 * How a picture comes in over the one before it.
 */
const CROSSINGS = LookupTable.make<ScreenCrossingKind, string>({
  cross: 'The new picture fades in while the old one fades out.',
  cut: 'At once.',
  dip: 'The old picture goes to black, and the new one comes up from it.',
  iris: 'A circle opens from the centre.',
  wipe: 'An edge passes over from the left.',
});

/**
 * When a crossing begins.
 */
const STARTS = LookupTable.make<ScreenCrossingStart, string>({
  bar: 'On the next bar, which is every 4 beats.',
  beat: 'On the next beat.',
  now: 'With the command.',
  phrase: 'On the next phrase, which is every 4 bars.',
});

/**
 * What an effect does to its layer.
 */
const EFFECTS = LookupTable.make<ScreenEffect['kind'], string>({
  echo: 'Lays earlier pictures of the layer over it, each dimmer than the one before.',
  glitch: 'Tears the layer into thick and thin slices that jump along themselves, with red, green and blue apart where one jumped.',
  'hue-shift': 'Turns every colour round the colour wheel.',
  invert: 'Swaps dark for light. It takes no fields of its own.',
  pixelate: 'Cuts the layer into square blocks of one colour each.',
  posterise: 'Cuts the light into steps.',
  split: 'Pulls red, green and blue apart.',
  strobe: 'Shows the layer in flashes, in time with the beat.',
  threshold: 'Keeps only what is bright.',
  twirl: 'Winds the layer up about its centre.',
  warp: 'Bends the layer with noise that flows.',
  'zoom-pulse': 'Pushes the layer forward in time with the beat.',
});

/**
 * The set of meanings of every set of words of the screens but the generators, which have tables of their own.
 */
export const SCREEN_MEANINGS = [SURFACES.lookup, BLENDS.lookup, DIRECTIONS.lookup, CURVES.lookup, PAINTS.lookup, DRAW_ORDERS.lookup, REVEALS.lookup, FRAMES.lookup, FITS.lookup, CROSSINGS.lookup, STARTS.lookup, EFFECTS.lookup];

/**
 * What the tables of the words of the two fields named `Kind` are named after, a crossing's and an effect's.
 */
export const SCREEN_TITLES = [
  {
    meaningOf: CROSSINGS.lookup,
    title: 'Crossing.Kind',
  },
  {
    meaningOf: EFFECTS.lookup,
    title: 'Effects[].Kind',
  },
];
