import { Array, Effect, Function, Option } from 'effect';

import { Forge } from '#src/features/forge/model/forge.ts';
import { commandStart } from '#src/features/git/lib/command-start.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { answeredNumber, bodyRefusal, opensRight } from '#src/features/pull-request/model/pull-request-body.ts';
import type { PrBodyOptions } from '#src/features/pull-request/model/pull-request-options.ts';
import { claimingFolders } from '#src/features/session/model/claimed-commands.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { toolAnswerText } from '#src/shared/model/tool-answer.ts';

/**
 * A call the check lets through.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The pull request a finished Bash call created or edited, as the options enforce: the number its answer names; none
 * for any other call.
 */
const writtenPullRequest = Effect.fnUntraced(function* (input: HookInput, options: PrBodyOptions) {
  const call = Option.filter(Option.liftPredicate(input, HookInputSchema.guards.PostToolUse), (finished) => {
    return finished.toolName === 'Bash';
  });

  if (Option.isNone(call)) {
    return Option.none<number>();
  }

  const start = yield* commandStart(input.cwd);

  const command = Option.getOrElse(call.value.toolInput.command, Function.constant(''));

  const writes = claimingFolders(command, start, {
    git: [],
    pullRequest: options.enforceOn,
  });

  const number = call.value.toolResponse.pipe(toolAnswerText, answeredNumber);

  return Option.filter(number, () => {
    return Array.isReadonlyArrayNonEmpty(writes);
  });
});

/**
 * The `run` of the PR-body check (P13): after a Bash call that creates or edits a pull request (`enforceOn`), reads the
 * pull request its answer names back from the forge and objects when the first non-blank line of its body does not
 * match `firstLine`, naming the key its title suggests. A call that names no pull request is allowed.
 */
export const pullRequestBodyRun = (options: PrBodyOptions) => {
  return Effect.fnUntraced(function* (input: HookInput) {
    const number = yield* writtenPullRequest(input, options);

    if (Option.isNone(number)) {
      return ALLOW;
    }

    const capabilities = yield* Tracker.use((tracker) => {
      return tracker.capabilities({});
    });

    const pullRequest = yield* Forge.use((forge) => {
      return forge.prGet({
        number: number.value,
      });
    });

    if (opensRight(pullRequest.body, options.firstLine, capabilities)) {
      return ALLOW;
    }

    const refusal: Decision = DecisionSchema.cases.Deny.make(bodyRefusal(pullRequest, options.firstLine, capabilities));

    return refusal;
  });
};
