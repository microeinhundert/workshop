import { assert, describe, it } from '@effect/vitest';

import { systemFailure } from '#src/shared/lib/system-failure.ts';

/**
 * What a call of Node's own threw, as far as the failure reads it.
 */
interface SystemCause {
  readonly code?: number | string;
  readonly syscall?: string;
}

/**
 * The reason of the failure of a call that threw the given value.
 */
const reasonOf = (cause: Error | string | SystemCause | undefined) => {
  return systemFailure({
    cause,
    method: 'statfs',
    module: 'FileSystem',
    pathOrDescriptor: '/Volumes/Shelf',
  }).reason;
};

describe('systemFailure', () => {
  it.each([
    {
      code: 'EACCES',
      tag: 'PermissionDenied',
    },
    {
      code: 'EBUSY',
      tag: 'Busy',
    },
    {
      code: 'EEXIST',
      tag: 'AlreadyExists',
    },
    {
      code: 'EISDIR',
      tag: 'BadResource',
    },
    {
      code: 'ELOOP',
      tag: 'BadResource',
    },
    {
      code: 'ENOENT',
      tag: 'NotFound',
    },
    {
      code: 'ENOTDIR',
      tag: 'BadResource',
    },
    {
      code: 'ENOTEMPTY',
      tag: 'DirectoryNotEmpty',
    },
    {
      code: 'EPERM',
      tag: 'PermissionDenied',
    },
    {
      code: 'EIO',
      tag: 'Unknown',
    },
    {
      code: 'toString',
      tag: 'Unknown',
    },
    {
      code: 13,
      tag: 'Unknown',
    },
  ])('knows an error with the code $code by the tag $tag', ({ code, tag }) => {
    const reason = reasonOf({
      code,
    });

    assert.strictEqual(reason._tag, tag);
  });

  it('names the call of the system the error names, and keeps the error', () => {
    const cause = {
      code: 'EACCES',
      syscall: 'statfs',
    };

    const reason = reasonOf(cause);

    assert.propertyVal(reason, 'syscall', 'statfs');
    assert.propertyVal(reason, 'pathOrDescriptor', '/Volumes/Shelf');
    assert.strictEqual(reason.cause, cause);
  });

  it.each([
    {
      cause: new Error('the disk is gone'),
      title: 'an error without a code',
    },
    {
      cause: 'the disk is gone',
      title: 'a text',
    },
    {
      cause: undefined,
      title: 'nothing',
    },
  ])('takes $title for a failure of no known kind', ({ cause }) => {
    const reason = reasonOf(cause);

    assert.strictEqual(reason._tag, 'Unknown');
    assert.propertyVal(reason, 'syscall', undefined);
  });
});
