import { LookupTable } from '@studio/effect-kit';
import type { Location } from '@studio/shell-syntax';
import { Array, Duration, Effect, Function, Option, pipe, Result } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';
import { bashRule, onLiveGit, refusal } from '#src/features/git/lib/bash-guard.ts';
import { folderLocation } from '#src/features/git/lib/command-start.ts';
import { currentBranch } from '#src/features/git/lib/git-facts.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { firstPositional, forbidsAnywhere, forbidsOnto, ghPullRequestMerge, ghVerbArgs, gitMerge, type MergeMethod, type MergeMethodOptions, MergeMethodOptionsSchema, pullRequestNumber, type RequestedMerge } from '#src/features/git/model/merge-method.ts';
import { type GitCommand, gitCommands } from '#src/shared/model/git-commands.ts';
import { type ScreenedCommand, screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * The options of `git switch` and `git checkout` that create the branch named by their value.
 */
const CREATING_OPTIONS = ['-B', '-C', '-b', '-c', '--create', '--force-create', '--orphan'];

/**
 * What a merge of each method puts on its target.
 */
const LANDED = LookupTable.make<MergeMethod, string>({
  merge: 'a merge commit',
  rebase: 'rebased commits',
  squash: 'a squashed commit',
});

/**
 * The branch a `git switch` or `git checkout` moves to: the value of a creating option, else its first positional
 * word; none for a file restore (`--`).
 */
const switchTarget = (command: GitCommand) => {
  const { args, subcommand } = command.invocation;

  const switching = Option.exists(subcommand, (name) => {
    return name === 'switch' || name === 'checkout';
  });

  if (!switching || Array.contains(args, '--')) {
    return Option.none<string>();
  }

  const creating = Array.findFirstIndex(args, (arg) => {
    return Array.contains(CREATING_OPTIONS, arg);
  });

  return Option.match(creating, {
    onNone: () => {
      return firstPositional(args, []);
    },
    onSome: (index) => {
      return Array.get(args, index + 1);
    },
  });
};

/**
 * A `git merge` of a line, with the git commands written before it.
 */
interface LineMerge {
  readonly earlier: readonly GitCommand[];
  readonly merge: GitCommand;
}

/**
 * The `git merge` commands of a line's git commands, each with those before it.
 */
const lineMerges = (commands: readonly GitCommand[]) => {
  return Array.filterMap(commands, (merge, index) => {
    if (!Option.contains(merge.invocation.subcommand, 'merge')) {
      return Result.failVoid;
    }

    return Result.succeed<LineMerge>({
      earlier: Array.take(commands, index),
      merge,
    });
  });
};

/**
 * The branch a `git merge` lands on: the last branch the line switched to before it, else the branch checked out
 * where it runs.
 */
const mergeTarget = Effect.fnUntraced(function* ({ earlier, merge }: LineMerge, start: Location) {
  const switched = Array.findLast(earlier, (command) => {
    return Option.isSome(switchTarget(command));
  }).pipe(Option.flatMap(switchTarget));

  if (Option.isSome(switched)) {
    return switched;
  }

  return yield* currentBranch(
    Option.getOrElse(merge.location, () => {
      return folderLocation(start.cwd);
    }),
  );
});

/**
 * The refusal of a `git merge` whose method may not land on its target.
 */
const gitMergeRefusal = Effect.fnUntraced(function* (options: MergeMethodOptions, lineMerge: LineMerge, start: Location) {
  const merge = gitMerge(lineMerge.merge.invocation.args);

  if (!forbidsAnywhere(options, merge.method)) {
    return Option.none();
  }

  const target = yield* mergeTarget(lineMerge, start);
  const ref = Option.getOrElse(merge.subject, Function.constant('<branch>'));

  return Option.flatMap(
    Option.filter(target, (branch) => {
      return forbidsOnto(options, merge.method, branch);
    }),
    (branch) => {
      return refusal(`Blocked: this would put ${LookupTable.get(LANDED, merge.method)} on ${branch}.`, `Merge with a merge commit instead: git merge --no-ff ${ref}.`);
    },
  );
});

/**
 * The pull request a `gh pr merge` names, read from the forge: by number for a number or a URL, else by its head
 * branch, the one named or the one checked out where the command runs; none when it names none.
 */
const namedPullRequest = Effect.fnUntraced(function* (forge: ForgePort, subject: Option.Option<string>, folder: string) {
  const number = Option.flatMap(subject, pullRequestNumber);

  if (Option.isSome(number)) {
    return Option.some(
      forge.prGet({
        number: number.value,
      }),
    );
  }

  const branch = yield* currentBranch(folderLocation(folder));

  return Option.map(Option.orElse(subject, Function.constant(branch)), (name) => {
    return forge.prGet({
      branch: name,
    });
  });
});

/**
 * The base branch of the pull request a `gh pr merge` names, from the forge; none without a forge or when it cannot
 * tell.
 */
const pullRequestBase = Effect.fnUntraced(function* (subject: Option.Option<string>, command: ScreenedCommand, start: Location) {
  const forge = yield* Effect.serviceOption(Forge);

  if (Option.isNone(forge)) {
    return Option.none<string>();
  }

  const lookup = yield* namedPullRequest(forge.value, subject, Option.getOrElse(command.cwd, Function.constant(start.cwd)));

  return yield* Option.match(lookup, {
    onNone: () => {
      return Effect.succeedNone;
    },
    onSome: (pullRequest) => {
      return pullRequest.pipe(
        Effect.map(({ base }) => {
          return Option.some(base);
        }),
        Effect.orElseSucceed(Option.none<string>),
      );
    },
  });
});

/**
 * The merge a `gh pr merge` asks for, when its method is one a rule forbids somewhere.
 */
const requestedGhMerge = (options: MergeMethodOptions, command: ScreenedCommand) => {
  return pipe(
    ghVerbArgs(command.words, 'pr', 'merge'),
    Option.flatMap(ghPullRequestMerge),
    Option.filter(({ method }) => {
      return forbidsAnywhere(options, method);
    }),
  );
};

/**
 * The refusal of a requested `gh pr merge` onto the given base: one a rule forbids there, or one whose base is unknown.
 */
const baseRefusal = (options: MergeMethodOptions, { method, subject }: RequestedMerge, base: Option.Option<string>) => {
  const named = Array.join(Option.toArray(subject), ' ');

  if (Option.isNone(base)) {
    const pullRequest = Array.join(['pull request', ...Option.toArray(subject)], ' ');

    return refusal(`Blocked: a ${method} merge of ${pullRequest} is refused until its base branch is known.`, `Check its base: gh pr view ${named} --json baseRefName; to keep a merge commit, run gh pr merge ${named} --merge.`);
  }

  if (!forbidsOnto(options, method, base.value)) {
    return Option.none();
  }

  return refusal(`Blocked: this would put ${LookupTable.get(LANDED, method)} on ${base.value}.`, `Merge with a merge commit instead: gh pr merge ${named} --merge.`);
};

/**
 * The refusal of a `gh pr merge` whose method may not land on its pull request's base, or whose base the forge cannot
 * tell.
 */
const ghMergeRefusal = Effect.fnUntraced(function* (options: MergeMethodOptions, command: ScreenedCommand, start: Location) {
  const merge = requestedGhMerge(options, command);

  if (Option.isNone(merge)) {
    return Option.none();
  }

  const base = yield* pullRequestBase(merge.value.subject, command, start);

  return baseRefusal(options, merge.value, base);
});

/**
 * The Decision of `merge-method` for a Bash call: the first refusal of its `git merge` and `gh pr merge` commands.
 */
const mergeMethodDecision = (options: MergeMethodOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location) {
    const commands = gitCommands(call.command, start);

    const gitRefusals = yield* Effect.forEach(
      lineMerges(commands),
      (lineMerge) => {
        return gitMergeRefusal(options, lineMerge, start);
      },
      {
        concurrency: 1,
      },
    );

    const ghRefusals = yield* Effect.forEach(
      screenedCommands(call.command, start),
      (command) => {
        return ghMergeRefusal(options, command, start);
      },
      {
        concurrency: 1,
      },
    );

    return Option.flatten(Array.findFirst([...gitRefusals, ...ghRefusals], Option.isSome));
  });
};

/**
 * The rule of `merge-method` for the given options, on the git reads and the `Forge` (when one is given) of its
 * context.
 */
export const mergeMethodRule = (options: MergeMethodOptions) => {
  return bashRule(['PreToolUse'], mergeMethodDecision(options));
};

/**
 * `merge-method` (P5): refuses a `git merge` or `gh pr merge` whose method a rule forbids onto its target, such as a
 * squash onto `staging`; a `gh pr merge` whose base the forge cannot tell is refused too.
 */
export const MERGE_METHOD_CONSTRUCTOR = policyConstructor({
  failMode: 'closed',
  make: (options) => {
    return onLiveGit(mergeMethodRule(options));
  },
  name: PolicyConstructorNameSchema.make('merge-method'),
  options: MergeMethodOptionsSchema,
  timeout: Duration.seconds(10),
});
