import { Array, Record, Struct } from 'effect';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import type { ResolvedSentryOptions } from '#src/shared/lib/sentry-options.ts';

/**
 * What a program says of itself, by its name.
 */
export type OwnWords = {
  readonly [Name in string]: string;
};

/**
 * What a program says of itself, by the field of a payload it stands in. A tag
 * may be called like a field of the event, so one field may hold several words.
 */
export type OwnWordsByField = {
  readonly [Field in string]: readonly string[];
};

/**
 * The options that say something of the program.
 */
type SelfDescription = Pick<ResolvedSentryOptions, 'environment' | 'release' | 'sdk' | 'tags'>;

/**
 * The attributes every log of a client carries: the tags of its options, since a log has none, and what sent it.
 */
export const clientAttributesOf = (options: SelfDescription): OwnWords => {
  return {
    ...options.tags,
    ...optionalField('sentry.environment', options.environment),
    ...optionalField('sentry.release', options.release),
    'sentry.sdk.name': options.sdk.name,
    'sentry.sdk.version': options.sdk.version,
  };
};

/**
 * The words as the first of each field.
 */
const wordsByField = (words: OwnWords): OwnWordsByField => {
  return Record.map(words, Array.of);
};

/**
 * Everything a client's options say of the program, wherever a payload repeats it.
 */
export const ownWordsOf = (options: SelfDescription): OwnWordsByField => {
  const fields: OwnWords = Struct.assign(optionalField('environment', options.environment), optionalField('release', options.release));

  return Record.union(wordsByField(clientAttributesOf(options)), wordsByField(fields), (tags, words) => {
    return Array.appendAll(tags, words);
  });
};
