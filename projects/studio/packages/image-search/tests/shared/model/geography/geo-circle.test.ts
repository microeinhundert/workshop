import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { circleAround, distanceKm } from '#src/shared/model/geography/geo-circle.ts';
import { PLACES } from '#src/shared/model/geography/places.ts';

describe('Geo circle', () => {
  it('measures a degree of latitude as about 111 kilometres', () => {
    const distance = distanceKm(
      {
        lat: 50,
        lon: 8,
      },
      {
        lat: 51,
        lon: 8,
      },
    );

    assert.approximately(distance, 111.2, 0.1);
  });

  it('centres on the box and reaches its farthest corner, rounded up', () => {
    assert.deepStrictEqual(
      circleAround({
        east: 8.4,
        north: 50.03,
        south: 49.93,
        west: 8.15,
      }),
      {
        lat: 49.98,
        lon: 8.275,
        radiusKm: 11,
      },
    );
  });

  it('covers every corner of every shortcut place', () => {
    const uncovered = Array.filter(PLACES, (place) => {
      const circle = circleAround(place.box);

      return Array.some(
        [
          {
            lat: place.box.north,
            lon: place.box.east,
          },
          {
            lat: place.box.north,
            lon: place.box.west,
          },
          {
            lat: place.box.south,
            lon: place.box.east,
          },
          {
            lat: place.box.south,
            lon: place.box.west,
          },
        ],
        (corner) => {
          return distanceKm(circle, corner) > circle.radiusKm;
        },
      );
    });

    assert.deepStrictEqual(uncovered, []);
  });
});
