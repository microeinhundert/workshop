import type { FileTree } from '@microeinhundert/test-kit';
import { Array, Effect, Random, String } from 'effect';

import type { InnerPath } from '#src/features/version-list/model/version.ts';

/**
 * How many random numbers a stand-in holds: they do not compress, so its archive arrives in several pieces.
 */
const FILLER_NUMBERS = 40_000;

/**
 * The files of a stand-in for a packaged app of macOS, by the
 * program inside its bundle: the program with its text, and filler.
 */
export const bundleFiles = Effect.fnUntraced(function* (program: InnerPath, text: string) {
  const bundle = Array.headNonEmpty(String.split(program, '/'));

  const filler = yield* Effect.replicateEffect(Random.nextInt, FILLER_NUMBERS, {
    concurrency: 1,
  });

  const lines = Array.map(filler, (number) => {
    return `${number}`;
  });

  const files: FileTree = {
    [`${bundle}/Contents/Resources/filler.txt`]: Array.join(lines, ' '),
    [program]: text,
  };

  return files;
});
