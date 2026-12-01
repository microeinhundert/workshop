import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { countryOfCode } from '#src/shared/model/geography/country-codes.ts';
import { resolveLocation } from '#src/shared/model/snapshot-location-resolution.ts';

/**
 * No clue of a location.
 */
const NO_CLUES = {
  cameraPoint: Option.none(),
  captureCountry: Option.none(),
  mentions: [],
};

describe('Location evidence', () => {
  it('rests on the camera coordinate first, naming its country', () => {
    assert.deepStrictEqual(
      resolveLocation({
        ...NO_CLUES,
        cameraPoint: Option.some({
          lat: 52.52,
          lon: 13.4,
        }),
        captureCountry: Option.some('FR'),
        mentions: ['Photographs of Spain'],
      }),
      {
        country: 'DE',
        evidence: 'gps',
        point: {
          lat: 52.52,
          lon: 13.4,
        },
      },
    );
  });

  it('maps a Canary Islands coordinate to Spain', () => {
    assert.deepStrictEqual(
      resolveLocation({
        ...NO_CLUES,
        cameraPoint: Option.some({
          lat: 28.29,
          lon: -16.63,
        }),
      }).country,
      'ES',
    );
  });

  it('falls to the capture-location metadata when the camera coordinate is outside every boundary', () => {
    assert.deepStrictEqual(
      resolveLocation({
        ...NO_CLUES,
        cameraPoint: Option.some({
          lat: 40.71,
          lon: -74,
        }),
        captureCountry: Option.some('DE'),
      }),
      {
        country: 'DE',
        evidence: 'metadata',
      },
    );
  });

  it('is unknown for a coordinate outside every boundary and no other evidence', () => {
    assert.deepStrictEqual(
      resolveLocation({
        ...NO_CLUES,
        cameraPoint: Option.some({
          lat: 40.71,
          lon: -74,
        }),
      }),
      {
        evidence: 'unknown',
      },
    );
  });

  it('infers a country from the words of its categories only as inferred', () => {
    assert.deepStrictEqual(
      resolveLocation({
        ...NO_CLUES,
        mentions: ['Beaches of Spain', 'Summer 2024'],
      }),
      {
        country: 'ES',
        evidence: 'inferred',
      },
    );
  });

  it('infers a shortcut place, and its country, from a category that names it', () => {
    assert.deepStrictEqual(
      resolveLocation({
        ...NO_CLUES,
        mentions: ['Buildings in Hamburg'],
      }),
      {
        country: 'DE',
        evidence: 'inferred',
        place: 'hamburg',
      },
    );
  });

  it('is unknown without any evidence', () => {
    assert.deepStrictEqual(resolveLocation(NO_CLUES), {
      evidence: 'unknown',
    });
  });

  it('reads an ISO alpha-2 or alpha-3 code as its country', () => {
    assert.deepStrictEqual(countryOfCode('de'), Option.some('DE'));
    assert.deepStrictEqual(countryOfCode(' DEU '), Option.some('DE'));
    assert.deepStrictEqual(countryOfCode('XX'), Option.none());
  });
});
