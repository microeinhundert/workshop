import { Array, Function, Option, pipe, Result, Schema, SchemaIssue } from 'effect';

/**
 * The formatter that reads, from a failed decode, the message a schema's failing check states (its `message`
 * annotation), and the fallback for a failure no check states, such as a value of another type. For a schema without a
 * union it never shows the input, so a secret's message is safe to show and to log; a union no member of which matches
 * reports its input past both hooks, so a secret is never judged by a union.
 */
const checkFormatter = (fallback: string) => {
  return SchemaIssue.makeFormatterStandardSchemaV1({
    checkHook: (issue) => {
      return issue.filter.annotations?.message ?? fallback;
    },
    leafHook: Function.constant(fallback),
  });
};

/**
 * Judges inputs by `schema`: none for an input it decodes, else the message its first failing check states, or
 * `fallback` when no check states one. A form field shows it, and the Worker answers with it, so both say the same.
 */
export const checkMessage = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>, fallback: string) => {
  const decode = Schema.decodeUnknownResult(schema);
  const format = checkFormatter(fallback);

  return (input: Encoded): Option.Option<string> => {
    return pipe(
      decode(input),
      Result.flip,
      Result.getSuccess,
      Option.flatMap((failure) => {
        return Array.head(format(failure.issue).issues);
      }),
      Option.map((issue) => {
        return issue.message;
      }),
    );
  };
};
