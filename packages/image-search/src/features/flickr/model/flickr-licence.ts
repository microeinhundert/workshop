import { LookupTable } from '@studio/effect-kit';
import { Array, Function, Option, pipe, Result } from 'effect';

import type { FlickrLicencesResponse } from '#src/features/flickr/model/flickr-responses.ts';
import { optionalField } from '#src/shared/lib/optional-field.ts';
import { isLicenceAllowed, type LicenceKind } from '#src/shared/model/licence.ts';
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
 * A licence the finder can classify: its kind and the name it is shown under before its version.
 */
interface KnownLicence {
  readonly kind: LicenceKind;
  readonly name: string;
}

/**
 * The Creative Commons terms address of a licence: its code (`by-nc-sa`, `zero`, `mark`) and its version.
 */
const TERMS_URL = /^https?:\/\/creativecommons\.org\/(?:licenses|publicdomain)\/([a-z-]+)\/(\d\.\d)\/?$/u;

/**
 * The licence codes of Creative Commons terms addresses the finder can classify.
 */
type TermsCode = 'by' | 'by-nc' | 'by-nc-nd' | 'by-nc-sa' | 'by-nd' | 'by-sa' | 'mark' | 'zero';

/**
 * What a terms address's code stands for.
 */
const KNOWN_LICENCES = LookupTable.make<TermsCode, KnownLicence>({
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
  mark: {
    kind: 'public-domain',
    name: 'Public Domain Mark',
  },
  zero: {
    kind: 'cc0',
    name: 'CC0',
  },
});

/**
 * The licence a terms address names, with its name and version (`CC BY 2.0`); none for an address that is no Creative
 * Commons terms address, such as Flickr's own ("All Rights Reserved", "No known copyright restrictions"), whose
 * licences stay unknown.
 */
const classified = (id: number, url: string): Option.Option<FlickrLicence> => {
  return pipe(
    Option.fromNullOr(TERMS_URL.exec(url)),
    Option.flatMap((match) => {
      return Option.all([Array.get(match, 1), Array.get(match, 2)]);
    }),
    Option.flatMap(([code, version]) => {
      return Option.map(LookupTable.lookup(KNOWN_LICENCES, code), (known) => {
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
