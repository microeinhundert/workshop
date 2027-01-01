import { deadlineAfter, matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Effect, Equivalence, Option, Order, Path, pipe, Struct } from 'effect';

import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { judgeLinter } from '#src/features/lint/lib/judged-linter.ts';
import { type LinterOwner, readLinterRecord, writeLinterRecord } from '#src/features/lint/lib/linter-records.ts';
import type { LintStop, PlannedLinter } from '#src/features/lint/lib/linter-run.ts';
import { lintAnswer, loggedOutput } from '#src/features/lint/model/lint-answer.ts';
import type { LintOnStopOptions } from '#src/features/lint/model/lint-on-stop-options.ts';
import { hasRunOutOfTime } from '#src/features/lint/model/linter-record.ts';
import { type Linter, namesFiles } from '#src/features/lint/model/linter.ts';
import { namedFiles } from '#src/features/lint/model/named-files.ts';
import { runsIn } from '#src/features/project-tool/lib/tool-command.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { stopBaseCommits, stopChanges } from '#src/features/scoped-check/lib/check-scope.ts';
import { keepOutput, outputLog } from '#src/features/scoped-check/lib/output-log.ts';
import { commandsTime } from '#src/features/scoped-check/model/check-timeout.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import { regularFileWithin } from '#src/shared/api/folder-files.ts';

/**
 * The changed files that are still regular files inside the folder:
 * a deleted one, a submodule and a link out of the folder are not.
 */
const lintableFiles = Effect.fnUntraced(function* (root: string, changed: readonly string[]) {
  const path = yield* Path.Path;

  return yield* Effect.filter(
    changed,
    (file) => {
      return Effect.map(regularFileWithin(root, path.join(root, file)), Option.isSome);
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * The files the result of a linter hangs on, in one order: the changed ones its globs and its `rerunOn` take, and those
 * its `rerunOn` names outright, changed or not, since git shows no change of a file it ignores.
 */
const watchedFiles = (linter: Linter, changed: readonly string[], linted: readonly string[]) => {
  const taken = Array.filter(changed, matchesAnyGlob([...linter.globs, ...linter.rerunOn]));

  return pipe(taken, Array.appendAll(namedFiles(linter.rerunOn, linted)), Array.dedupe, Array.sort(Order.String));
};

/**
 * The linters that run at a stop, in the order written, each with the changed files its
 * globs take: those that take at least one and whose `whenFile` the folder holds. A linter
 * whose command names files takes the ones that can be linted; for one that lints the
 * folder itself a deleted file is a change like any other, since it may break what is left.
 */
const plannedLinters = Effect.fnUntraced(function* (linters: readonly Linter[], root: string, changed: readonly string[]) {
  const lintable = yield* lintableFiles(root, changed);

  const planned = yield* Effect.forEach(
    linters,
    Effect.fnUntraced(function* (linter) {
      const files = Array.filter(namesFiles(linter) ? lintable : changed, matchesAnyGlob(linter.globs));

      if (!Array.isReadonlyArrayNonEmpty(files) || !(yield* runsIn(root, linter))) {
        return Option.none<PlannedLinter>();
      }

      return Option.some({
        files,
        linter,
        watched: watchedFiles(linter, changed, files),
      });
    }),
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(planned);
});

/**
 * Forgets what is remembered of each linter that takes no changed file any more, so that it starts anew.
 */
const forgetOthers = (owner: LinterOwner, linters: readonly Linter[], planned: readonly PlannedLinter[]) => {
  const others = Array.differenceWith(Equivalence.strictEqual<Linter>())(linters, Array.map(planned, Struct.get('linter')));

  return Effect.forEach(
    others,
    (linter) => {
      return writeLinterRecord(owner, linter, Option.none());
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * The planned linters in the order they run: one that ran out of time at its last
 * stop after the others, so that it takes no time of a linter that would end.
 */
const slowestLast = Effect.fnUntraced(function* (owner: LinterOwner, planned: readonly PlannedLinter[]) {
  const slow = yield* Effect.filter(
    planned,
    ({ linter }) => {
      return Effect.map(readLinterRecord(owner, linter), hasRunOutOfTime);
    },
    {
      concurrency: 1,
    },
  );

  return [...Array.differenceWith(Equivalence.strictEqual<PlannedLinter>())(planned, slow), ...slow];
});

/**
 * A stop to lint, before its changes are known: whose linters, when their
 * time is up, and what one that has not ended then does to the turn.
 */
type TimedStop = Omit<LintStop, 'commit' | 'limits'>;

/**
 * Judges every linter that takes a file changed since the diff base, one
 * after another and all of them, and answers those that object to something.
 */
const objectingLinters = Effect.fnUntraced(function* (stop: TimedStop, linters: readonly Linter[], options: LintOnStopOptions) {
  const { input, root } = stop;
  const found = yield* stopBaseCommits(root, options.diffBase, input);
  const { commit, files } = yield* stopChanges(root, found);
  const planned = yield* plannedLinters(linters, root, files);

  yield* forgetOthers(stop, linters, planned);

  const ordered = yield* slowestLast(stop, planned);

  const judged = yield* Effect.forEach(
    ordered,
    judgeLinter({
      ...stop,
      commit,
      limits: options.output,
    }),
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(judged);
});

/**
 * The `answer` of `lint-on-stop` with the given linters and options, for the Policy of the
 * given entry: in the folder the Policy works in (`PolicyRoot`), it runs the linters within the
 * entry's time (`commandsTime`) and answers everything they object to at once (`lintAnswer`).
 * Their full output is kept in the session state while one of them fails (`keepOutput`).
 */
export const answerLintOnStop = (linters: readonly Linter[], options: LintOnStopOptions, { failMode, id, timeout }: ConstructedEntry) => {
  return Effect.fnUntraced(function* (_touches: readonly unknown[], input: StopInput) {
    const deadline = yield* deadlineAfter(commandsTime(timeout));
    const { root } = yield* PolicyRoot;

    const objecting = yield* objectingLinters(
      {
        deadline,
        failMode,
        id,
        input,
        root,
      },
      linters,
      options,
    );

    const log = yield* outputLog(id, input);
    yield* keepOutput(input, log, loggedOutput(objecting));

    return lintAnswer(
      {
        id,
        log: log.log,
        root,
      },
      objecting,
    );
  });
};
