import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { ByteSize } from 'effect';

import { MAX_ORIGINAL_BYTES, requireDownloadTarget, SnapshotDownloadOffer, snapshotDownloadOffer } from '#src/shared/model/snapshot-download-target.ts';
import { LicenceNotPermitted, LicenceUnknown, OriginalUnavailable } from '#src/shared/model/snapshot-failures.ts';
import { detailWith, detailWithoutOriginal, ORIGINAL_URL, PREVIEW_URL } from '#tests/helpers/snapshot-details.ts';

describe('Snapshot download target', () => {
  it('caps a downloaded file at 32 MiB', () => {
    assert.strictEqual(MAX_ORIGINAL_BYTES, ByteSize.toNumberUnsafe(ByteSize.mebibytes(32)));
  });

  it('names the provider original when its rights, host, format and size allow it', () => {
    assertSuccess(requireDownloadTarget(detailWith(), 'commercial', 'original'), {
      url: ORIGINAL_URL,
      variant: 'original',
    });
  });

  it('names the preview as the smaller variant only when it is asked for', () => {
    assertSuccess(requireDownloadTarget(detailWith(), 'commercial', 'preview'), {
      url: PREVIEW_URL,
      variant: 'preview',
    });
  });

  it('refuses both variants of a photograph whose rights are unknown', () => {
    const detail = detailWith({
      licence: {
        kind: 'unknown',
      },
    });

    assertFailure(requireDownloadTarget(detail, 'noncommercial', 'original'), LicenceUnknown.make());
    assertFailure(requireDownloadTarget(detail, 'noncommercial', 'preview'), LicenceUnknown.make());
  });

  it('reports a provider that names no original instead of falling back to a smaller file', () => {
    assertFailure(
      requireDownloadTarget(detailWithoutOriginal(), 'commercial', 'original'),
      OriginalUnavailable.make({
        why: 'not-offered',
      }),
    );
  });

  it('refuses an original on a host outside the allowlist', () => {
    const detail = detailWith({
      download: {
        url: 'https://images.example.com/8077601066_7a1057a810_b.jpg',
      },
    });

    assertFailure(
      requireDownloadTarget(detail, 'commercial', 'original'),
      OriginalUnavailable.make({
        why: 'host-not-allowed',
      }),
    );
  });

  it('accepts the original of a Flickr photograph its owner allows to be downloaded, on Flickr’s photo host', () => {
    const detail = detailWith({
      download: {
        url: 'https://live.staticflickr.com/65535/8077601066_0123456789_o.jpg',
      },
    });

    assertSuccess(requireDownloadTarget(detail, 'commercial', 'original'), {
      url: 'https://live.staticflickr.com/65535/8077601066_0123456789_o.jpg',
      variant: 'original',
    });
  });

  it('refuses an original that is not served over HTTPS', () => {
    const detail = detailWith({
      download: {
        url: 'http://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_1.jpg',
      },
    });

    assertFailure(
      requireDownloadTarget(detail, 'commercial', 'original'),
      OriginalUnavailable.make({
        why: 'host-not-allowed',
      }),
    );
  });

  it('refuses an original in a format outside the allowlist', () => {
    const detail = detailWith({
      original: {
        height: 3000,
        mediaType: 'image/svg+xml',
        width: 4000,
      },
    });

    assertFailure(
      requireDownloadTarget(detail, 'commercial', 'original'),
      OriginalUnavailable.make({
        why: 'format-unsupported',
      }),
    );
  });

  it('refuses an original whose stated size is over the cap and accepts one exactly at it', () => {
    const over = detailWith({
      download: {
        bytes: MAX_ORIGINAL_BYTES + 1,
        url: ORIGINAL_URL,
      },
    });

    const at = detailWith({
      download: {
        bytes: MAX_ORIGINAL_BYTES,
        url: ORIGINAL_URL,
      },
    });

    assertFailure(
      requireDownloadTarget(over, 'commercial', 'original'),
      OriginalUnavailable.make({
        why: 'too-large',
      }),
    );
    assertSuccess(requireDownloadTarget(at, 'commercial', 'original'), {
      url: ORIGINAL_URL,
      variant: 'original',
    });
  });

  describe('offer', () => {
    it('offers the original when it may be downloaded', () => {
      assert.deepStrictEqual(snapshotDownloadOffer(detailWith(), 'commercial'), SnapshotDownloadOffer.cases.Original.make({}));
    });

    it('offers a smaller variant, with the reason, when the original is unavailable but the rights allow the photograph', () => {
      assert.deepStrictEqual(
        snapshotDownloadOffer(detailWithoutOriginal(), 'commercial'),
        SnapshotDownloadOffer.cases.VariantOnly.make({
          reason: OriginalUnavailable.make({
            why: 'not-offered',
          }),
        }),
      );
    });

    it('offers nothing when the rights refuse the photograph', () => {
      const detail = detailWith({
        licence: {
          kind: 'cc-by-nc',
        },
      });

      assert.deepStrictEqual(
        snapshotDownloadOffer(detail, 'commercial'),
        SnapshotDownloadOffer.cases.Refused.make({
          reason: LicenceNotPermitted.make(),
        }),
      );
    });
  });
});
