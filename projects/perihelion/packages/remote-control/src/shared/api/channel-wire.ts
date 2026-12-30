import { Array, Option, Predicate, Schema, SchemaTransformation } from 'effect';

import { WireColour } from '#src/shared/api/colour-wire.ts';
import type { SwungMeasure } from '#src/shared/model/channel-measures.ts';
import { ChannelColour, countsOf, numbersOf } from '#src/shared/model/channel-value.ts';
import { blendingStep, phaserThrough, snappingStep } from '#src/shared/model/phaser.ts';
import { pictureCountsOf, pictureNumbersOf } from '#src/shared/model/picture-channel.ts';

/**
 * What a command writes for a channel, whatever it holds: its values, a phaser or a swing.
 */
interface Written {
  readonly isStepped?: boolean;
  readonly phaser?: unknown;
  readonly swing?: unknown;
  readonly values?: readonly unknown[];
}

/**
 * Whether what a channel is set to is written out by its fields, and no single value.
 */
const isWritten = (value: unknown): value is Written => {
  return Array.some(['phaser', 'swing', 'values'], (field) => {
    return Predicate.hasProperty(value, field);
  });
};

/**
 * Whether what a channel is written as is one value alone, which the client sets as itself.
 */
const isAlone = ({ phaser, swing, values = [] }: Written) => {
  const isStill = Array.every([phaser, swing], Predicate.isUndefined);

  return isStill && values.length === 1;
};

/**
 * What a channel is set to by what the wire writes for it: none for a channel
 * left out, whose object is empty, and the value itself for one value alone.
 */
const readChannel = (written: Written): Option.Option<unknown> => {
  if (!isWritten(written)) {
    return Option.none();
  }

  if (isAlone(written)) {
    return Array.head(written.values ?? []);
  }

  return Option.some(written);
};

/**
 * A channel of a command as Remote Control reads it, by its fields, decoded to what the
 * client sets it to: a single value, which is written as a list of one, or its fields.
 * The schema of the client checks both ways, so what the stage refuses is not written.
 */
const channelField = <Value, Encoded>(written: Schema.Codec<Written, Encoded>, channel: Schema.Codec<Value, unknown>) => {
  const given = Schema.optionalKey(written).pipe(
    Schema.decodeTo(
      Schema.optionalKey(Schema.Unknown),
      SchemaTransformation.transformOptional<unknown, Written>({
        decode: Option.flatMap(readChannel),
        encode: Option.map((value) => {
          if (isWritten(value)) {
            return value;
          }

          return {
            values: [value],
          };
        }),
      }),
    ),
  );

  return given.pipe(
    Schema.decodeTo(
      Schema.optionalKey(Schema.toType(channel)),
      SchemaTransformation.passthrough({
        strict: false,
      }),
    ),
  );
};

/**
 * `FPerihelionPhaser` through the steps of a channel.
 */
const wirePhaser = <Step extends Schema.Top>(step: Step) => {
  return Schema.optionalKey(
    phaserThrough(step).pipe(
      Schema.encodeKeys({
        beats: 'Beats',
        phases: 'Phases',
        steps: 'Steps',
      }),
    ),
  );
};

/**
 * `FPerihelionNumberStep` and `FPerihelionColorStep`, a step that goes over from the one before it.
 */
const wireBlendingStep = <Value extends Schema.Top>(value: Value) => {
  return blendingStep(value).pipe(
    Schema.encodeKeys({
      transition: 'Transition',
      value: 'Value',
      width: 'Width',
    }),
  );
};

/**
 * `FPerihelionCountStep`, a step the channel snaps to.
 */
const wireSnappingStep = <Value extends Schema.Top>(value: Value) => {
  return snappingStep(value).pipe(
    Schema.encodeKeys({
      value: 'Value',
      width: 'Width',
    }),
  );
};

/**
 * The fields of `FPerihelionNumbers`.
 */
const writtenNumbers = <Value>({ measure, swing }: SwungMeasure<Schema.Codec<Value, number>>) => {
  return Schema.Struct({
    isStepped: Schema.optionalKey(Schema.Boolean),
    phaser: wirePhaser(wireBlendingStep(measure)),
    swing: wirePhaser(wireBlendingStep(swing)),
    values: Schema.optionalKey(Schema.Array(measure)),
  }).pipe(
    Schema.encodeKeys({
      isStepped: 'bIsStepped',
      phaser: 'Phaser',
      swing: 'Swing',
      values: 'Values',
    }),
  );
};

/**
 * The fields of `FPerihelionCounts`.
 */
const writtenCounts = <Value>(measure: Schema.Codec<Value, number>) => {
  return Schema.Struct({
    phaser: wirePhaser(wireSnappingStep(measure)),
    values: Schema.optionalKey(Schema.Array(measure)),
  }).pipe(
    Schema.encodeKeys({
      phaser: 'Phaser',
      values: 'Values',
    }),
  );
};

/**
 * `FPerihelionNumbers`, a channel of numbers.
 */
export const wireNumbers = <Value>(swung: SwungMeasure<Schema.Codec<Value, number>>) => {
  return channelField(writtenNumbers(swung), numbersOf(swung));
};

/**
 * `FPerihelionCounts`, a channel of whole numbers.
 */
export const wireCounts = <Value>(measure: Schema.Codec<Value, number>) => {
  return channelField(writtenCounts(measure), countsOf(measure));
};

/**
 * `FPerihelionNumbers` of a layer or an effect of the screens, which has one value for the whole picture.
 */
export const wirePictureNumbers = <Value>(swung: SwungMeasure<Schema.Codec<Value, number>>) => {
  return channelField(writtenNumbers(swung), pictureNumbersOf(swung));
};

/**
 * `FPerihelionCounts` of a layer or an effect of the screens.
 */
export const wirePictureCounts = <Value>(measure: Schema.Codec<Value, number>) => {
  return channelField(writtenCounts(measure), pictureCountsOf(measure));
};

/**
 * `FPerihelionColors`, a channel of colour.
 */
export const WireChannelColour = channelField(
  Schema.Struct({
    isStepped: Schema.optionalKey(Schema.Boolean),
    phaser: wirePhaser(wireBlendingStep(WireColour)),
    values: Schema.optionalKey(Schema.Array(WireColour)),
  }).pipe(
    Schema.encodeKeys({
      isStepped: 'bIsStepped',
      phaser: 'Phaser',
      values: 'Values',
    }),
  ),
  ChannelColour,
);
