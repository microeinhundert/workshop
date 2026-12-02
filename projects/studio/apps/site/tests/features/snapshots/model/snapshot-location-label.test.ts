import { assert, describe, it } from '@effect/vitest';
import type { SnapshotLocation } from '@microeinhundert/studio-image-search/shared/model/snapshot-location.ts';

import { locationLabel } from '#src/features/snapshots/model/snapshot-location-label.ts';

describe('Snapshot location label', () => {
  it.each<{
    readonly label: string;
    readonly location: SnapshotLocation;
  }>([
    {
      label: 'Germany · GPS-supported',
      location: {
        country: 'DE',
        evidence: 'gps',
        point: {
          lat: 52.52,
          lon: 13.4,
        },
      },
    },
    {
      label: 'Germany · Metadata-supported',
      location: {
        country: 'DE',
        evidence: 'metadata',
      },
    },
    {
      label: 'Hamburg, Germany · Inferred',
      location: {
        country: 'DE',
        evidence: 'inferred',
        place: 'hamburg',
      },
    },
    {
      label: 'Location unknown',
      location: {
        evidence: 'unknown',
      },
    },
  ])('reads a location as "$label"', ({ label, location }) => {
    assert.strictEqual(locationLabel(location), label);
  });
});
