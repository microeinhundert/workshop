import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, Result, String } from 'effect';

import type { FlickrLicencesResponse } from '#src/features/flickr/model/flickr-responses.ts';
import { optionalField } from '#src/shared/lib/optional-field.ts';
import { CC0_LICENCE, CREATIVE_COMMONS_LICENCES, isLicenceAllowed, type LicenceKind, PUBLIC_DOMAIN_MARK } from '#src/shared/model/licence.ts';
import type { SnapshotLicence } from '#src/shared/model/snapshot.ts';

/**
 * A licence Flickr lists that the finder can classify: its id on Flickr, its kind, the name it is shown under and the
 * address of its terms.
 */
export interface FlickrLicence {
  readonly id: number;
  readonly kind: LicenceKind;
  readonly name: string;
  readonly url: string;
}

/**
 * The licences Flickr lists, as far as the finder can classify them.
 */
export type FlickrLicences = readonly FlickrLicence[];

/**
 * The Creative Commons terms address of a licence: its code (`by-nc-sa`, `zero`, `mark`) and its version.
 */
const TERMS_URL = /^https?:\/\/creativecommons\.org\/(?:licenses|publicdomain)\/([a-z-]+)\/(\d\.\d)\/?$/u;

/**
 * What a terms address's code stands for: the Creative Commons condition codes, and the two the public dedications'
 * addresses carry.
 */
const KNOWN_LICENCES = LookupTable.make({
  ...CREATIVE_COMMONS_LICENCES,
  mark: PUBLIC_DOMAIN_MARK,
  zero: CC0_LICENCE,
});

/**
 * The licence a terms address names, with its name and version (`CC BY 2.0`); none for an address that is no Creative
 * Commons terms address, such as Flickr's own ("All Rights Reserved", "No known copyright restrictions"), whose
 * licences stay unknown.
 */
const classified = (id: number, url: string): Option.Option<FlickrLicence> => {
  return pipe(
    url,
    String.match(TERMS_URL),
    Option.flatMap((match) => {
      return Option.all([Array.get(match, 1), Array.get(match, 2)]);
    }),
    Option.flatMap(([code, version]) => {
      return Option.map(KNOWN_LICENCES.lookup(code), (known) => {
        return {
          id,
          kind: known.kind,
          name: `${known.name} ${version}`,
          url,
        };
      });
    }),
  );
};

/**
 * The licences of Flickr's list, resolved by the address of their terms rather than by their ids, which Flickr may
 * number differently: the ones the finder can classify.
 */
export const flickrLicencesOf = (response: FlickrLicencesResponse): FlickrLicences => {
  return Array.getSomes(
    Array.map(response.licenses.license, (licence) => {
      return classified(licence.id, licence.url);
    }),
  );
};

/**
 * The ids of the licences a search asks for, comma-separated: every one a noncommercial use may pass (the broadest
 * mode), which keeps the no-derivatives ones from filling a page only to be dropped.
 */
export const searchableLicenceIds = (licences: FlickrLicences) => {
  return pipe(
    licences,
    Array.filterMap((licence) => {
      return Result.map(
        Result.liftPredicate(
          licence,
          (candidate) => {
            return isLicenceAllowed(candidate.kind, 'noncommercial');
          },
          Function.constVoid,
        ),
        (allowed) => {
          return `${allowed.id}`;
        },
      );
    }),
    Array.join(','),
  );
};

/**
 * The licence a photograph states by its licence id: its kind, name and terms, `unknown` for an id the list does not
 * classify.
 */
export const licenceOf = (licences: FlickrLicences, id: number): SnapshotLicence => {
  const found = Array.findFirst(licences, (licence) => {
    return licence.id === id;
  });

  return {
    kind: Option.match(found, {
      onNone: Function.constant<LicenceKind>('unknown'),
      onSome: (licence) => {
        return licence.kind;
      },
    }),
    ...optionalField(
      'name',
      Option.map(found, (licence) => {
        return licence.name;
      }),
    ),
    ...optionalField(
      'url',
      Option.map(found, (licence) => {
        return licence.url;
      }),
    ),
  };
};
