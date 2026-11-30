import { Function, Match, Option, pipe, Predicate, Schema } from 'effect';

import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import { type GeoBox, isPointInBox } from '#src/shared/model/geography/geo-point.ts';
import type { PlaceId } from '#src/shared/model/geography/place-id.ts';
import { placeOf } from '#src/shared/model/geography/places.ts';
import type { SnapshotLocation } from '#src/shared/model/snapshot-location.ts';

/**
 * How strictly a location filter holds: only locations the camera's coordinates or capture-location metadata support
 * (`strict`), or also the ones categories and tags only suggest (`with-inferred`, an explicit choice). An unknown
 * location never passes a location filter.
 */
export const LocationEvidenceFilterSchema = Schema.Literals(['strict', 'with-inferred']);

/**
 * How strictly a location filter holds, as {@link LocationEvidenceFilterSchema} decodes it.
 */
export type LocationEvidenceFilter = typeof LocationEvidenceFilterSchema.Type;

/**
 * Where a search asks for photographs: a country and a shortcut place, either or both, and how strictly their evidence
 * is held.
 */
export interface LocationFilter {
  readonly country?: CountryCode;
  readonly locationEvidence: LocationEvidenceFilter;
  readonly place?: PlaceId;
}

/**
 * The part of a location filter that names where, without how strictly.
 */
export interface LocationTarget {
  readonly country?: CountryCode;
  readonly place?: PlaceId;
}

/**
 * Whether a location is in the country, when the filter names one.
 */
const isInCountry = (filter: LocationTarget, location: SnapshotLocation) => {
  return Predicate.isUndefined(filter.country) || location.country === filter.country;
};

/**
 * Whether a location is in the place, when the filter names one: a camera coordinate lies inside the place's box, an
 * inferred location names the place, and a country alone cannot say.
 */
const isInPlace = (filter: LocationTarget, location: SnapshotLocation) => {
  if (Predicate.isUndefined(filter.place)) {
    return true;
  }

  const { place } = filter;

  return Option.match(placeOf(place), {
    onNone: Function.constFalse,
    onSome: (found) => {
      return Option.match(Option.fromUndefinedOr(location.point), {
        onNone: () => {
          return location.place === place;
        },
        onSome: (point) => {
          return isPointInBox(found.box, point);
        },
      });
    },
  });
};

/**
 * Whether a location's evidence is strong enough: the camera's coordinates and capture-location metadata always are,
 * an inferred location only when the filter includes them, an unknown one never.
 */
const isEvidenceEnough = (filter: LocationFilter, location: SnapshotLocation) => {
  return Match.value(location.evidence).pipe(
    Match.when('gps', Function.constTrue),
    Match.when('metadata', Function.constTrue),
    Match.when('inferred', () => {
      return filter.locationEvidence === 'with-inferred';
    }),
    Match.when('unknown', Function.constFalse),
    Match.exhaustive,
  );
};

/**
 * Whether the filter asks for a country or a place.
 */
const isAsking = (filter: LocationTarget) => {
  return Predicate.isNotUndefined(filter.country) || Predicate.isNotUndefined(filter.place);
};

/**
 * Whether a snapshot's location passes a location filter: a filter that names neither country nor place lets every
 * location through; otherwise the location's evidence must be strong enough (an unknown location is never) and name
 * the country and the place.
 */
export const isLocationAllowed = (filter: LocationFilter, location: SnapshotLocation) => {
  if (!isAsking(filter)) {
    return true;
  }

  if (!isEvidenceEnough(filter, location)) {
    return false;
  }

  return isInCountry(filter, location) && isInPlace(filter, location);
};

/**
 * The area a search asks a provider for: the box of the shortcut place, which is small enough for a provider's
 * geosearch. A country asks for none: its name is a word of the search, and the camera's coordinates are checked on
 * every candidate.
 */
export const searchAreaOf = (target: LocationTarget): Option.Option<GeoBox> => {
  return pipe(
    Option.fromUndefinedOr(target.place),
    Option.flatMap(placeOf),
    Option.map((place) => {
      return place.box;
    }),
  );
};
