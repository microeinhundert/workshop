import { Function, Option } from 'effect';

import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import { countryAt } from '#src/shared/model/geography/country-locator.ts';
import type { GeoPoint } from '#src/shared/model/geography/geo-point.ts';
import { placeMentionedIn } from '#src/shared/model/geography/place-mentions.ts';
import { type SnapshotLocation, UNKNOWN_LOCATION } from '#src/shared/model/snapshot-location.ts';

/**
 * What a provider's answer holds about where a photograph was taken: the camera's coordinate, the country its explicit
 * capture-location metadata names, and the words of its categories and tags.
 */
export interface LocationClues {
  readonly cameraPoint: Option.Option<GeoPoint>;
  readonly captureCountry: Option.Option<CountryCode>;
  readonly mentions: readonly string[];
}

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
