import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { withExif } from '#tests/helpers/commons-edits.ts';
import { describedWith, withPageCoordinates } from '#tests/helpers/commons-location-edits.ts';
import { firstDatedSnapshot } from '#tests/helpers/commons-search.ts';

/**
 * The Brandenburg Gate in Berlin, as a camera location.
 */
const BERLIN = {
  lat: 52.5163,
  lon: 13.3777,
};

/**
 * A coordinate in New York, outside every bundled boundary.
 */
const NEW_YORK = {
  lat: 40.7128,
  lon: -74.006,
};

layer(NodeServices.layer)('Commons provider locations', (it) => {
  it.effect('reads the primary camera coordinate of the file page as GPS-supported', () => {
    return Effect.gen(function* () {
      const edit = yield* withPageCoordinates([
        {
          ...BERLIN,
          primary: true,
          type: 'camera',
        },
      ]);

      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        country: 'DE',
        evidence: 'gps',
        point: BERLIN,
      });
    });
  });

  it.effect('maps a camera coordinate in the Canary Islands to Spain', () => {
    return Effect.gen(function* () {
      const edit = yield* withPageCoordinates([
        {
          lat: 28.2916,
          lon: -16.6291,
          primary: true,
        },
      ]);

      const snapshot = yield* firstDatedSnapshot(edit);

      assert.strictEqual(snapshot.location.country, 'ES');
    });
  });

  it.effect('never reads a depicted place, object location, as the camera', () => {
    return Effect.gen(function* () {
      const edit = yield* withPageCoordinates([
        {
          ...BERLIN,
          name: 'object',
          type: 'object',
        },
        {
          ...BERLIN,
          primary: true,
          type: 'landmark',
        },
      ]);

      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        evidence: 'unknown',
      });
    });
  });

  it.effect('never reads the object coordinates of the extended metadata', () => {
    return Effect.gen(function* () {
      const edit = yield* describedWith({
        ObjectLatitude: BERLIN.lat,
        ObjectLongitude: BERLIN.lon,
      });

      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        evidence: 'unknown',
      });
    });
  });

  it.effect('reads the EXIF GPS of the extended metadata as GPS-supported, as numbers or as text', () => {
    return Effect.gen(function* () {
      const asNumbers = yield* describedWith({
        GPSLatitude: BERLIN.lat,
        GPSLongitude: BERLIN.lon,
      });

      const asText = yield* describedWith({
        GPSLatitude: `${BERLIN.lat}`,
        GPSLongitude: `${BERLIN.lon}`,
      });

      const fromNumbers = yield* firstDatedSnapshot(asNumbers);
      const fromText = yield* firstDatedSnapshot(asText);

      assert.deepStrictEqual(fromNumbers.location, {
        country: 'DE',
        evidence: 'gps',
        point: BERLIN,
      });

      assert.deepStrictEqual(fromText.location, fromNumbers.location);
    });
  });

  it.effect('is unknown for a camera coordinate outside every bundled boundary', () => {
    return Effect.gen(function* () {
      const edit = yield* describedWith({
        GPSLatitude: NEW_YORK.lat,
        GPSLongitude: NEW_YORK.lon,
      });

      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        evidence: 'unknown',
      });
    });
  });

  it.effect('is unknown for a coordinate that is no position', () => {
    return Effect.gen(function* () {
      const edit = yield* describedWith({
        GPSLatitude: 'north',
        GPSLongitude: 913,
      });

      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        evidence: 'unknown',
      });
    });
  });

  it.effect('reads the country code of the capture location in the file metadata as metadata-supported', () => {
    return Effect.gen(function* () {
      const edit = yield* withExif('CountryCodeCreated', 'DEU');
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        country: 'DE',
        evidence: 'metadata',
      });
    });
  });

  it.effect('never reads the bare country code, which may name the location shown', () => {
    return Effect.gen(function* () {
      const edit = yield* withExif('CountryCode', 'DEU');
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        evidence: 'unknown',
      });
    });
  });

  it.effect('reads only coordinates on Earth as the camera, a coordinate on another globe never', () => {
    return Effect.gen(function* () {
      const onMars = yield* withPageCoordinates([
        {
          ...BERLIN,
          globe: 'mars',
          primary: true,
        },
      ]);

      const onEarth = yield* withPageCoordinates([
        {
          ...BERLIN,
          globe: 'earth',
          primary: true,
        },
      ]);

      const fromMars = yield* firstDatedSnapshot(onMars);
      const fromEarth = yield* firstDatedSnapshot(onEarth);

      assert.deepStrictEqual([fromMars.location.evidence, fromEarth.location.evidence], ['unknown', 'gps']);
    });
  });

  it.effect('never reads the country code of the location shown as the capture location', () => {
    return Effect.gen(function* () {
      const edit = yield* withExif('CountryCodeDest', 'DEU');
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        evidence: 'unknown',
      });
    });
  });

  it.effect('prefers the camera coordinate to the capture-location metadata', () => {
    return Effect.gen(function* () {
      const withCountry = yield* withExif('CountryCodeCreated', 'ESP');

      const withCamera = yield* describedWith({
        GPSLatitude: BERLIN.lat,
        GPSLongitude: BERLIN.lon,
      });

      const snapshot = yield* firstDatedSnapshot((text) => {
        return withCountry(withCamera(text));
      });

      assert.strictEqual(snapshot.location.evidence, 'gps');
      assert.strictEqual(snapshot.location.country, 'DE');
    });
  });

  it.effect('reads the categories as inferred only', () => {
    return Effect.gen(function* () {
      const edit = yield* describedWith({
        Categories: 'Beaches of Spain|Summer 2024',
      });

      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        country: 'ES',
        evidence: 'inferred',
      });
    });
  });

  it.effect('does not take the uploader or creator in Germany for a German location', () => {
    return Effect.gen(function* () {
      const edit = yield* describedWith({
        Artist: 'Hans, uploaded from Germany',
        ImageDescription: 'A beach, photographed by a visitor from Berlin, Germany',
      });

      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.location, {
        evidence: 'unknown',
      });
    });
  });
});
