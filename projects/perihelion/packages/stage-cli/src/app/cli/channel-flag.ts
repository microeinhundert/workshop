// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Effect, Schema, String } from 'effect';
import { type Command, Flag, Primitive } from 'effect/cli';

import { jsonReader } from '#src/app/cli/json-flag.ts';
import { readFlag, refusalOf, textReader } from '#src/app/cli/schema-flag.ts';
import { StageColourText } from '#src/features/remote/model/stage-colour-text.ts';

/**
 * What stands between the values of a spread, which no number, colour or preset's name holds.
 */
const SEPARATOR = '/';

/**
 * A phaser as a person writes a channel's fields, for the help.
 */
const EXAMPLE = '{"phaser": {"beats": 4, "phases": [0, 360], "steps": [{"value": 0}, {"value": 1}]}}';

/**
 * What the flag of a channel takes, for the help of the commands that have one.
 */
export const CHANNEL_HELP = `A channel’s flag takes a value (0.5), values apart by ${SEPARATOR} that are spread over the selection (0${SEPARATOR}1), or the channel’s fields as JSON (${EXAMPLE}); a spread whose first value is negative stands after = (--pan=-30${SEPARATOR}30)`;

/**
 * A channel of the client's parameters: a single value, or the fields that spread values or run a phaser.
 */
interface Channel<Value, Encoded, Programmed> {
  readonly members: readonly [single: Schema.Codec<Value, Encoded>, programmed: Schema.Codec<Programmed, unknown>];
}

/**
 * Reads the text of one value of a channel.
 */
type ReadValue<Value> = (text: string) => Effect.Effect<Value, string, Command.Environment>;

/**
 * The optional flag of a channel, one value of which the reader reads: the channel's fields
 * for a text that starts as a JSON object does, which it refuses with a field the channel
 * does not know, a spread for one that holds the separator and a single value for any other.
 */
const flagOf = <Value, Programmed>(name: string, readValue: ReadValue<Value>, programmed: Schema.Codec<Programmed, unknown>) => {
  const readFields = jsonReader(programmed);

  const decodeSpread = Schema.decodeUnknownEffect(Schema.toType(programmed));

  /**
   * Reads the values of a spread, each as a single value is read.
   */
  const readSpread = Effect.fnUntraced(function* (text: string) {
    const values = yield* Effect.forEach(String.split(text, SEPARATOR), readValue, {
      concurrency: 1,
    });

    const spread = decodeSpread({
      values,
    });

    return yield* Effect.mapError(spread, (error) => {
      return refusalOf(error.issue);
    });
  });

  /**
   * Reads a text of any of the three forms.
   */
  const read: ReadValue<Programmed | Value> = (text) => {
    if (String.startsWith(text, '{')) {
      return readFields(text);
    }

    if (String.includes(text, SEPARATOR)) {
      return readSpread(text);
    }

    return readValue(text);
  };

  return Flag.optional(readFlag(name, read));
};

/**
 * The optional flag of a channel of numbers, each of which the primitive reads (`Primitive.Finite`, `'dimmer'`).
 */
export const channelFlag = <Value, Programmed>(primitive: Primitive.Primitive<number>, name: string, { members: [single, programmed] }: Channel<Value, number, Programmed>) => {
  return flagOf(name, textReader(primitive, single), programmed).pipe(Flag.withMetavar(Primitive.getTypeName(primitive)));
};

/**
 * The optional flag of a channel of colour, each its linear red, green and
 * blue from 0 to 1 apart by commas, or the name of the preset it follows.
 */
export const channelColourFlag = <Value, Encoded, Programmed>(name: string, { members: [, programmed] }: Channel<Value, Encoded, Programmed>) => {
  return flagOf(name, textReader(Primitive.String, StageColourText), programmed).pipe(Flag.withMetavar('r,g,b or preset'));
};
