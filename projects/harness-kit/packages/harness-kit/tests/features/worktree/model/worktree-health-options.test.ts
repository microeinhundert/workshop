import { assert, describe, it } from '@effect/vitest';
import { ByteSize } from 'effect';

import { worktreeHealthSettings } from '#src/features/worktree/model/worktree-health-options.ts';

describe('worktreeHealthSettings', () => {
  it('counts a disk with less than 10 GiB free as low when the options name no limit', () => {
    assert.deepStrictEqual(worktreeHealthSettings({}).lowDisk, ByteSize.gibibytes(10));
  });

  it('keeps the low-disk limit the options name', () => {
    assert.deepStrictEqual(
      worktreeHealthSettings({
        lowDisk: ByteSize.megabytes(1500),
      }).lowDisk,
      ByteSize.megabytes(1500),
    );
  });
});
