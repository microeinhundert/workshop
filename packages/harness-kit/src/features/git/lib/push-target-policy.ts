import type { Location } from '@studio/shell-syntax';
import { Array, Duration, Effect, Option } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { bashRule, onLiveGit } from '#src/features/git/lib/bash-guard.ts';
import { deployBranchesWith } from '#src/features/git/lib/command-start.ts';
import { pushBranch, sharedBranchGate } from '#src/features/git/lib/protected-push-gate.ts';
import { pullRequestHeadGate } from '#src/features/git/lib/pull-request-head-gate.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { pushArguments } from '#src/features/git/model/push-arguments.ts';
import { type PushTargetOptions, PushTargetOptionsSchema } from '#src/features/git/model/push-target.ts';
import { type GitCommand, gitCommands } from '#src/shared/model/git-commands.ts';

/**
 * The Decision for one push: a dry run passes when allowed; otherwise the shared-branch gate, then the pull-request
 * head gate.
 */
const pushDecision = Effect.fnUntraced(function* (options: PushTargetOptions, push: GitCommand) {
  const args = pushArguments(push.invocation.args);

  if (args.dryRun && options.allowDryRun) {
    return Option.none();
  }

  const context = {
    args,
    branch: yield* pushBranch(push.location),
    location: push.location,
    push,
    remote: Option.getOrElse(args.remote, () => {
      return options.forgeRemote;
    }),
  };

  const shared = yield* sharedBranchGate(options, context);

  if (Option.isSome(shared)) {
    return shared;
  }

  const deployBranches = yield* deployBranchesWith(options.deployBranches);

  return yield* pullRequestHeadGate(options, context, deployBranches);
});

/**
 * The Decision of `push-target` for a Bash call: every push of the line is judged, and the first refusal answers.
 */
const pushTargetDecision = (options: PushTargetOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location) {
    const pushes = Array.filter(gitCommands(call.command, start), (command) => {
      return Option.contains(command.invocation.subcommand, 'push');
    });

    const decisions = yield* Effect.forEach(
      pushes,
      (push) => {
        return pushDecision(options, push);
      },
      {
        concurrency: 1,
      },
    );

    return Option.flatten(Array.findFirst(decisions, Option.isSome));
  });
};

/**
 * The rule of `push-target` for the given options, on the git reads and the `Forge` (when one is given) of its
 * context.
 */
export const pushTargetRule = (options: PushTargetOptions) => {
  return bashRule(['PreToolUse'], pushTargetDecision(options));
};

/**
 * `push-target` (P5): refuses a push to a shared branch (`protectedBranches`), directly, through the branch's upstream
 * or through `push.default=upstream`; a push whose branch depends on a folder it cannot place; and a push to a branch
 * that carries an open pull request's issue key without being its head. A dry run passes.
 */
export const PUSH_TARGET_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: (options) => {
    return onLiveGit(pushTargetRule(options));
  },
  name: PolicyConstructorNameSchema.make('push-target'),
  options: PushTargetOptionsSchema,
  timeout: Duration.seconds(10),
});
