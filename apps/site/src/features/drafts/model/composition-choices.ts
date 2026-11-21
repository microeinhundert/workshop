import { Result, Schema, String } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Largest serialized size of the styling choices object.
 */
const MAX_CHOICES_LENGTH = 10_000;

/**
 * Free-form choices a user made while composing, keyed by option name.
 */
export const ChoicesSchema = Schema.JsonObject;

/**
 * Free-form choices a user made while composing, keyed by option name.
 */
export type Choices = typeof ChoicesSchema.Type;

/**
 * Serializes styling choices to JSON text, failing when they cannot be represented as JSON.
 */
const encodeChoices = Schema.encodeResult(Schema.fromJsonString(Schema.Unknown));

/**
 * Validates that styling choices serialize to JSON within the size limit.
 */
export const requireChoices = (choices: Choices) => {
  return Result.gen(function* () {
    const serialized = yield* Result.mapError(encodeChoices(choices), () => {
      return ValidationError.make({
        message: 'Invalid choices',
      });
    });

    if (String.length(serialized) > MAX_CHOICES_LENGTH) {
      return yield* Result.fail(
        ValidationError.make({
          message: 'Choices too long',
        }),
      );
    }

    return choices;
  });
};
