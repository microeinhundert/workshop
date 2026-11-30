import { LookupTable } from '@studio/effect-kit';
import { Function, Option } from 'effect';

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
 * The licence codes of Openverse the finder can classify.
 */
type OpenverseLicenceCode = 'by' | 'by-nc' | 'by-nc-nd' | 'by-nc-sa' | 'by-nd' | 'by-sa' | 'cc0' | 'pdm';

/**
 * What an Openverse licence code stands for, by the code.
 */
const KNOWN_LICENCES = LookupTable.make<OpenverseLicenceCode, KnownLicence>({
  by: {
    kind: 'cc-by',
    name: 'CC BY',
  },
  'by-nc': {
    kind: 'cc-by-nc',
    name: 'CC BY-NC',
  },
  'by-nc-nd': {
    kind: 'cc-by-nc-nd',
    name: 'CC BY-NC-ND',
  },
  'by-nc-sa': {
    kind: 'cc-by-nc-sa',
    name: 'CC BY-NC-SA',
  },
  'by-nd': {
    kind: 'cc-by-nd',
    name: 'CC BY-ND',
  },
  'by-sa': {
    kind: 'cc-by-sa',
    name: 'CC BY-SA',
  },
  cc0: {
    kind: 'cc0',
    name: 'CC0',
  },
  pdm: {
    kind: 'public-domain',
    name: 'Public Domain Mark',
  },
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
  const licence = LookupTable.lookup(KNOWN_LICENCES, image.license);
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
