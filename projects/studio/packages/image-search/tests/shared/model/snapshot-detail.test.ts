import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Schema } from 'effect';

import { SnapshotDownloadSchema } from '#src/shared/model/snapshot-detail.ts';

/**
 * Reads a download as the detail decodes it, none when it does not decode.
 */
const decodeDownload = Schema.decodeUnknownOption(SnapshotDownloadSchema);

describe('The download of a snapshot detail', () => {
  it('takes a stated size of zero bytes or more and refuses a negative one, which no file has', () => {
    const url = 'https://upload.wikimedia.org/a.jpg';

    const decoded = [
      decodeDownload({
        bytes: 0,
        url,
      }),
      decodeDownload({
        bytes: 5_200_000,
        url,
      }),
      decodeDownload({
        bytes: -1,
        url,
      }),
    ];

    assert.deepStrictEqual(Array.map(decoded, Option.isSome), [true, true, false]);
  });
});
