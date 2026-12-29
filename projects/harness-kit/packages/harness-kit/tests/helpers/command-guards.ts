import { Effect } from 'effect';

import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * The folder stand-in calls start in.
 */
const REPOSITORY = '/work/repository';

/**
 * A `PreToolUse` call of Bash with the given command, starting
 * in the given folder (the stand-in repository unless named).
 */
export const bashIn = (command: string, cwd = REPOSITORY): HookInput => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    cwd,
  });
};

/**
 * Runs an effect for each item in order, one after another.
 */
export const inOrder = <Item, Success, Failure, Requirements>(items: readonly Item[], run: (item: Item) => Effect.Effect<Success, Failure, Requirements>) => {
  return Effect.forEach(items, run, {
    concurrency: 1,
  });
};
