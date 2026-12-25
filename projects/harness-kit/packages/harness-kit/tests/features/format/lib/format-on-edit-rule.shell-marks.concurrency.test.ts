import { assert, layer } from '@effect/vitest';
import { overridingFileSystem } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Number, Ref } from 'effect';

import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { ALLOWED, markProject, marksAfter, writeNamed } from '#tests/helpers/shell-marks.ts';

/**
 * How many untracked files the working copy holds when its modification times are read: more than the most that may be
 * looked at at once.
 */
const CHANGED_FILES = 60;

/**
 * The length of the names of those files: room for the index, the hyphen and the extension.
 */
const NAME_LENGTH = 12;

/**
 * The most modification times of changed files that may be read at once, as the shell writes' survey bounds them.
 */
const MOST_AT_ONCE = 16;

/**
 * How many `stat` calls run at this moment and the most that ran at once, as {@link countingStats} counts them.
 */
interface StatCount {
  readonly peak: Ref.Ref<number>;
  readonly running: Ref.Ref<number>;
}

/**
 * A file system whose every `stat` counts the calls that run at once in the given counts, and lets the other fibers
 * run before it reads, as a slow disk does.
 */
const countingStats = (fileSystem: FileSystem.FileSystem, count: StatCount): FileSystem.FileSystem => {
  return overridingFileSystem(fileSystem, {
    stat: Effect.fnUntraced(
      function* (file: string) {
        const running = yield* Ref.updateAndGet(count.running, Number.increment);

        yield* Ref.update(count.peak, Number.max(running));
        yield* Effect.yieldNow;

        return yield* fileSystem.stat(file);
      },
      Effect.ensuring(Ref.update(count.running, Number.decrement)),
    ),
  });
};

layer(SESSION_STATE_LAYER)('format-on-edit shellWrites survey', (it) => {
  it.effect('reads the modification times of many changed files a few at a time', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const project = yield* markProject;

      const count: StatCount = {
        peak: yield* Ref.make(0),
        running: yield* Ref.make(0),
      };

      yield* Effect.forEach(
        Array.range(1, CHANGED_FILES),
        (index) => {
          return writeNamed(project, index, NAME_LENGTH);
        },
        {
          concurrency: 'unbounded',
          discard: true,
        },
      );

      const marks = yield* marksAfter(project, 'toolu_many', ALLOWED).pipe(Effect.provideService(FileSystem.FileSystem, countingStats(fileSystem, count)));
      const peak = yield* Ref.get(count.peak);

      assert.strictEqual(marks, 1);
      assert.isAbove(peak, 1);
      assert.isAtMost(peak, MOST_AT_ONCE);
    });
  });
});
