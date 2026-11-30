import { Function, Match, Option } from 'effect';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import type { LicenceKind } from '#src/shared/model/licence.ts';

/**
 * What an Openverse image states of its licence: the code, the address of the terms and the version, the last two
 * left empty with `null`.
 */
interface OpenverseLicenceFields {
  readonly license: string;
  readonly license_url?: null | string;
  readonly license_version?: null | string;
}

/**
 * A licence the finder can classify: its kind, and the name it is shown under before its version.
 */
interface KnownLicence {
  readonly kind: LicenceKind;
  readonly name: string;
}

/**
 * A known licence as a choice.
 */
const known = (kind: LicenceKind, name: string): Option.Option<KnownLicence> => {
  return Option.some({
    kind,
    name,
  });
};

/**
 * What an Openverse licence code stands for, when the finder can classify it.
 */
const knownLicenceOf = (code: string) => {
  return Match.value(code).pipe(
    Match.when('by', Function.constant(known('cc-by', 'CC BY'))),
    Match.when('by-nc', Function.constant(known('cc-by-nc', 'CC BY-NC'))),
    Match.when('by-nc-nd', Function.constant(known('cc-by-nc-nd', 'CC BY-NC-ND'))),
    Match.when('by-nc-sa', Function.constant(known('cc-by-nc-sa', 'CC BY-NC-SA'))),
    Match.when('by-nd', Function.constant(known('cc-by-nd', 'CC BY-ND'))),
    Match.when('by-sa', Function.constant(known('cc-by-sa', 'CC BY-SA'))),
    Match.when('cc0', Function.constant(known('cc0', 'CC0'))),
    Match.when('pdm', Function.constant(known('public-domain', 'Public Domain Mark'))),
    Match.orElse(Function.constant(Option.none<KnownLicence>())),
  );
};

/**
 * The name of a licence with its version, when Openverse states one.
 */
const nameOf = (licence: KnownLicence, version: Option.Option<string>) => {
  return Option.match(version, {
    onNone: Function.constant(licence.name),
    onSome: (number) => {
      return `${licence.name} ${number}`;
    },
  });
};

/**
 * The licence an Openverse image states: its kind, `unknown` for a code the finder cannot classify, and its short name
 * with the version, and the address of its terms, when Openverse gives them.
 */
export const openverseLicence = (image: OpenverseLicenceFields) => {
  const licence = knownLicenceOf(image.license);
  const version = Option.fromNullishOr(image.license_version);

  return {
    kind: Option.match(licence, {
      onNone: Function.constant<LicenceKind>('unknown'),
      onSome: (matched) => {
        return matched.kind;
      },
    }),
    ...optionalField(
      'name',
      Option.map(licence, (matched) => {
        return nameOf(matched, version);
      }),
    ),
    ...optionalField('url', Option.fromNullishOr(image.license_url)),
  };
};
