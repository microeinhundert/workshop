import { Function, Match, Option, pipe, type PlatformError, Predicate, Schema, Struct } from 'effect';

/**
 * An error of the system as Node throws it, which names what happened by a code.
 */
const CodedError = Schema.Struct({
  code: Schema.String,
});

/**
 * Reads the code of an error of the system, none where it has none.
 */
const decodeCoded = Schema.decodeUnknownOption(CodedError);

/**
 * What the system refused, in one word. Effect has no kind for many an error of the system, a full disk (`ENOSPC`)
 * among them, and calls it `Unknown`: the word is the system's own code then.
 */
const refusalOf = (reason: PlatformError.PlatformError['reason']): string => {
  const isWithoutKind = Predicate.isTagged(reason, 'Unknown');

  return pipe(decodeCoded(reason.cause), Option.map(Struct.get('code')), Option.filter(Function.constant(isWithoutKind)), Option.getOrElse(Function.constant(reason._tag)));
};

/**
 * Why a file of the app could not be read or written, in the one word a log may hold: whether it was a permission, a
 * full disk or a damaged file. The message is left out, since it names a folder of the person's or quotes the file.
 */
export const diskReason = Match.type<PlatformError.PlatformError | Schema.SchemaError>().pipe(
  Match.tag('SchemaError', ({ _tag }) => {
    return _tag;
  }),
  Match.tag('PlatformError', ({ reason }) => {
    return refusalOf(reason);
  }),
  Match.exhaustive,
);
