import { Function, Option, Schema } from 'effect';

import { CountryCodeSchema } from '#src/shared/model/geography/country-code.ts';
import { countryAt } from '#src/shared/model/geography/country-locator.ts';
import { type GeoPoint, GeoPointSchema } from '#src/shared/model/geography/geo-point.ts';
import { PlaceIdSchema } from '#src/shared/model/geography/place-id.ts';
import { placeMentionedIn } from '#src/shared/model/geography/place-mentions.ts';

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
 * What a provider's answer holds about where a photograph was taken: the camera's coordinate, the country its explicit
 * capture-location metadata names, and the words of its categories and tags.
 */
export interface LocationClues {
  readonly cameraPoint: Option.Option<GeoPoint>;
  readonly captureCountry: Option.Option<typeof CountryCodeSchema.Type>;
  readonly mentions: readonly string[];
}

/**
 * A location nothing supports.
 */
export const UNKNOWN_LOCATION: SnapshotLocation = {
  evidence: 'unknown',
};

/**
 * The location a camera coordinate supports, when it lies inside a bundled boundary.
 */
const fromCamera = (clues: LocationClues): Option.Option<SnapshotLocation> => {
  return Option.flatMap(clues.cameraPoint, (point) => {
    return Option.map(countryAt(point), (country) => {
      return {
        country,
        evidence: 'gps',
        point,
      };
    });
  });
};

/**
 * The location explicit capture-location metadata supports.
 */
const fromMetadata = (clues: LocationClues): Option.Option<SnapshotLocation> => {
  return Option.map(clues.captureCountry, (country) => {
    return {
      country,
      evidence: 'metadata',
    };
  });
};

/**
 * The location the words of categories and tags suggest: a guess, kept as `inferred`.
 */
const fromMentions = (clues: LocationClues): Option.Option<SnapshotLocation> => {
  return Option.map(placeMentionedIn(clues.mentions), (mention) => {
    return {
      ...mention,
      evidence: 'inferred',
    };
  });
};

/**
 * Where a snapshot was taken, from the strongest clue that supports it, in order: the camera's coordinate mapped to a
 * country by the bundled boundaries (a coordinate outside every one supports nothing), explicit capture-location
 * metadata, then the words of categories and tags as inferred; with none, unknown. A depicted place's coordinate is not
 * a clue, and no geocoding service is called.
 */
export const resolveLocation = (clues: LocationClues): SnapshotLocation => {
  return fromCamera(clues).pipe(
    Option.orElse(() => {
      return fromMetadata(clues);
    }),
    Option.orElse(() => {
      return fromMentions(clues);
    }),
    Option.getOrElse(Function.constant(UNKNOWN_LOCATION)),
  );
};
