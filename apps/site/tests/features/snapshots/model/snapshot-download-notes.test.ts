import { assert, describe, it } from '@effect/vitest';
import { LicenceNotPermitted, LicenceUnknown, OriginalUnavailable, ProviderRestricted } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';

import { refusalNote } from '#src/features/snapshots/model/snapshot-download-notes.ts';

describe('Snapshot download notes', () => {
  it('says that unknown or conflicting rights offer no file and leave the source page', () => {
    assert.include(refusalNote(LicenceUnknown.make()), 'unknown or conflicting');
    assert.include(refusalNote(LicenceUnknown.make()), 'source page stays available');
  });

  it('says that a licence which does not permit the use offers no file', () => {
    assert.include(refusalNote(LicenceNotPermitted.make()), 'does not permit');
  });

  it('names the provider’s restrictions and says they are not worked around', () => {
    const note = refusalNote(
      ProviderRestricted.make({
        restrictions: ['personality', 'trademarked'],
      }),
    );

    assert.include(note, 'personality, trademarked');
    assert.include(note, 'does not work around');
  });

  it.each<{
    readonly expected: string;
    readonly why: OriginalUnavailable['why'];
  }>([
    {
      expected: 'names no original',
      why: 'not-offered',
    },
    {
      expected: 'host Studio does not download from',
      why: 'host-not-allowed',
    },
    {
      expected: 'only JPEG, PNG, TIFF and WebP',
      why: 'format-unsupported',
    },
    {
      expected: '32 MiB',
      why: 'too-large',
    },
  ])('explains an original that is unavailable because it is $why', ({ expected, why }) => {
    assert.include(
      refusalNote(
        OriginalUnavailable.make({
          why,
        }),
      ),
      expected,
    );
  });
});
