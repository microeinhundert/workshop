import type { Location } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Option } from 'effect';

import { bashRule } from '#src/features/git/lib/bash-guard.ts';
import { deployBranchesWith, folderLocation } from '#src/features/git/lib/command-start.ts';
import { defaultBranch, sharedBranches } from '#src/features/git/lib/git-facts.ts';
import { pushBranch, type PushContext, sharedBranchGate } from '#src/features/git/lib/protected-push-gate.ts';
import { pullRequestHeadGate } from '#src/features/git/lib/pull-request-head-gate.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { pushArguments } from '#src/features/git/model/push-arguments.ts';
import type { PushTargetOptions } from '#src/features/git/model/push-target.ts';
import { type GitCommand, gitCommands } from '#src/shared/model/git-commands.ts';

/**
 * A push as the gates judge it. Its shared branches are the configured ones, else the default branch of the remote the
 * push names, read where the push runs (where the line starts when the guard cannot follow it).
 */
const pushContext = Effect.fnUntraced(function* (options: PushTargetOptions, push: GitCommand, start: Location) {
  const args = pushArguments(push.invocation.args);

  const remote = Option.getOrElse(args.remote, () => {
    return options.forgeRemote;
  });

  const place = Option.getOrElse(push.location, () => {
    return folderLocation(start.cwd);
  });

  const context: PushContext = {
    args,
    branch: yield* pushBranch(push.location),
    location: push.location,
    push,
    remote,
    sharedBranches: yield* sharedBranches(Option.fromUndefinedOr(options.protectedBranches), defaultBranch(place, remote)),
  };

  return context;
});

/**
 * The Decision for one push: a dry run passes when allowed; otherwise the shared-branch gate, then the pull-request
 * head gate.
 */
const pushDecision = Effect.fnUntraced(function* (options: PushTargetOptions, push: GitCommand, start: Location) {
  const args = pushArguments(push.invocation.args);

  if (args.dryRun && options.allowDryRun) {
    return Option.none();
  }

  const context = yield* pushContext(options, push, start);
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
        return pushDecision(options, push, start);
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
  return bashRule(pushTargetDecision(options));
};
