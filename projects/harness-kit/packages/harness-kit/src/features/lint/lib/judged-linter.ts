import { absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { readLinterRecord, writeLinterRecord } from '#src/features/lint/lib/linter-records.ts';
import { type LintStop, lintWith, type PlannedLinter } from '#src/features/lint/lib/linter-run.ts';
import type { ObjectingLinter } from '#src/features/lint/model/lint-answer.ts';
import { hasTimedOut, holdsOnlyUnfinished } from '#src/features/lint/model/lint-problem.ts';
import { lintedSubject, linterState, type LintSubject } from '#src/features/lint/model/lint-subject.ts';
import { countLinter, hasPassed, passedOn } from '#src/features/lint/model/linter-record.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * How many of a linter's files are read at once to tell their state.
 */
const FILE_READS_CONCURRENCY = 8;

/**
 * What tells a file from every other state of it: its name and the fingerprint of
 * what it holds, or its name alone for one that is not there or cannot be read.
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
 * What a linter runs on, its files as they are now.
 */
const currentSubject = Effect.fnUntraced(function* ({ commit, root }: LintStop, { linter, watched }: PlannedLinter) {
  const files = yield* Effect.forEach(watched, fileState(root), {
    concurrency: FILE_READS_CONCURRENCY,
  });

  const subject: LintSubject = {
    commit,
    files,
    linter,
    root,
  };

  return subject;
});

/**
 * The fingerprint of a text, which stands for it in what the session remembers.
 */
const fingerprintOf = (text: string) => {
  return SessionState.use((sessionState) => {
    return sessionState.fingerprint(text);
  });
};

/**
 * A linter that ran at a stop: what it ran on, and what its files are after its run.
 */
interface RanLinter {
  readonly after: LintSubject;
  readonly stop: LintStop;
  /**
   * The fingerprint of what it ran on.
   */
  readonly subject: string;
}

/**
 * Remembers what a linter passed on, unless one of its files changed while it ran, as
 * those of a linter that corrects what it can do: it then runs once more, on what it left.
 */
const rememberPass = Effect.fnUntraced(function* ({ after, stop, subject }: RanLinter) {
  const left = yield* fingerprintOf(lintedSubject(after));

  const record = Option.liftPredicate(passedOn(subject), () => {
    return left === subject;
  });

  yield* writeLinterRecord(stop, after.linter, record);
});

/**
 * What a linter's problems do to the stop by what the session remembers of it (`countLinter`), which is then
 * remembered. The state it objects to holds its files as they are after its run: a linter that also corrects what it
 * can leaves them as it wants them, which is the state the next stop finds unless the agent changes them.
 */
const countProblems = Effect.fnUntraced(function* ({ after, stop }: RanLinter, problems: ObjectingLinter['problems']) {
  const { linter } = after;
  const state = yield* fingerprintOf(linterState(after, problems));
  const before = yield* readLinterRecord(stop, linter);

  const { answer, record } = countLinter(before, {
    holds: stop.failMode === 'closed' || !holdsOnlyUnfinished(problems),
    isUnfinished: hasTimedOut(problems),
    state,
  });

  yield* writeLinterRecord(stop, linter, Option.some(record));

  const objecting: ObjectingLinter = {
    answer,
    linter,
    problems,
  };

  return objecting;
});

/**
 * Runs a linter on what the given fingerprint stands for and answers what it
 * objects to with what that does to the stop. The session remembers how it ended.
 */
const runOn = Effect.fnUntraced(function* (subject: string, stop: LintStop, planned: PlannedLinter) {
  const problems = yield* lintWith(stop, planned);

  const ran: RanLinter = {
    after: yield* currentSubject(stop, planned),
    stop,
    subject,
  };

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return yield* Effect.asSome(countProblems(ran, problems));
  }

  yield* rememberPass(ran);

  return Option.none<ObjectingLinter>();
});

/**
 * Judges a linter by a run on the changed files it takes, unless it
 * passed on just these when it last ran, and answers what it objects to.
 */
export const judgeLinter = (stop: LintStop) => {
  return Effect.fnUntraced(function* (planned: PlannedLinter) {
    const before = yield* currentSubject(stop, planned);
    const subject = yield* fingerprintOf(lintedSubject(before));
    const record = yield* readLinterRecord(stop, planned.linter);

    if (hasPassed(record, subject)) {
      return Option.none<ObjectingLinter>();
    }

    return yield* runOn(subject, stop, planned);
  });
};
