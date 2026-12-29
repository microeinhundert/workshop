import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Effect, Struct } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { answerLintOnStop } from '#src/features/lint/lib/lint-on-stop.ts';
import { linterOf } from '#src/features/lint/model/configured-linter.ts';
import type { LintOnStopOptions } from '#src/features/lint/model/lint-on-stop-options.ts';
import type { Linter } from '#src/features/lint/model/linter.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { statusFiles } from '#src/features/scoped-check/api/change-scope.ts';
import { inStoppingCheckout } from '#src/features/scoped-check/lib/stopping-checkout.ts';
import { scopedStopAnswer } from '#src/features/session/lib/stop-check.ts';

/**
 * Whether `git status` shows a changed file that a linter takes in the folder the Policy works in.
 */
const takenStatus = Effect.fnUntraced(function* (linters: readonly Linter[]) {
  const { root } = yield* PolicyRoot;
  const files = yield* statusFiles(root);

  return Array.some(files, matchesAnyGlob(Array.flatMap(linters, Struct.get('globs'))));
});

/**
 * The rule of `lint-on-stop` (`lint-on-stop-constructor.ts`): a stop check, keyed
 * by the entry's id, that remembers each linter apart and judges a subagent in the
 * working copy it ends in. Its `when` option runs it in a session with no Touch.
 */
export const lintOnStopRule = (options: LintOnStopOptions, entry: ConstructedEntry): RuleRun => {
  const linters = Array.map(options.linters, linterOf);

  return inStoppingCheckout(
    scopedStopAnswer({
      answer: answerLintOnStop(linters, options, entry),
      changed: () => {
        return takenStatus(linters);
      },
      when: options.when,
    }),
  );
};
