import { Function, Option, pipe, Predicate, Schema } from 'effect';

/**
 * Writes a tool's answer as JSON text.
 */
const encodeAnswer = Schema.encodeOption(Schema.fromJsonString(Schema.Json));

/**
 * What a finished tool call answered, as text: a string as it is, anything else as JSON; the empty text without an
 * answer.
 */
export const toolAnswerText = (response: Option.Option<Schema.Json>) => {
  return pipe(
    response,
    Option.flatMap((value) => {
      if (Predicate.isString(value)) {
        return Option.some(value);
      }

      return encodeAnswer(value);
    }),
    Option.getOrElse(Function.constant('')),
  );
};
