import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Option, Schema, Struct } from 'effect';

import { WorktreeHealthOptionsSchema, worktreeHealthSettings, type WrittenWorktreeHealthOptions } from '#src/features/worktree/model/worktree-health-options.ts';

/**
 * The low-disk limit the Policy works with for the options an entry writes; none when they are refused.
 */
const lowDiskOf = (written: WrittenWorktreeHealthOptions) => {
  return Option.map(Schema.decodeOption(WorktreeHealthOptionsSchema)(written), (options) => {
    return worktreeHealthSettings(options).lowDisk;
  });
};

describe('worktreeHealthSettings', () => {
  it('counts a disk with less than 10 GiB free as low when the options name no limit', () => {
    assert.deepStrictEqual(lowDiskOf({}), Option.some(ByteSize.gibibytes(10)));
  });

  it('keeps the low-disk limit the options name', () => {
    const limit = lowDiskOf({
      lowDisk: '1.5 GB',
    });

    assert.deepStrictEqual(limit, Option.some(ByteSize.megabytes(1500)));
  });

  it('writes a limit back in the largest unit that says it exactly, else in bytes', () => {
    const encode = Schema.encodeOption(WorktreeHealthOptionsSchema);

    const written = Array.map([ByteSize.gibibytes(10), ByteSize.bytes(1_500_000_001)], (lowDisk) => {
      const encoded = encode({
        deadlineMillis: 6000,
        lowDisk,
        measureMillis: 4000,
        worktreesFolder: '.claude/worktrees',
      });

      return Option.map(encoded, Struct.get('lowDisk'));
    });

    assert.deepStrictEqual(written, [Option.some('10 GiB'), Option.some('1500000001 B')]);
  });
});
