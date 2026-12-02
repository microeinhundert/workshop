import { CountryCodeSchema } from '@microeinhundert/studio-image-search/shared/model/geography/country-code.ts';
import { countryNameOf } from '@microeinhundert/studio-image-search/shared/model/geography/country-names.ts';
import { PLACES } from '@microeinhundert/studio-image-search/shared/model/geography/places.ts';
import { Array, Order } from 'effect';

import type { SnapshotFilterChoice, SnapshotFilterOption } from '#src/features/snapshots/model/snapshot-filter-choice.ts';

/**
 * The order of a filter's choices: by how they read.
 */
const BY_LABEL = Order.mapInput(Order.String, (option: SnapshotFilterOption) => {
  return option.label;
});

/**
 * The filters of where a photograph was taken, as the sidebar offers them: a country of the bundled boundaries, a
 * shortcut place (the German cities and regions and the European holiday destinations), and how strictly the location's
 * evidence is held. A shortcut is pushed to the provider as a box and checked again against each snapshot's camera
 * coordinate; an unknown location never passes any of them.
 */
export const LOCATION_FILTER_CHOICES: readonly SnapshotFilterChoice[] = [
  {
    label: 'Country',
    name: 'country',
    options: [
      {
        label: 'Any country',
        value: '',
      },
      ...Array.sort(
        Array.map(CountryCodeSchema.literals, (code) => {
          return {
            label: countryNameOf(code),
            value: code,
          };
        }),
        BY_LABEL,
      ),
    ],
  },
  {
    label: 'Place',
    name: 'place',
    options: [
      {
        label: 'Anywhere',
        value: '',
      },
      ...Array.map(PLACES, (place) => {
        return {
          label: place.label,
          value: place.id,
        };
      }),
    ],
  },
  {
    label: 'Location evidence',
    name: 'locationEvidence',
    options: [
      {
        detail: 'The camera’s coordinates or capture-location metadata',
        label: 'Strict',
        value: 'strict',
      },
      {
        detail: 'Also locations inferred from categories and tags',
        label: 'With inferred locations',
        value: 'with-inferred',
      },
    ],
  },
];
