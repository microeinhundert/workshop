import { LookupTable } from '@studio/effect-kit';
import { Function, Option, Predicate, Schema } from 'effect';

import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import { isPointInBox } from '#src/shared/model/geography/geo-point.ts';
import type { PlaceId } from '#src/shared/model/geography/place-id.ts';
import { placeOf } from '#src/shared/model/geography/places.ts';
import type { LocationEvidence, SnapshotLocation } from '#src/shared/model/snapshot-location.ts';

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

  return Option.match(Option.fromUndefinedOr(location.point), {
    onNone: () => {
      return location.place === place;
    },
    onSome: (point) => {
      return isPointInBox(placeOf(place).box, point);
    },
  });
};

/**
 * What each evidence class holds the filter to: the camera's coordinates and capture-location metadata always count, an
 * inferred location only when the filter includes them, an unknown one never.
 */
const EVIDENCE_HOLDS = LookupTable.make<LocationEvidence, Predicate.Predicate<LocationFilter>>({
  gps: Function.constTrue,
  inferred: (filter) => {
    return filter.locationEvidence === 'with-inferred';
  },
  metadata: Function.constTrue,
  unknown: Function.constFalse,
});

/**
 * Whether a location's evidence is strong enough for the filter.
 */
const isEvidenceEnough = (filter: LocationFilter, location: SnapshotLocation) => {
  return LookupTable.get(EVIDENCE_HOLDS, location.evidence)(filter);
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
