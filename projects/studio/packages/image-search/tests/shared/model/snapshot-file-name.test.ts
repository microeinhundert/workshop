import { assert, describe, it } from '@effect/vitest';
import { pipe, String } from 'effect';

import { manifestFileName, snapshotFileName } from '#src/shared/model/snapshot-file-name.ts';
import { detailWith } from '#tests/helpers/snapshot-details.ts';

/**
 * A name stem of 59 letters, one short of the longest a file name keeps.
 */
const LONG_STEM = pipe('a', String.repeat(59));

/**
 * The photograph titled Harbour.
 */
const HARBOUR = detailWith({
  title: 'Harbour',
});

describe('Snapshot file name', () => {
  it('saves the original under its title as plain ASCII and the extension of its media type', () => {
    const detail = detailWith({
      title: 'Biergarten am Isar, München (2024)',
    });

    assert.strictEqual(snapshotFileName(detail, 'original', 'image/jpeg'), 'biergarten-am-isar-m-nchen-2024.jpg');
  });

  it('says in the name that the smaller variant is the preview', () => {
    assert.strictEqual(snapshotFileName(HARBOUR, 'preview', 'image/png'), 'harbour-preview.png');
  });

  it('keeps at most 60 characters of a long title, without a hyphen at its end', () => {
    const detail = detailWith({
      title: `${LONG_STEM} tail`,
    });

    assert.strictEqual(snapshotFileName(detail, 'original', 'image/webp'), `${LONG_STEM}.webp`);
  });

  it('falls back to the snapshot id for a title with no letter or digit', () => {
    const detail = detailWith({
      title: '…',
    });

    assert.strictEqual(snapshotFileName(detail, 'original', 'image/tiff'), 'commons-1.tiff');
  });

  it('names the attribution manifest beside the file it describes', () => {
    const detail = detailWith({
      title: 'Harbour',
    });

    assert.strictEqual(manifestFileName(detail, 'original'), 'harbour-attribution.json');
    assert.strictEqual(manifestFileName(detail, 'preview'), 'harbour-preview-attribution.json');
  });
});
