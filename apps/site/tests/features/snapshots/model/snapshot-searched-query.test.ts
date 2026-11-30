import { assert, describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';

import { SnapshotPreferencesSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { searchedQuery } from '#src/features/snapshots/model/snapshot-searched-query.ts';
import { DEFAULT_SNAPSHOT_QUERY, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * The defaults a person saved: noncommercial licences and phone photographs.
 */
const SAVED = Schema.decodeSync(SnapshotPreferencesSchema)({
  camera: 'phone',
  licenceMode: 'noncommercial',
});

/**
 * An address that names a filter: a camera.
 */
const CAMERA_ADDRESS = Schema.decodeSync(SnapshotQuerySchema)({
  camera: 'camera',
});

describe('Searched query', () => {
  it('is the saved defaults when the address names no filter', () => {
    assert.deepStrictEqual(
      searchedQuery({
        address: DEFAULT_SNAPSHOT_QUERY,
        isTouched: false,
        preferences: Option.some(SAVED),
      }),
      Option.some(SAVED),
    );
  });

  it('is the address when it names a filter, whatever the saved defaults', () => {
    assert.deepStrictEqual(
      searchedQuery({
        address: CAMERA_ADDRESS,
        isTouched: false,
        preferences: Option.some(SAVED),
      }),
      Option.some(CAMERA_ADDRESS),
    );
  });

  it('is the address once the person changed a filter, though it names none again', () => {
    assert.deepStrictEqual(
      searchedQuery({
        address: DEFAULT_SNAPSHOT_QUERY,
        isTouched: true,
        preferences: Option.some(SAVED),
      }),
      Option.some(DEFAULT_SNAPSHOT_QUERY),
    );
  });

  it('waits while the saved defaults load for an address that names no filter', () => {
    assert.deepStrictEqual(
      searchedQuery({
        address: DEFAULT_SNAPSHOT_QUERY,
        isTouched: false,
        preferences: Option.none(),
      }),
      Option.none(),
    );
  });
});
