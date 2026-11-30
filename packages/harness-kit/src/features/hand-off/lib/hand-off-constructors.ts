import { Duration, Schema } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { lazyGuard } from '#src/features/git/lib/guard-constructors.ts';
import type { HandOffName } from '#src/features/hand-off/lib/hand-off-rules.ts';
import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * A hand-off check's constructor (failing open, within 30 seconds) whose code and options' schema load with its first
 * call, in the chunk of the guards' rules: its events and tools are known when the configuration loads, its options are
 * JSON until its rule decodes them, so options that do not decode fail that call by the fail mode, naming the problem.
 */
const handOff = (name: HandOffName, events: readonly HookEvent[], tools?: readonly string[]) => {
  return policyConstructor({
    failMode: 'open',
    make: lazyGuard(
      events,
      (rules, options: Schema.Json, { id }) => {
        return {
          run: rules.handOff[name](id, options),
        };
      },
      tools,
    ),
    name: PolicyConstructorNameSchema.make(name),
    options: Schema.Json,
    timeout: Duration.seconds(30),
  });
};

/**
 * The hand-off checks (P13–P16):
 *
 * - `pull-request`: at a stop, every touched work branch with commits beyond the branches it was cut from must have a
 *   pull request (or push to its worktree sibling's), and the open pull request of each must carry its commits, a
 *   current body, answered threads and a ready mark once finished; after `gh pr create` or `gh pr edit`, the body must
 *   open with the configured first line, by default the bare link to its issue.
 * - `references`: at a stop, every bare tracker key, `#123`, `owner/repo#123` or "PR 123" of the final reply must be a
 *   link.
 * - `status-sync`: records the branch's issue before a merge and after a push or a pull request created, marked ready
 *   or merged, and at a stop names the transition an issue whose status lags its pull request owes.
 * - `tracker-fields`: after a Bash or MCP call that wrote to the tracker, every issue it wrote that is in progress must
 *   have the required fields of its project.
 */
export const HAND_OFF_CONSTRUCTORS = [handOff('pull-request', ['PostToolUse', 'Stop']), handOff('references', ['Stop']), handOff('status-sync', ['PreToolUse', 'PostToolUse', 'Stop']), handOff('tracker-fields', ['PostToolUse'], ['Bash', 'mcp__*'])];
