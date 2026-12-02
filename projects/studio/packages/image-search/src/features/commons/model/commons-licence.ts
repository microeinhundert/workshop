import { Array, Function, Option, pipe, Schema, String } from 'effect';

import { type LicenceKind, LicenceKindSchema } from '#src/shared/model/licence.ts';

/**
 * A Creative Commons licence in its normal form, `cc-by-sa-4.0` or `cc-by-nc-2.0-de`: its conditions, then its
 * version and jurisdiction, which do not change what it permits.
 */
const CREATIVE_COMMONS = /^cc-(by(?:-nc)?(?:-sa|-nd)?)(?:-\d.*)?$/u;

/**
 * A public dedication in its normal form: `cc0`, or `pd` and its variants.
 */
const CC0 = /^cc0(?:-|$)/u;

/**
 * The public domain in its normal form: `pd`, `pd-old-100`, or `public-domain`.
 */
const PUBLIC_DOMAIN = /^(?:pd|public-domain)(?:-|$)/u;

/**
 * Reads text as a licence kind, when it is one.
 */
const decodeKind = Schema.decodeUnknownOption(LicenceKindSchema);

/**
 * A licence statement in one shape: lower case, its words joined with hyphens.
 */
const normalized = (statement: string) => {
  return pipe(statement, String.trim, String.toLowerCase, String.replaceAll(/\s+/gu, '-'));
};

/**
 * The Creative Commons kind a normalized statement names, which reads as the kind itself (`cc-by-sa`).
 */
const creativeCommonsKind = (text: string): Option.Option<LicenceKind> => {
  return pipe(
    text,
    String.match(CREATIVE_COMMONS),
    Option.flatMap(Array.get(1)),
    Option.flatMap((conditions) => {
      return decodeKind(`cc-${conditions}`);
    }),
  );
};

/**
 * The kind a licence statement names, or none when it is not one the finder classifies. Both the template code
 * (`cc-by-sa-4.0`, `pd`) and the short name (`CC BY-SA 4.0`, `Public domain`) fit.
 */
const classify = (statement: string): Option.Option<LicenceKind> => {
  const text = normalized(statement);

  if (CC0.test(text)) {
    return Option.some('cc0');
  }

  if (PUBLIC_DOMAIN.test(text)) {
    return Option.some('public-domain');
  }

  return creativeCommonsKind(text);
};

/**
 * The kind of licence a file's statements name: the one kind they all classify to, or `unknown` when there are none,
 * when two disagree or when one names a licence the finder cannot classify.
 */
export const commonsLicenceKind = (statements: readonly Option.Option<string>[]): LicenceKind => {
  const kinds = Array.map(Array.getSomes(statements), classify);

  return pipe(
    Option.all(kinds),
    Option.map(Array.dedupe),
    Option.filter((distinct) => {
      return distinct.length === 1;
    }),
    Option.flatMap(Array.head),
    Option.getOrElse(Function.constant<LicenceKind>('unknown')),
  );
};
