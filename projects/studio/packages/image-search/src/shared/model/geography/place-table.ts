import { LookupTable } from '@microeinhundert/effect-kit';

import type { PlaceDefinition } from '#src/shared/model/geography/place-definition.ts';
import type { PlaceId } from '#src/shared/model/geography/place-id.ts';

/**
 * Every shortcut place by its id: its type holds one place for each id of `PlaceId` and no other, so a missing or an
 * extra place does not compile. A box is a coarse bound, wider than the place it names, so a shortcut for a region (the
 * Greek islands) may take in a stretch of the mainland.
 */
export const PLACE_TABLE = LookupTable.make<PlaceId, PlaceDefinition>({
  algarve: {
    box: {
      east: -7.35,
      north: 37.45,
      south: 36.95,
      west: -9,
    },
    country: 'PT',
    label: 'Algarve',
  },
  amsterdam: {
    box: {
      east: 5.05,
      north: 52.43,
      south: 52.28,
      west: 4.73,
    },
    country: 'NL',
    label: 'Amsterdam',
  },
  'bavarian-alps': {
    box: {
      east: 13.1,
      north: 47.85,
      south: 47.4,
      west: 10.2,
    },
    country: 'DE',
    label: 'Bavarian Alps',
  },
  berlin: {
    box: {
      east: 13.77,
      north: 52.68,
      south: 52.33,
      west: 13.08,
    },
    country: 'DE',
    label: 'Berlin',
  },
  'canary-islands': {
    box: {
      east: -13.3,
      north: 29.4,
      south: 27.6,
      west: -18.3,
    },
    country: 'ES',
    label: 'Canary Islands',
  },
  'croatian-coast': {
    box: {
      east: 18.6,
      north: 45.55,
      south: 42.35,
      west: 13.4,
    },
    country: 'HR',
    label: 'Croatian coast',
  },
  'greek-islands': {
    box: {
      east: 28.4,
      north: 37.8,
      south: 34.8,
      west: 23.3,
    },
    country: 'GR',
    label: 'Greek islands',
  },
  hamburg: {
    box: {
      east: 10.35,
      north: 53.75,
      south: 53.4,
      west: 9.7,
    },
    country: 'DE',
    label: 'Hamburg',
  },
  'lake-garda': {
    box: {
      east: 10.95,
      north: 45.95,
      south: 45.4,
      west: 10.4,
    },
    country: 'IT',
    label: 'Lake Garda',
  },
  mainz: {
    box: {
      east: 8.4,
      north: 50.03,
      south: 49.93,
      west: 8.15,
    },
    country: 'DE',
    label: 'Mainz',
  },
  mallorca: {
    box: {
      east: 3.5,
      north: 40,
      south: 39.2,
      west: 2.3,
    },
    country: 'ES',
    label: 'Mallorca',
  },
  munich: {
    box: {
      east: 11.73,
      north: 48.25,
      south: 48.06,
      west: 11.36,
    },
    country: 'DE',
    label: 'Munich',
  },
  'north-sea': {
    box: {
      east: 9,
      north: 55.1,
      south: 53.3,
      west: 5,
    },
    label: 'North Sea',
  },
  paris: {
    box: {
      east: 2.55,
      north: 48.97,
      south: 48.75,
      west: 2.15,
    },
    country: 'FR',
    label: 'Paris',
  },
  wiesbaden: {
    box: {
      east: 8.4,
      north: 50.16,
      south: 50.02,
      west: 8.1,
    },
    country: 'DE',
    label: 'Wiesbaden',
  },
});
