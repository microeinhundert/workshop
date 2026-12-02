import { assert, describe, it } from '@effect/vitest';
import { Struct } from 'effect';

import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { snapshotManifest } from '#src/shared/model/snapshot-manifest.ts';
import { RELEASES_NOTICE } from '#src/shared/model/snapshot-releases-notice.ts';
import { detailWith } from '#tests/helpers/snapshot-details.ts';

describe('Snapshot manifest', () => {
  it('states the title, creator, source, licence and its terms, the attribution, the modification and the date checked', () => {
    const detail = detailWith({
      title: 'Harbour',
    });

    assert.deepStrictEqual(snapshotManifest(detail, 'original', '2026-11-30'), {
      attribution: 'Photo 1 by Ada Example, CC BY-SA 4.0',
      checkedOn: '2026-11-30',
      creator: 'Ada Example',
      id: SnapshotIdSchema.make('commons:1'),
      licence: {
        kind: 'cc-by-sa',
        name: 'CC BY-SA 4.0',
        url: 'https://creativecommons.org/licenses/by-sa/4.0/',
      },
      modification: 'Not modified: the original file as the provider holds it, byte for byte.',
      modified: false,
      notice: RELEASES_NOTICE,
      provider: 'commons',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:1.jpg',
      title: 'Harbour',
      variant: 'original',
    });
  });

  it('says that the preview is a modified, smaller rendering', () => {
    const manifest = snapshotManifest(detailWith(), 'preview', '2026-11-30');

    assert.deepStrictEqual([manifest.variant, manifest.modified], ['preview', true]);
  });

  it('writes the credit line from the photograph’s facts when the provider gives no attribution', () => {
    assert.strictEqual(snapshotManifest(Struct.omit(detailWith(), ['attribution']), 'original', '2026-11-30').attribution, '“Photo 1” by Ada Example is licensed under CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/');
  });

  it('carries only the listed fields, so no EXIF serial number, credential or provider file address', () => {
    const detail = detailWith({
      exif: {
        iso: 100,
        lens: 'RF 50mm',
      },
    });

    assert.deepStrictEqual(Struct.keys(snapshotManifest(detail, 'original', '2026-11-30')), ['attribution', 'checkedOn', 'creator', 'id', 'licence', 'modification', 'modified', 'notice', 'provider', 'sourceUrl', 'title', 'variant']);
  });
});
