import { Array, type Option } from 'effect';

import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import type { GeoBox } from '#src/shared/model/geography/geo-point.ts';
import type { PlaceId } from '#src/shared/model/geography/place-id.ts';

/**
 * A place a search offers as a shortcut: its id, its name, the box that bounds it (the area a search asks a provider
 * for, and the area a camera coordinate must lie in), and its country when it lies in one.
 */
export interface Place {
  readonly box: GeoBox;
  readonly country?: CountryCode;
  readonly id: PlaceId;
  readonly label: string;
}

/**
 * The shortcuts, in the order a search offers them: Germany first, then the European holiday destinations. A box is a
 * coarse bound, wider than the place it names, so a shortcut for a region (the Greek islands) may take in a stretch of
 * the mainland.
 */
export const PLACES: readonly Place[] = [
  {
    box: {
      east: 8.4,
      north: 50.03,
      south: 49.93,
      west: 8.15,
    },
    country: 'DE',
    id: 'mainz',
    label: 'Mainz',
  },
  {
    box: {
      east: 8.4,
      north: 50.16,
      south: 50.02,
      west: 8.1,
    },
    country: 'DE',
    id: 'wiesbaden',
    label: 'Wiesbaden',
  },
  {
    box: {
      east: 13.77,
      north: 52.68,
      south: 52.33,
      west: 13.08,
    },
    country: 'DE',
    id: 'berlin',
    label: 'Berlin',
  },
  {
    box: {
      east: 10.35,
      north: 53.75,
      south: 53.4,
      west: 9.7,
    },
    country: 'DE',
    id: 'hamburg',
    label: 'Hamburg',
  },
  {
    box: {
      east: 11.73,
      north: 48.25,
      south: 48.06,
      west: 11.36,
    },
    country: 'DE',
    id: 'munich',
    label: 'Munich',
  },
  {
    box: {
      east: 9,
      north: 55.1,
      south: 53.3,
      west: 5,
    },
    id: 'north-sea',
    label: 'North Sea',
  },
  {
    box: {
      east: 13.1,
      north: 47.85,
      south: 47.4,
      west: 10.2,
    },
    country: 'DE',
    id: 'bavarian-alps',
    label: 'Bavarian Alps',
  },
  {
    box: {
      east: 3.5,
      north: 40,
      south: 39.2,
      west: 2.3,
    },
    country: 'ES',
    id: 'mallorca',
    label: 'Mallorca',
  },
  {
    box: {
      east: -13.3,
      north: 29.4,
      south: 27.6,
      west: -18.3,
    },
    country: 'ES',
    id: 'canary-islands',
    label: 'Canary Islands',
  },
  {
    box: {
      east: 10.95,
      north: 45.95,
      south: 45.4,
      west: 10.4,
    },
    country: 'IT',
    id: 'lake-garda',
    label: 'Lake Garda',
  },
  {
    box: {
      east: 18.6,
      north: 45.55,
      south: 42.35,
      west: 13.4,
    },
    country: 'HR',
    id: 'croatian-coast',
    label: 'Croatian coast',
  },
  {
    box: {
      east: 28.4,
      north: 37.8,
      south: 34.8,
      west: 23.3,
    },
    country: 'GR',
    id: 'greek-islands',
    label: 'Greek islands',
  },
  {
    box: {
      east: -7.35,
      north: 37.45,
      south: 36.95,
      west: -9,
    },
    country: 'PT',
    id: 'algarve',
    label: 'Algarve',
  },
  {
    box: {
      east: 2.55,
      north: 48.97,
      south: 48.75,
      west: 2.15,
    },
    country: 'FR',
    id: 'paris',
    label: 'Paris',
  },
  {
    box: {
      east: 5.05,
      north: 52.43,
      south: 52.28,
      west: 4.73,
    },
    country: 'NL',
    id: 'amsterdam',
    label: 'Amsterdam',
  },
];

/**
 * The shortcut an id names.
 */
export const placeOf = (id: PlaceId): Option.Option<Place> => {
  return Array.findFirst(PLACES, (place) => {
    return place.id === id;
  });
};
