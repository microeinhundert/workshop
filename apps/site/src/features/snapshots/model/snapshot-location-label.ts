import { LookupTable } from '@studio/effect-kit';
import { boundaryOf } from '@studio/image-search/shared/model/geography/country-boundaries.ts';
import { placeOf } from '@studio/image-search/shared/model/geography/places.ts';
import type { LocationEvidence, SnapshotLocation } from '@studio/image-search/shared/model/snapshot-location.ts';
import { Array, Function, Match, Option } from 'effect';

/**
 * How each evidence class of a location reads: the camera's own coordinates, explicit capture-location metadata, only
 * what categories and tags suggest, or nothing.
 */
const LOCATION_EVIDENCE_LABELS = LookupTable.make<LocationEvidence, string>({
  gps: 'GPS-supported',
  inferred: 'Inferred',
  metadata: 'Metadata-supported',
  unknown: 'Unknown',
});

/**
 * The names of the places a location says, the shortcut place before its country.
 */
const placeNamesOf = (location: SnapshotLocation) => {
  const place = Option.flatMap(Option.fromUndefinedOr(location.place), placeOf);
  const country = Option.flatMap(Option.fromUndefinedOr(location.country), boundaryOf);

  return Array.getSomes([
    Option.map(place, (found) => {
      return found.label;
    }),
    Option.map(country, (found) => {
      return found.name;
    }),
  ]);
};

/**
 * How the evidence class of a location reads: the camera's own coordinates, explicit capture-location metadata, only
 * what categories and tags suggest, or nothing.
 */
export const locationEvidenceLabel = (evidence: LocationEvidence) => {
  return LookupTable.get(LOCATION_EVIDENCE_LABELS, evidence);
};

/**
 * The names of the places a location says, as one line: the shortcut place before its country, none while it names none.
 */
export const locationPlacesLabel = (location: SnapshotLocation) => {
  return Array.join(placeNamesOf(location), ', ');
};

/**
 * Where a snapshot was taken as its tile reads it, with its evidence class: `Germany · GPS-supported`,
 * `Hamburg, Germany · Inferred`, or `Location unknown`.
 */
export const locationLabel = (location: SnapshotLocation) => {
  return Match.value(location.evidence).pipe(
    Match.when('unknown', Function.constant('Location unknown')),
    Match.orElse((evidence) => {
      return `${locationPlacesLabel(location)} · ${locationEvidenceLabel(evidence)}`;
    }),
  );
};
