// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { LintOnStopOptionsSchema } from '#src/features/lint/model/lint-on-stop-options.ts';
import { CHECK_TIMEOUT } from '#src/features/scoped-check/model/check-timeout.ts';

/**
 * The constructor `lint-on-stop`: `{ "use": "lint-on-stop", "id": "lint", "options": { "linters": [{ "glob":
 * "**\/*.ts", "run": ["node_modules/.bin/eslint", "{files}"], "missingHint": "run {install}" }], "diffBase":
 * ["session-start", { "mergeBase": "origin/main" }], "output": { "maxLines": 120, "maxLineChars": 300 } } }` (only
 * `linters` required) runs the project's linters at turn end on the files that changed, and blocks once per state of a
 * linter that fails (`answerLintOnStop`, through `lint-on-stop-rule.ts`). It fails closed, so a linter that cannot run
 * blocks the stop with the problem; an entry may open it with `failMode`, and an extending configuration keeps its
 * options as they are.
 */
export const LINT_ON_STOP = builtInConstructor({
  decide: ({ lintOnStopRule }, options, entry) => {
    return lintOnStopRule(options, entry);
  },
  failMode: 'closed',
  matchers: Function.constant({
    events: ['Stop'],
  }),
  name: 'lint-on-stop',
  options: LintOnStopOptionsSchema,
  rules: () => {
    return import('#src/features/lint/lib/lint-on-stop-rule.ts');
  },
  timeout: CHECK_TIMEOUT,
});
