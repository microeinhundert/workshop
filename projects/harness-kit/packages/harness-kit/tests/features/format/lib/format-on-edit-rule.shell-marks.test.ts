import { assert, layer } from '@effect/vitest';
import { Array, ByteSize, Duration, Effect, FileSystem, Number, Option, Path, pipe, PlatformError, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { MAX_ENTRY_SIZE } from '#src/features/session/api/session-state.ts';
import { capturedLogs } from '#tests/helpers/captured-logs.ts';
import type { FormatProject } from '#tests/helpers/format-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { ALLOWED, EXTENSION, markProject, marksAfter, markTextsAfter, writeNamed } from '#tests/helpers/shell-marks.ts';

/**
 * How many untracked files, with names this long, the working copy holds before the mark is taken: together their paths
 * make a mark far above the 64 KiB a state entry is read to.
 */
const UNTRACKED_FILES = 400;

/**
 * How many times `long-name-` a file name repeats.
 */
const LONG_NAME_REPEAT = 20;

/**
 * A process spawner on which `git` cannot be started, as on a machine without it.
 */
const UNSTARTABLE_GIT = ChildProcessSpawner.make(() => {
  return Effect.fail(
    PlatformError.systemError({
      _tag: 'NotFound',
      cause: new Error('spawn git ENOENT'),
      method: 'spawn',
      module: 'ChildProcess',
    }),
  );
});

/**
 * Writes the untracked files whose long names make the mark of the working copy above the size a state entry is read
 * to.
 */
const writeManyLongNames = Effect.fnUntraced(function* (project: FormatProject) {
  yield* Effect.forEach(
    Array.range(1, UNTRACKED_FILES),
    (index) => {
      return writeNamed(project, index, LONG_NAME_REPEAT * 'long-name-'.length);
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );
});

/**
 * The tool call id the mark of {@link markedAt} is taken for.
 */
const EDGE_TOOL_USE = 'toolu_edge';

/**
 * The length of the file names that fill a working copy up to a mark size ({@link markedAt}).
 */
const FILLER_NAME_LENGTH = 100;

/**
 * The shortest file name {@link writeNamed} writes: index, hyphen and extension.
 */
const SHORTEST_NAME_LENGTH = 6;

/**
 * The size in bytes of the mark of the working copy as it is now.
 */
const markSize = Effect.fnUntraced(function* (project: FormatProject) {
  const texts = yield* markTextsAfter(project, Option.some(EDGE_TOOL_USE), ALLOWED);

  return pipe(
    texts,
    Array.map((text) => {
      return new TextEncoder().encode(text).length;
    }),
    Number.sumAll,
  );
});

/**
 * Fills the working copy with untracked files so that the mark of the call {@link EDGE_TOOL_USE} is exactly the given
 * number of bytes: a mark's size is its size without files plus, for each file, its name's length and a constant (the
 * file's entry and the comma that separates it from the next, which the last has none of), so the constant is measured
 * from one file, and filler files of one name length and a last file of the length that remains make up the rest.
 */
const fillToMarkSize = Effect.fnUntraced(function* (project: FormatProject, size: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const withoutFiles = yield* markSize(project);

  yield* writeNamed(project, 0, SHORTEST_NAME_LENGTH);
  const withOneFile = yield* markSize(project);
  yield* fileSystem.remove(path.join(project.root, `0-${EXTENSION}`));

  const perFile = withOneFile - withoutFiles - SHORTEST_NAME_LENGTH + 1;
  const remaining = size - withoutFiles + 1;
  const fillerSize = FILLER_NAME_LENGTH + perFile;
  const fits = Math.floor(remaining / fillerSize);
  const lastLength = remaining - fits * fillerSize - perFile;
  const fillers = lastLength < SHORTEST_NAME_LENGTH ? fits - 1 : fits;
  const last = lastLength < SHORTEST_NAME_LENGTH ? lastLength + fillerSize : lastLength;

  yield* writeNamed(project, 0, last);

  yield* Effect.forEach(
    Array.range(1, fillers),
    (index) => {
      return writeNamed(project, index, FILLER_NAME_LENGTH);
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );
});

layer(SESSION_STATE_LAYER)('format-on-edit shellWrites marks', (it) => {
  it.effect('a Bash call the Verdict refuses leaves no mark', () => {
    return Effect.gen(function* () {
      const project = yield* markProject;

      const marks = yield* marksAfter(project, 'toolu_refused', {
        ...ALLOWED,
        denial: Option.some('Not this command.'),
      });

      assert.strictEqual(marks, 0);
    });
  });

  it.effect('a working copy with a few untracked files takes exactly one mark', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const project = yield* markProject;

      yield* fileSystem.writeFileString(path.join(project.root, 'one.txt'), 'x');
      yield* fileSystem.writeFileString(path.join(project.root, 'two.txt'), 'x');

      const marks = yield* marksAfter(project, 'toolu_small', ALLOWED);

      assert.strictEqual(marks, 1);
    });
  });

  it.effect('a mark whose call never ended is dropped by a Bash call over an hour later, and one of a call still running stays', () => {
    return Effect.gen(function* () {
      const project = yield* markProject;

      yield* marksAfter(project, 'toolu_declined', ALLOWED);
      yield* TestClock.adjust(Duration.minutes(50));
      const running = yield* marksAfter(project, 'toolu_running', ALLOWED);
      yield* TestClock.adjust(Duration.minutes(20));
      const later = yield* marksAfter(project, 'toolu_later', ALLOWED);

      assert.strictEqual(running, 2);
      assert.strictEqual(later, 2);
    });
  });

  it.effect('a working copy whose mark would be above the size a state entry is read to takes none and logs why', () => {
    return Effect.gen(function* () {
      const project = yield* markProject;

      yield* writeManyLongNames(project);

      const { lines, value: marks } = yield* capturedLogs(marksAfter(project, 'toolu_big', ALLOWED));

      assert.strictEqual(marks, 0);

      assert.isTrue(
        Array.some(lines, (line) => {
          return pipe(line, String.includes('shell_mark_too_large')) && pipe(line, String.includes('size='));
        }),
      );
    });
  });

  it.effect('a mark of exactly the size a state entry is read to is kept', () => {
    return Effect.gen(function* () {
      const project = yield* markProject;
      const limit = ByteSize.toNumberUnsafe(MAX_ENTRY_SIZE);

      yield* fillToMarkSize(project, limit);

      const { lines, value: texts } = yield* capturedLogs(markTextsAfter(project, Option.some(EDGE_TOOL_USE), ALLOWED));

      assert.deepStrictEqual(
        Array.map(texts, (text) => {
          return new TextEncoder().encode(text).length;
        }),
        [limit],
      );

      assert.isFalse(
        Array.some(lines, (line) => {
          return pipe(line, String.includes('shell_mark_too_large'));
        }),
      );
    });
  });

  it.effect('a mark one byte above the size a state entry is read to is dropped and logged', () => {
    return Effect.gen(function* () {
      const project = yield* markProject;

      yield* fillToMarkSize(project, ByteSize.toNumberUnsafe(MAX_ENTRY_SIZE) + 1);

      const { lines, value: texts } = yield* capturedLogs(markTextsAfter(project, Option.some(EDGE_TOOL_USE), ALLOWED));

      assert.deepStrictEqual(texts, []);

      assert.isTrue(
        Array.some(lines, (line) => {
          return pipe(line, String.includes('shell_mark_too_large'));
        }),
      );
    });
  });

  it.effect('a too large mark of a call with no id leaves no earlier mark of the Policy, which every such call shares', () => {
    return Effect.gen(function* () {
      const project = yield* markProject;

      const first = yield* markTextsAfter(project, Option.none(), ALLOWED);

      yield* writeManyLongNames(project);

      const second = yield* markTextsAfter(project, Option.none(), ALLOWED);

      assert.strictEqual(first.length, 1);
      assert.strictEqual(second.length, 0);
    });
  });

  it.effect('a working copy whose git status gives no answer takes a mark of no files and logs why', () => {
    return Effect.gen(function* () {
      const project = yield* markProject;

      const { lines, value: texts } = yield* capturedLogs(markTextsAfter(project, Option.some('toolu_silent'), ALLOWED).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, UNSTARTABLE_GIT)));

      assert.strictEqual(texts.length, 1);

      assert.isTrue(
        Array.some(lines, (line) => {
          return pipe(line, String.includes('shell_git_status_failed')) && pipe(line, String.includes('gave no answer'));
        }),
      );
    });
  });
});
