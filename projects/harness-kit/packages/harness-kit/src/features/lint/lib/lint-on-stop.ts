import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, Path } from 'effect';

import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { type LintPlace, lintWith, type PlannedLinter } from '#src/features/lint/lib/linter-run.ts';
import { lintObjection, loggedOutput } from '#src/features/lint/model/lint-objection.ts';
import type { LintOnStopOptions } from '#src/features/lint/model/lint-on-stop-options.ts';
import { namesFiles } from '#src/features/lint/model/linter.ts';
import { runsIn } from '#src/features/project-tool/lib/tool-command.ts';
import type { ProjectTool } from '#src/features/project-tool/model/project-tool.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { stopChanges, stopDiffBase } from '#src/features/scoped-check/lib/check-scope.ts';
import { keepOutput, outputLog } from '#src/features/scoped-check/lib/output-log.ts';
import type { StopInput } from '#src/features/session/lib/stop-check.ts';
import { regularFileWithin } from '#src/shared/api/folder-files.ts';

/**
 * The changed files that are still regular files inside the folder: a deleted one, a submodule and a link out of the
 * folder are not.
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
 * The linters that run at a stop, in the order written, each with the changed files its globs take: those that take at
 * least one and whose `whenFile` the folder holds. A linter whose command names files takes the ones that can be
 * linted; for one that lints the folder itself a deleted file is a change like any other, since it may break what is
 * left.
 */
const plannedLinters = Effect.fnUntraced(function* (linters: readonly ProjectTool[], root: string, changed: readonly string[]) {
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
      });
    }),
    {
      concurrency: 1,
    },
  );

  return Array.getSomes(planned);
});

/**
 * The `judge` of `lint-on-stop` with the given linters and options, for the Policy of the given id: in the folder the
 * Policy works in (`PolicyRoot`), it runs every linter that takes a file changed since the diff base, one after another
 * and all of them, and answers everything they object to as one objection. Their full output is kept in the session
 * state while one of them fails (`keepOutput`).
 */
export const judgeLintOnStop = (linters: readonly ProjectTool[], options: LintOnStopOptions, id: PolicyId) => {
  return Effect.fnUntraced(function* (_touches: readonly unknown[], input: StopInput) {
    const { root } = yield* PolicyRoot;
    const base = yield* stopDiffBase(root, options.diffBase, input);
    const { commit, files } = yield* stopChanges(root, base);
    const planned = yield* plannedLinters(linters, root, files);

    const place: LintPlace = {
      commit,
      limits: options.output,
      root,
    };

    const found = yield* Effect.forEach(planned, lintWith(place), {
      concurrency: 1,
    });

    const problems = Array.flatten(found);
    const log = yield* outputLog(id, input);
    yield* keepOutput(input, log, loggedOutput(problems));

    return Option.map(Option.liftPredicate(problems, Array.isArrayNonEmpty), (some) => {
      return lintObjection(root, some, log.log);
    });
  });
};
