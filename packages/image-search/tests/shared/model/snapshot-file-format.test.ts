import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';

import { fileExtensionOf, fileMediaTypeOf, type SnapshotFileMediaType } from '#src/shared/model/snapshot-file-format.ts';

describe('Snapshot file format', () => {
  it.each<{
    readonly contentType: string;
    readonly mediaType: SnapshotFileMediaType;
  }>([
    {
      contentType: 'image/jpeg',
      mediaType: 'image/jpeg',
    },
    {
      contentType: 'IMAGE/PNG',
      mediaType: 'image/png',
    },
    {
      contentType: 'image/webp; charset=binary',
      mediaType: 'image/webp',
    },
    {
      contentType: ' image/tiff ',
      mediaType: 'image/tiff',
    },
  ])('reads $contentType as the allowed media type $mediaType', ({ contentType, mediaType }) => {
    assertSome(fileMediaTypeOf(contentType), mediaType);
  });

  it.each<{
    readonly contentType: string;
  }>([
    {
      contentType: 'text/html',
    },
    {
      contentType: 'image/svg+xml',
    },
    {
      contentType: 'image/gif',
    },
    {
      contentType: 'application/octet-stream',
    },
    {
      contentType: '',
    },
  ])('refuses $contentType, which is outside the allowlist', ({ contentType }) => {
    assertNone(fileMediaTypeOf(contentType));
  });

  it.each<{
    readonly extension: string;
    readonly mediaType: SnapshotFileMediaType;
  }>([
    {
      extension: 'jpg',
      mediaType: 'image/jpeg',
    },
    {
      extension: 'png',
      mediaType: 'image/png',
    },
    {
      extension: 'tiff',
      mediaType: 'image/tiff',
    },
    {
      extension: 'webp',
      mediaType: 'image/webp',
    },
  ])('saves $mediaType under the extension $extension', ({ extension, mediaType }) => {
    assert.strictEqual(fileExtensionOf(mediaType), extension);
  });
});
