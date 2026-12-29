// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import type { SwungMeasure } from '#src/shared/model/channel-measures.ts';
import { PHASER, programmedRefusal } from '#src/shared/model/channel-value.ts';
import { blendingStep, phaserThrough, PICTURE_PHASE, snappingStep, swingStep } from '#src/shared/model/phaser.ts';

/**
 * The value of a channel of a picture, which has one for all the panels that show it.
 */
const aloneOf = <Value extends Schema.Top>(value: Value) => {
  return Schema.Array(value)
    .check(Schema.isMinLength(1), Schema.isMaxLength(1))
    .annotate({
      description: 'The value, one for the whole picture.',
    })
    .pipe(Schema.optionalKey);
};

/**
 * What a channel of numbers of a picture takes in place of a single value.
 */
const programmedNumbers = <Measure extends Schema.Top>({ measure, swing }: SwungMeasure<Measure>) => {
  return Schema.Struct({
    phaser: phaserThrough(blendingStep(measure), PICTURE_PHASE)
      .annotate({
        description: PHASER,
      })
      .pipe(Schema.optionalKey),
    swing: phaserThrough(swingStep(swing), PICTURE_PHASE)
      .annotate({
        description: 'A phaser whose steps are added to the value or the phaser beside it, or to what the layer has without them. The sum stays within the channel’s range.',
      })
      .pipe(Schema.optionalKey),
    values: aloneOf(measure),
  }).check(Schema.makeFilter(programmedRefusal));
};

/**
 * What a channel of whole numbers of a picture takes in place of a single value.
 */
const programmedCounts = <Measure extends Schema.Top>(measure: Measure) => {
  return Schema.Struct({
    phaser: phaserThrough(snappingStep(measure), PICTURE_PHASE)
      .annotate({
        description: PHASER,
      })
      .pipe(Schema.optionalKey),
    values: aloneOf(measure),
  }).check(Schema.makeFilter(programmedRefusal));
};

/**
 * What a layer of the screens sets a number to: a value, or a phaser, with a swing on top of either. A picture has one
 * for all the panels that show it, so it spreads no values and no phases; a use's `phaseAcross` spreads its panels.
 */
export const pictureNumbersOf = <Measure extends Schema.Top>(swung: SwungMeasure<Measure>) => {
  return Schema.Union([swung.measure, programmedNumbers(swung)], {
    mode: 'oneOf',
  });
};

/**
 * What a layer of the screens sets a whole number to: a value or a phaser.
 */
export const pictureCountsOf = <Measure extends Schema.Top>(measure: Measure) => {
  return Schema.Union([measure, programmedCounts(measure)], {
    mode: 'oneOf',
  });
};
