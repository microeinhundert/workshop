import { absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { type LinterOwner, readLinterRecord, writeLinterRecord } from '#src/features/lint/lib/linter-records.ts';
import { type LintPlace, lintWith, type PlannedLinter } from '#src/features/lint/lib/linter-run.ts';
import type { ObjectingLinter } from '#src/features/lint/model/lint-answer.ts';
import { linterState } from '#src/features/lint/model/lint-problem.ts';
import { countLinter } from '#src/features/lint/model/linter-record.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * How many of a linter's files are read at once to tell their state.
 */
const FILE_READS_CONCURRENCY = 8;

/**
 * What tells a changed file from every other state of it: its name and the fingerprint of what it holds, or its name
 * alone for one that is gone or cannot be read.
 */
const fileState = (root: string) => {
  return Effect.fnUntraced(function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const sessionState = yield* SessionState;
    const bytes = yield* absentWhenUnreadable(fileSystem.readFile(path.join(root, file)));

    if (Option.isNone(bytes)) {
      return file;
    }

    const fingerprint = yield* sessionState.fingerprint(bytes.value);

    return `${file} ${fingerprint}`;
  });
};

/**
 * The fingerprint of the state a linter objects to. The state of its files is read after its run: a linter that also
 * corrects what it can leaves its files as it wants them, which is the state the next stop finds unless the agent
 * changes them.
 */
const objectedState = Effect.fnUntraced(function* (root: string, { files, linter }: PlannedLinter, problems: ObjectingLinter['problems']) {
  const sessionState = yield* SessionState;

  const states = yield* Effect.forEach(files, fileState(root), {
    concurrency: FILE_READS_CONCURRENCY,
  });

  return yield* sessionState.fingerprint(
    linterState(
      {
        files: states,
        linter,
        root,
      },
      problems,
    ),
  );
});

/**
 * Runs a linter on the changed files it takes and answers what it objects to, with what that does to the stop by what
 * the session remembers of it (`countLinter`), and remembers how it ended. None for a linter that passes, of which
 * nothing is remembered.
 */
export const judgeLinter = (owner: LinterOwner, place: LintPlace) => {
  return Effect.fnUntraced(function* (planned: PlannedLinter) {
    const { linter } = planned;
    const problems = yield* lintWith(place, planned);

    if (!Array.isReadonlyArrayNonEmpty(problems)) {
      yield* writeLinterRecord(owner, linter, Option.none());

      return Option.none<ObjectingLinter>();
    }

    const state = yield* objectedState(place.root, planned, problems);
    const before = yield* readLinterRecord(owner, linter);
    const { answer, record } = countLinter(before, state);
    yield* writeLinterRecord(owner, linter, Option.some(record));

    return Option.some<ObjectingLinter>({
      answer,
      linter,
      problems,
    });
  });
};
