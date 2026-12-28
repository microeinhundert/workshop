import { assert, describe, it } from '@effect/vitest';
import { PlatformError } from 'effect';

import { failureReason } from '#src/features/install/model/failure-reason.ts';
import { ArchiveDamaged, DiskFull, LibraryUnusable, SourceUnknown, SourceUnreachable, VersionMissing } from '#src/features/install/model/install-failures.ts';
import { ListUnsigned, SourceFault, VersionListUntrusted } from '#src/features/version-list/model/source-failures.ts';
import { UnpackingRefused } from '#src/shared/model/unpacking-failures.ts';

describe('failureReason', () => {
  it.each([
    {
      failure: SourceUnknown.make({}),
    },
    {
      failure: VersionMissing.make({}),
    },
    {
      failure: DiskFull.make({
        missing: 1,
      }),
    },
  ])('is none where the failure says everything itself: $failure._tag', ({ failure }) => {
    assert.strictEqual(failureReason(failure), 'none');
  });

  it('is what was found wrong with the source, in words', () => {
    const failure = SourceUnreachable.make({
      cause: SourceFault.make({
        message: 'The source answered 404.',
      }),
    });

    assert.strictEqual(failureReason(failure), 'The source answered 404.');
  });

  it('says in words that no trusted key has signed the list', () => {
    const failure = VersionListUntrusted.make({
      cause: ListUnsigned.make({
        message: 'No trusted key has signed the list as it is.',
      }),
    });

    assert.strictEqual(failureReason(failure), 'No trusted key has signed the list as it is.');
  });

  it('is the kind alone of an error that keeps it in a reason', () => {
    const failure = LibraryUnusable.make({
      cause: PlatformError.systemError({
        _tag: 'PermissionDenied',
        method: 'open',
        module: 'FileSystem',
        pathOrDescriptor: '/a/secret/folder',
      }),
    });

    assert.strictEqual(failureReason(failure), 'PermissionDenied');
  });

  it('is the code of the system where the disk is full', () => {
    const failure = LibraryUnusable.make({
      cause: PlatformError.systemError({
        _tag: 'Unknown',
        cause: {
          code: 'ENOSPC',
        },
        method: 'open',
        module: 'FileSystem',
      }),
    });

    assert.strictEqual(failureReason(failure), 'ENOSPC');
  });

  it('is the kind alone of a tagged error', () => {
    const failure = ArchiveDamaged.make({
      cause: UnpackingRefused.make({
        message: 'a secret',
      }),
    });

    assert.strictEqual(failureReason(failure), 'UnpackingRefused');
  });

  it.each([
    {
      cause: new TypeError('a secret'),
      reason: 'TypeError',
    },
    {
      cause: 'a secret',
      reason: 'unknown',
    },
  ])('is the kind alone of a crash: $reason', ({ cause, reason }) => {
    const failure = LibraryUnusable.make({
      cause,
    });

    assert.strictEqual(failureReason(failure), reason);
  });
});
