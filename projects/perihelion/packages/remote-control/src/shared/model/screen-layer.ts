import { Predicate, Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { DESK_NAME_FORM } from '#src/shared/model/desk-name.ts';
import { repeatedIdRefusal } from '#src/shared/model/repeated-name.ts';
import { ScreenLayerParameters } from '#src/shared/model/screen-layer-parameters.ts';
import { CycleDegrees, type DrawingName, LayerName, LightPower, OutlineWidth, PictureScale, PictureStretch, PictureTurn, PictureUnits, RepeatCount, RevealDegrees, SegmentCount, VariationSeed } from '#src/shared/model/screen-measures.ts';
import { ScreenGenerator } from '#src/shared/model/screen-words.ts';

/**
 * The fields a layer and an override share, each without what a layer takes where it leaves the field out.
 */
const {
  blend,
  contrast,
  curve,
  direction,
  draw,
  drawOrder,
  fill,
  isMirroredAcross,
  isMirroredUp,
  level,
  outline,
  paint,
  palette,
  paletteShift,
  phase,
  positionAcross,
  positionUp,
  repeatAcross,
  repeatUp,
  reveal,
  revealAngle,
  revealKind,
  rotation,
  scale,
  seed,
  segments,
  stretch,
  trace,
} = ScreenLayerParameters.fields;

/**
 * What draws a layer, and the drawing it names.
 */
interface Drawn {
  readonly drawing?: DrawingName;
  readonly generator: ScreenGenerator;
}

/**
 * Whether a layer names a drawing where its generator shows one and none where it does not, or why not.
 */
const drawingRefusal = ({ drawing, generator }: Drawn) => {
  if (generator !== 'drawing') {
    return (
      Predicate.isUndefined(drawing) || {
        issue: `the generator ${generator} shows no drawing: only the generator drawing does`,
        path: ['drawing'],
      }
    );
  }

  return (
    Predicate.isNotUndefined(drawing) || {
      issue: 'a layer of the generator drawing names the drawing it shows, one the stage holds',
      path: ['drawing'],
    }
  );
};

/**
 * A layer of a picture on the screens: what draws it, with what, and how its light goes over the layers beneath it. A
 * parameter without a default of its own here takes its generator's where it is left out (`GENERATOR_DEFAULTS`).
 */
export const ScreenLayer = Schema.Struct({
  ...ScreenLayerParameters.fields,
  blend: blend.annotate({
    default: 'add',
  }),
  contrast: contrast.annotate({
    default: LightPower.make(1),
  }),
  curve: curve.annotate({
    default: 'linear',
  }),
  direction: direction.annotate({
    default: 'forward',
  }),
  draw: draw.annotate({
    default: Level.make(1),
  }),
  drawOrder: drawOrder.annotate({
    default: 'together',
  }),
  fill: fill.annotate({
    default: Level.make(1),
  }),
  generator: ScreenGenerator.annotate({
    description: 'What draws it. Every layer gives one.',
  }),
  isMirroredAcross: isMirroredAcross.annotate({
    default: false,
  }),
  isMirroredUp: isMirroredUp.annotate({
    default: false,
  }),
  level: level.annotate({
    default: Level.make(1),
  }),
  name: LayerName.annotate({
    description: `Its name. Every layer gives one, which no other layer of the picture has. ${DESK_NAME_FORM}`,
  }),
  outline: outline.annotate({
    default: OutlineWidth.make(0),
  }),
  paint: paint.annotate({
    description:
      'Which colours the drawing has: those of its file, the palette from one side of it to the other, or the palette by how light each of its colours is. Left out, a drawing of one colour, as a black logo is, has the palette’s, and any other has its own.',
  }),
  palette: palette.annotate({
    description: 'Its colours, from the one for its darkest parts to the one for its brightest. Left out, it takes the show’s second colour and its first.',
  }),
  paletteShift: paletteShift.annotate({
    default: Level.make(0),
  }),
  phase: phase.annotate({
    default: CycleDegrees.make(0),
  }),
  positionAcross: positionAcross.annotate({
    default: PictureUnits.make(0),
  }),
  positionUp: positionUp.annotate({
    default: PictureUnits.make(0),
  }),
  repeatAcross: repeatAcross.annotate({
    default: RepeatCount.make(1),
  }),
  repeatUp: repeatUp.annotate({
    default: RepeatCount.make(1),
  }),
  reveal: reveal.annotate({
    default: Level.make(1),
  }),
  revealAngle: revealAngle.annotate({
    default: RevealDegrees.make(0),
  }),
  revealKind: revealKind.annotate({
    default: 'across',
  }),
  rotation: rotation.annotate({
    default: PictureTurn.make(0),
  }),
  scale: scale.annotate({
    default: PictureScale.make(1),
  }),
  seed: seed.annotate({
    default: VariationSeed.make(0),
  }),
  segments: segments.annotate({
    default: SegmentCount.make(0),
  }),
  stretch: stretch.annotate({
    default: PictureStretch.make(1),
  }),
  trace: trace.annotate({
    default: Level.make(1),
  }),
}).check(
  Schema.makeFilter(drawingRefusal),
  Schema.makeFilter(({ elements }) => {
    return repeatedIdRefusal('elements', elements);
  }),
);

/**
 * A layer of a picture on the screens.
 */
export type ScreenLayer = typeof ScreenLayer.Type;

/**
 * What a use changes in one layer of the picture it shows. What it leaves out stays as the layer has it.
 */
export const ScreenOverride = Schema.Struct({
  ...ScreenLayerParameters.fields,
  name: LayerName.annotate({
    description: 'The layer it changes, by its name. While the picture has no layer of the name, it changes nothing.',
  }),
}).check(
  Schema.makeFilter(({ elements }) => {
    return repeatedIdRefusal('elements', elements);
  }),
);

/**
 * What a use changes in one layer of the picture it shows.
 */
export type ScreenOverride = typeof ScreenOverride.Type;
