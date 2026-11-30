import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { isLocationAllowed, type LocationFilter, searchAreaOf } from '#src/shared/model/location-filter.ts';
import type { SnapshotLocation } from '#src/shared/model/snapshot-location.ts';

/**
 * A strict filter for Germany.
 */
const GERMANY: LocationFilter = {
  country: 'DE',
  locationEvidence: 'strict',
};

/**
 * A location the camera's coordinate in Hamburg supports.
 */
const IN_HAMBURG: SnapshotLocation = {
  country: 'DE',
  evidence: 'gps',
  point: {
    lat: 53.55,
    lon: 9.99,
  },
};

describe('Location filter', () => {
  it('lets every location through while it asks for none', () => {
    assert.isTrue(
      isLocationAllowed(
        {
          locationEvidence: 'strict',
        },
        {
          evidence: 'unknown',
        },
      ),
    );
  });

  it('holds a camera coordinate in the country to its country', () => {
    assert.isTrue(isLocationAllowed(GERMANY, IN_HAMBURG));

    assert.isFalse(
      isLocationAllowed(
        {
          ...GERMANY,
          country: 'ES',
        },
        IN_HAMBURG,
      ),
    );
  });

  it('holds capture-location metadata to its country', () => {
    assert.isTrue(
      isLocationAllowed(GERMANY, {
        country: 'DE',
        evidence: 'metadata',
      }),
    );
  });

  it('excludes an unknown location from a strict filter, and from one that includes inferred ones', () => {
    assert.isFalse(
      isLocationAllowed(GERMANY, {
        evidence: 'unknown',
      }),
    );

    assert.isFalse(
      isLocationAllowed(
        {
          ...GERMANY,
          locationEvidence: 'with-inferred',
        },
        {
          evidence: 'unknown',
        },
      ),
    );
  });

  it('excludes an inferred location from a strict filter, and admits it when inferred ones are included', () => {
    const inferred: SnapshotLocation = {
      country: 'DE',
      evidence: 'inferred',
    };

    assert.isFalse(isLocationAllowed(GERMANY, inferred));

    assert.isTrue(
      isLocationAllowed(
        {
          ...GERMANY,
          locationEvidence: 'with-inferred',
        },
        inferred,
      ),
    );
  });

  it('holds an inferred location to the country it names', () => {
    assert.isFalse(
      isLocationAllowed(
        {
          ...GERMANY,
          locationEvidence: 'with-inferred',
        },
        {
          country: 'ES',
          evidence: 'inferred',
        },
      ),
    );
  });

  it('holds a place to its box by the camera coordinate', () => {
    const hamburg: LocationFilter = {
      locationEvidence: 'strict',
      place: 'hamburg',
    };

    assert.isTrue(isLocationAllowed(hamburg, IN_HAMBURG));

    assert.isFalse(
      isLocationAllowed(
        {
          ...hamburg,
          place: 'berlin',
        },
        IN_HAMBURG,
      ),
    );
  });

  it('cannot place a country-only location in a city, and takes an inferred place by name', () => {
    const hamburg: LocationFilter = {
      locationEvidence: 'with-inferred',
      place: 'hamburg',
    };

    assert.isFalse(
      isLocationAllowed(hamburg, {
        country: 'DE',
        evidence: 'metadata',
      }),
    );

    assert.isFalse(
      isLocationAllowed(hamburg, {
        country: 'DE',
        evidence: 'inferred',
      }),
    );

    assert.isTrue(
      isLocationAllowed(hamburg, {
        country: 'DE',
        evidence: 'inferred',
        place: 'hamburg',
      }),
    );
  });

  it('asks the provider for the box of a place, else the box of a country, else for no area', () => {
    assert.deepStrictEqual(
      searchAreaOf({
        country: 'DE',
        place: 'mallorca',
      }),
      Option.some({
        east: 3.5,
        north: 40,
        south: 39.2,
        west: 2.3,
      }),
    );

    assert.isTrue(
      Option.isSome(
        searchAreaOf({
          country: 'DE',
        }),
      ),
    );

    assert.isTrue(Option.isNone(searchAreaOf({})));
  });

  it('bounds a country by its islands and separated territories too', () => {
    const area = searchAreaOf({
      country: 'ES',
    });

    assert.deepStrictEqual(
      Option.map(area, (box) => {
        return box.west;
      }),
      Option.some(-18.3),
    );
  });
});
