import { LookupTable } from '@microeinhundert/effect-kit';
import { Function, Option } from 'effect';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import { CC0_LICENCE, CREATIVE_COMMONS_LICENCES, type KnownLicence, type LicenceKind, PUBLIC_DOMAIN_MARK } from '#src/shared/model/licence.ts';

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
 * What an Openverse licence code stands for, by the code: the Creative Commons condition codes, and Openverse's own
 * two for the public dedications.
 */
const KNOWN_LICENCES = LookupTable.make({
  ...CREATIVE_COMMONS_LICENCES,
  cc0: CC0_LICENCE,
  pdm: PUBLIC_DOMAIN_MARK,
});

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
  const licence = KNOWN_LICENCES.lookup(image.license);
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
