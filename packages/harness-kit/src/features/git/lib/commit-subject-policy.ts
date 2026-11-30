import type { Location } from '@studio/shell-syntax';
import { Array, Duration, Effect, Function, Option } from 'effect';

import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor } from '#src/features/config/model/policy-constructor.ts';
import { bashRule, onLiveGit, refusal } from '#src/features/git/lib/bash-guard.ts';
import { folderLocation } from '#src/features/git/lib/command-start.ts';
import { currentBranch, firstCommit, namesCommit, readLines } from '#src/features/git/lib/git-facts.ts';
import { GitReads } from '#src/features/git/api/git-reads.ts';
import type { BashCall } from '#src/features/git/model/bash-call.ts';
import { type CommitSubjectOptions, CommitSubjectOptionsSchema, skippedSubject, subjectProblems } from '#src/features/git/model/commit-subject.ts';
import { gitCommands, type GitLocation } from '#src/shared/model/git-commands.ts';

/**
 * The revision the branch's own commits start after: the remote's default branch (`origin/HEAD`), else the first base
 * candidate that exists.
 */
const subjectBase = Effect.fnUntraced(function* (options: CommitSubjectOptions, location: GitLocation) {
  const gitReads = yield* GitReads;
  const remoteHead = yield* gitReads.read(location, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']);

  if (Option.isSome(remoteHead)) {
    return remoteHead;
  }

  return yield* firstCommit(location, options.baseCandidates);
});

/**
 * The subject of the commit just made at a location; none outside a repository, for a merge commit or for a subject
 * the rules skip.
 */
const newSubject = Effect.fnUntraced(function* (options: CommitSubjectOptions, location: GitLocation) {
  const merge = yield* namesCommit(location, 'HEAD^2');
  const subject = yield* readLines(location, ['log', '-1', '--format=%s']);

  return Option.filter(Option.flatMap(subject, Array.head), (text) => {
    return !merge && !skippedSubject(text, options);
  });
});

/**
 * The objection to the commit just made at a location, if its subject breaks a rule.
 */
const subjectObjection = Effect.fnUntraced(function* (options: CommitSubjectOptions, location: GitLocation) {
  const branch = yield* currentBranch(location);
  const subject = yield* newSubject(options, location);
  const base = yield* subjectBase(options, location);

  if (Option.isNone(branch) || Option.isNone(subject) || Option.isNone(base)) {
    return Option.none();
  }

  const earlier = yield* readLines(location, ['log', '--no-merges', '--format=%s', 'HEAD^', '--not', base.value]);

  const problems = subjectProblems(
    {
      branch: branch.value,
      earlier: Option.getOrElse(earlier, Function.constant([])),
      subject: subject.value,
    },
    options.rules,
  );

  if (!Array.isReadonlyArrayNonEmpty(problems)) {
    return Option.none();
  }

  return refusal(`The commit subject “${subject.value}” needs another wording: ${Array.join(problems, '; ')}.`, 'Say what this commit does: git commit --amend -m "<issue key> - <what this commit does>".');
});

/**
 * The Decision of `commit-subject` for a Bash call that ran: the objection to the subject of its first commit.
 */
const commitSubjectDecision = (options: CommitSubjectOptions) => {
  return Effect.fnUntraced(function* (call: BashCall, start: Location) {
    const commit = Array.findFirst(gitCommands(call.command, start), (command) => {
      return Option.contains(command.invocation.subcommand, 'commit');
    });

    if (Option.isNone(commit)) {
      return Option.none();
    }

    return yield* subjectObjection(
      options,
      Option.getOrElse(commit.value.location, () => {
        return folderLocation(start.cwd);
      }),
    );
  });
};

/**
 * The rule of `commit-subject` for the given options, on the git reads of its context.
 */
export const commitSubjectRule = (options: CommitSubjectOptions) => {
  return bashRule(['PostToolUse'], commitSubjectDecision(options));
};

/**
 * `commit-subject` (P5): after a Bash call commits, objects to a subject that repeats an earlier commit of the branch
 * or only restates the branch's issue identifier, asking for `git commit --amend`. Fix-ups and merge commits pass.
 */
export const COMMIT_SUBJECT_CONSTRUCTOR = policyConstructor({
  failMode: 'open',
  make: (options) => {
    return onLiveGit(commitSubjectRule(options));
  },
  name: PolicyConstructorNameSchema.make('commit-subject'),
  options: CommitSubjectOptionsSchema,
  timeout: Duration.seconds(5),
});
