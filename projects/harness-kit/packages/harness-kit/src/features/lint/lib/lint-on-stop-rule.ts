import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, Effect, Struct } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { judgeLintOnStop } from '#src/features/lint/lib/lint-on-stop.ts';
import type { LintOnStopOptions } from '#src/features/lint/model/lint-on-stop-options.ts';
import { writtenTool } from '#src/features/project-tool/model/configured-tool.ts';
import type { ProjectTool } from '#src/features/project-tool/model/project-tool.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { statusFiles } from '#src/features/scoped-check/api/change-scope.ts';
import { scopedStopCheck } from '#src/features/session/lib/stop-check.ts';

/**
 * Whether `git status` shows a changed file that a linter takes in the folder the Policy works in.
 */
const takenStatus = Effect.fnUntraced(function* (linters: readonly ProjectTool[]) {
  const { root } = yield* PolicyRoot;
  const files = yield* statusFiles(root);

  return Array.some(files, matchesAnyGlob(Array.flatMap(linters, Struct.get('globs'))));
});

/**
 * The rule of `lint-on-stop` (`lint-on-stop-constructor.ts`): a stop check of the main agent's stops, keyed by the
 * entry's id. Its `when` option runs it in a session with no Touch.
 */
export const lintOnStopRule = (options: LintOnStopOptions, { id }: ConstructedEntry): RuleRun => {
  const linters = Array.map(options.linters, writtenTool);

  return scopedStopCheck({
    changed: () => {
      return takenStatus(linters);
    },
    id,
    judge: judgeLintOnStop(linters, options, id),
    when: options.when,
  });
};
