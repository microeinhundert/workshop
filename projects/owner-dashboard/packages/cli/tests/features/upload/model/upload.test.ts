import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Option } from 'effect';

import { uploadProblem } from '#src/features/upload/model/upload.ts';

/**
 * The files of a build.
 */
type BuiltFiles = Parameters<typeof uploadProblem>[0];

/**
 * The file every upload starts with.
 */
const START: BuiltFiles[number] = {
  as: 'index.html',
  size: ByteSize.bytes(1),
};

/**
 * This many more files of a size.
 */
const others = (count: number, size: ByteSize.ByteSize): BuiltFiles => {
  return Array.makeBy(count, (index) => {
    return {
      as: `${index}.js`,
      size,
    };
  });
};

describe('The limits of an upload', () => {
  it.each([
    {
      files: [START, ...others(255, ByteSize.bytes(1))],
      name: 'takes 256 files',
      problem: Option.none(),
    },
    {
      files: [START, ...others(256, ByteSize.bytes(1))],
      name: 'refuses one more',
      problem: Option.some('The build has 257 files, and an upload takes 256.'),
    },
    {
      files: [START, ...others(1, ByteSize.mebibytes(32))],
      name: 'takes a file of 32 MiB',
      problem: Option.none(),
    },
    {
      files: [START, ...others(1, ByteSize.mebibytes(33))],
      name: 'refuses a larger file',
      problem: Option.some('0.js holds 33 MiB, and a file may hold 32 MiB.'),
    },
    {
      files: [START, ...others(3, ByteSize.mebibytes(30))],
      name: 'refuses files that are too much together',
      problem: Option.some('The build holds 90 MiB, and an upload takes 64 MiB.'),
    },
  ])('$name', ({ files, problem }) => {
    assert.deepStrictEqual(uploadProblem(files), problem);
  });
});
