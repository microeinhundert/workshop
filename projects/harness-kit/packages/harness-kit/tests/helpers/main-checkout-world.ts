import { assert } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { Effect, Option, Path } from 'effect';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR } from '#src/features/worktree/lib/main-checkout-commands-constructor.ts';
import type { MainCheckoutCommandsOptionsSchema } from '#src/features/worktree/model/main-checkout-commands-options.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';

/**
 * The options of the main-checkout-commands Policy, as a configuration writes them.
 */
export type MainCheckoutOptions = typeof MainCheckoutCommandsOptionsSchema.Encoded;

/**
 * Runs the Policy with the given options on a Bash call of the command from the folder, placed there as the kit places
 * a configured Policy.
 */
export const decide = Effect.fnUntraced(function* (cwd: string, command: string, options: MainCheckoutOptions = {}) {
  const rule = yield* Effect.fromResult(MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR.requireRule(options));

  return yield* rule.run(bashIn(cwd, command)).pipe(placedAt(cwd));
});

/**
 * A repository with a linked worktree below `.claude/worktrees/agent` and a second one beside it, `other`.
 */
export const repositoryWithTwoWorktrees = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;
  const world = yield* repositoryWithWorktree(false);
  const other = path.join(world.main, '.claude', 'worktrees', 'other');

  yield* git(world.main, ['worktree', 'add', '--quiet', '--detach', other]);

  return {
    ...world,
    other,
  };
});

/**
 * The Deny a Decision is, failing the test for any other answer.
 */
export const denial = (decision: Decision) => {
  assert.strictEqual(decision._tag, 'Deny');

  return Option.liftPredicate(decision, DecisionSchema.guards.Deny);
};

/**
 * The Ask a Decision is, failing the test for any other answer.
 */
export const question = (decision: Decision) => {
  assert.strictEqual(decision._tag, 'Ask');

  return Option.liftPredicate(decision, DecisionSchema.guards.Ask);
};
