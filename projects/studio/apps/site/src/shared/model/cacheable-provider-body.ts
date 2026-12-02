import { Function, Option, Record, Schema } from 'effect';

/**
 * A provider's answer body as a JSON object.
 */
const decodeObject = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)));

/**
 * Whether the body of a successful provider answer may be kept for the next request: a JSON object that reports no
 * `error` (Commons answers an error with status 200 and an `error` object). Anything else, which the adapter reads as an
 * invalid or failed answer, is sent on and never kept.
 */
export const isCacheableProviderBody = (body: string) => {
  return Option.match(decodeObject(body), {
    onNone: Function.constFalse,
    onSome: (answer) => {
      return !Record.has(answer, 'error');
    },
  });
};
