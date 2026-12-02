import { Schema } from 'effect';

import { CountryCodeSchema } from '#src/shared/model/geography/country-code.ts';
import { GeoPointSchema } from '#src/shared/model/geography/geo-point.ts';
import { PlaceIdSchema } from '#src/shared/model/geography/place-id.ts';

/**
 * How well a snapshot's location is supported: by the camera's own coordinates (`gps`: the camera viewpoint, public
 * EXIF GPS or the provider's geo of the camera), by explicit capture-location metadata (`metadata`), only by what its
 * categories and tags say (`inferred`), or not at all (`unknown`).
 */
export const LocationEvidenceSchema = Schema.Literals(['gps', 'metadata', 'inferred', 'unknown']);

/**
 * How well a snapshot's location is supported, as {@link LocationEvidenceSchema} decodes it.
 */
export type LocationEvidence = typeof LocationEvidenceSchema.Type;

/**
 * Where a snapshot was taken and how well that is supported: its evidence class, and what the evidence names: the
 * country, the camera's coordinate (`gps` only) and a shortcut place (`inferred` only). `unknown` names nothing. Where
 * the photograph shows, the depicted place, is never part of it.
 */
export const SnapshotLocationSchema = Schema.Struct({
  country: Schema.optionalKey(CountryCodeSchema),
  evidence: LocationEvidenceSchema,
  place: Schema.optionalKey(PlaceIdSchema),
  point: Schema.optionalKey(GeoPointSchema),
});

/**
 * Where a snapshot was taken, as {@link SnapshotLocationSchema} decodes it.
 */
export type SnapshotLocation = typeof SnapshotLocationSchema.Type;

/**
 * A location nothing supports.
 */
export const UNKNOWN_LOCATION: SnapshotLocation = {
  evidence: 'unknown',
};
