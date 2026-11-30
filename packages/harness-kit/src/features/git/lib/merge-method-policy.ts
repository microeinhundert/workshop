import type { Location } from '@studio/shell-syntax';
import { Array, Duration, Effect, Function, Option, Record } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import { bashRule, onLiveGit, refusal } from '#src/features/git/lib/bash-guard.ts';
import { folderLocation } from '#src/features/git/lib/command-start.ts';
import { currentBranch } from '#src/features/git/lib/git-facts.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { firstPositional, forbidsAnywhere, forbidsOnto, ghPullRequestMerge, ghVerbArgs, gitMerge, type MergeMethod, type MergeMethodOptions, MergeMethodOptionsSchema, pullRequestNumber } from '#src/features/git/model/merge-method.ts';
import { type GitCommand, gitCommands } from '#src/shared/model/git-commands.ts';
import { type ScreenedCommand, screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * The options of `git switch` and `git checkout` that create the branch named by their value.
 */
const CREATING_OPTIONS = ['-B', '-C', '-b', '-c', '--create', '--force-create', '--orphan'];

/**
 * What a merge of each method puts on its target.
 */
const LANDED: Record.ReadonlyRecord<MergeMethod, string> = {
  merge: 'a merge commit',
  rebase: 'rebased commits',
  squash: 'a squashed commit',
};

/**
 * The branch a `git switch` or `git checkout` moves to: the value of a creating option, else its first positional
 * word; none for a file restore (`--`).
 */
const switchTarget = (command: GitCommand) => {
  const { args, subcommand } = command.invocation;
  const switching = Option.exists(subcommand, (name) => name === 'switch' || name === 'checkout');

  if (!switching || Array.contains(args, '--')) {
    return Option.none<string>();
  }

  const creating = Array.findFirstIndex(args, (arg) => Array.contains(CREATING_OPTIONS, arg));

  return Option.match(creating, {
    onNone: () => firstPositional(args, []),
    onSome: (index) => Array.get(args, index + 1),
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
  return Array.filter(
    Array.map(commands, (merge, index): LineMerge => {
      return {
        earlier: Array.take(commands, index),
        merge,
      };
    }),
    ({ merge }) => Option.contains(merge.invocation.subcommand, 'merge'),
  );
};

/**
 * The branch a `git merge` lands on: the last branch the line switched to before it, else the branch checked out
 * where it runs.
 */
const mergeTarget = Effect.fnUntraced(function* ({ earlier, merge }: LineMerge, start: Location) {
  const switched = Array.findLast(earlier, (command) => Option.isSome(switchTarget(command))).pipe(Option.flatMap(switchTarget));

  if (Option.isSome(switched)) {
    return switched;
  }

  return yield* currentBranch(Option.getOrElse(merge.location, () => folderLocation(start.cwd)));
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

  return Option.flatMap(Option.filter(target, (branch) => forbidsOnto(options, merge.method, branch)), (branch) => {
    return refusal(`Blocked: this would put ${LANDED[merge.method]} on ${branch}.`, `Merge with a merge commit instead: git merge --no-ff ${ref}.`);
  });
});

/**
 * The base branch of the pull request a `gh pr merge` names (a number, a URL or a branch; none: the current branch's),
 * from the forge; none without a forge or when it cannot tell.
 */
const pullRequestBase = Effect.fnUntraced(function* (subject: Option.Option<string>, command: ScreenedCommand, start: Location) {
  const forge = yield* Effect.serviceOption(Forge);
  const branch = yield* currentBranch(folderLocation(Option.getOrElse(command.cwd, () => start.cwd)));
  const number = Option.flatMap(subject, pullRequestNumber);
  const head = Option.orElse(subject, () => branch);

  if (Option.isNone(forge)) {
    return Option.none<string>();
  }

  const lookup = Option.match(number, {
    onNone: () => Option.map(head, (name) => forge.value.prGet({ branch: name })),
    onSome: (value) => Option.some(forge.value.prGet({ number: value })),
  });

  return yield* Option.match(lookup, {
    onNone: () => Effect.succeed(Option.none<string>()),
    onSome: (pullRequest) => pullRequest.pipe(Effect.map(({ base }) => Option.some(base)), Effect.orElseSucceed(Option.none<string>)),
  });
});

/**
 * The refusal of a `gh pr merge` whose method may not land on its pull request's base, or whose base the forge cannot
 * tell.
 */
const ghMergeRefusal = Effect.fnUntraced(function* (options: MergeMethodOptions, command: ScreenedCommand, start: Location) {
  const merge = Option.flatMap(ghVerbArgs(command.words, 'pr', 'merge'), ghPullRequestMerge).pipe(Option.filter(({ method }) => forbidsAnywhere(options, method)));

  if (Option.isNone(merge)) {
    return Option.none();
  }

  const { method, subject } = merge.value;
  const base = yield* pullRequestBase(subject, command, start);
  const named = Option.getOrElse(subject, Function.constant(''));

  return Option.match(base, {
    onNone: () => refusal(`Blocked: a ${method} merge of pull request ${named} is refused until its base branch is known.`, `Check its base: gh pr view ${named} --json baseRefName; to keep a merge commit, run gh pr merge ${named} --merge.`),
    onSome: (branch) => (forbidsOnto(options, method, branch) ? refusal(`Blocked: this would put ${LANDED[method]} on ${branch}.`, `Merge with a merge commit instead: gh pr merge ${named} --merge.`) : Option.none()),
  });
});

/**
 * The Decision of `merge-method` for a Bash call: the first refusal of its `git merge` and `gh pr merge` commands.
 */
const mergeMethodDecision = (options: MergeMethodOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location) {
    const commands = gitCommands(call.command, start);
    const gitRefusals = yield* Effect.forEach(lineMerges(commands), (lineMerge) => gitMergeRefusal(options, lineMerge, start), {
      concurrency: 1,
    });
    const ghRefusals = yield* Effect.forEach(screenedCommands(call.command, start), (command) => ghMergeRefusal(options, command, start), {
      concurrency: 1,
    });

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
