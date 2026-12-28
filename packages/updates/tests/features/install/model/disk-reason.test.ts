import { assert, describe, it } from '@effect/vitest';
import { Effect, PlatformError, Schema } from 'effect';

import { diskReason } from '#src/features/install/model/disk-reason.ts';

/**
 * A failure of the disk as Effect's file system gives it: its tag, and what Node threw.
 */
const failureOf = (_tag: PlatformError.SystemErrorTag, cause?: unknown) => {
  return PlatformError.systemError({
    _tag,
    cause,
    method: 'writeFile',
    module: 'FileSystem',
    pathOrDescriptor: '/a/secret/folder',
  });
};

describe('diskReason', () => {
  it.each([
    {
      expected: 'PermissionDenied',
      failure: failureOf('PermissionDenied', {
        code: 'EACCES',
      }),
      what: 'the kind of a failure that has one',
    },
    {
      expected: 'ENOSPC',
      failure: failureOf('Unknown', {
        code: 'ENOSPC',
      }),
      what: 'the code of the system, such as that of a full disk, for one that has no kind',
    },
    {
      expected: 'Unknown',
      failure: failureOf('Unknown', 'a secret'),
      what: 'nothing more than that where the system gave no code',
    },
    {
      expected: 'BadArgument',
      failure: PlatformError.badArgument({
        method: 'writeFile',
        module: 'FileSystem',
      }),
      what: 'the kind of a call that was wrong',
    },
  ])('is $what', ({ expected, failure }) => {
    assert.strictEqual(diskReason(failure), expected);
  });

  it.effect('is the kind of the error for a text of another shape', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Schema.decodeUnknownEffect(Schema.Finite)('a secret'));

      assert.strictEqual(diskReason(failure), 'SchemaError');
    });
  });
});
