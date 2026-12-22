import { Array, Option, pipe, Result } from 'effect';

import type { OwedWork } from '#src/features/work-saved/model/work-saved.ts';
import { codeSpan, printedLine, pushSource, shellWord } from '#src/shared/model/printed-text.ts';

/**
 * The command that pushes a branch: `git push` with an upstream; without one, the checked-out branch as `HEAD`, which
 * also sets its upstream, else the branch by its name, each name a word of the shell ({@link shellWord}).
 */
const pushCommand = (owed: OwedWork, remote: string) => {
  const { status } = owed;

  const target = status.checkedOut ? 'HEAD' : shellWord(pushSource(status.branch));

  if (!status.upstream) {
    return `git push -u ${shellWord(remote)} ${target}`;
  }

  if (!status.checkedOut) {
    return `git push ${shellWord(remote)} ${target}`;
  }

  return 'git push';
};

/**
 * The lines that name what a branch holds that is only on this machine, and that git gives no count of its commits,
 * with one line of git's words ({@link printedLine}).
 */
const owedLines = (owed: OwedWork): readonly string[] => {
  const { branch, root } = owed.status;
  const parts = Array.appendAll(owed.uncommitted > 0 ? [`${owed.uncommitted} changed file(s) not committed`] : [], owed.unpushed > 0 ? [`${owed.unpushed} commit(s) not pushed`] : []);

  const held = Option.liftPredicate(`${codeSpan(branch)} in ${root} holds work that is only on this machine: ${Array.join(parts, ', ')}.`, () => {
    return Array.isReadonlyArrayNonEmpty(parts);
  });

  const uncounted = Option.map(owed.uncounted, ({ message }) => {
    return `Cannot tell whether ${codeSpan(branch)}'s commits are pushed: ${printedLine(message)}`;
  });

  return Array.getSomes([held, uncounted]);
};

/**
 * The steps that save a branch's work: its commit, when files changed, and its push, when pushing is required.
 */
const owedSteps = (owed: OwedWork, remote: string, pushRequired: boolean) => {
  const commit = owed.uncommitted > 0 ? [`Commit the ${owed.uncommitted} changed file(s) in ${owed.status.root}: the subject says what the commit does; leave out files that are not this session's work.`] : [];
  const push = pushRequired ? [`Push: ${pushCommand(owed, remote)}`] : [];

  return Array.appendAll(commit, push);
};

/**
 * What the work-saved check objects to for the branches that owe work: the reason names each, the fix lists the
 * commits and pushes that save them, and the state is what changes when any of them does (its head, its unpushed
 * commits or why git gives no count of them, its changed files), so the same state blocks once.
 */
export const owedWorkObjection = (owed: readonly [OwedWork, ...OwedWork[]], remote: string, pushRequired: boolean) => {
  return {
    fix: pipe(
      Array.flatMap(owed, (work) => {
        return owedSteps(work, remote, pushRequired);
      }),
      Array.append('Commit and push without asking; if the work rightly stays local, say why in your hand-off.'),
      Array.join('\n'),
    ),
    reason: Array.join(Array.flatMap(owed, owedLines), '\n'),
    state: Array.join(
      Array.map(owed, (work) => {
        const { status } = work;

        const ahead = Result.match(status.ahead, {
          onFailure: ({ message }) => {
            return printedLine(message);
          },
          onSuccess: globalThis.String,
        });

        return Array.join([status.root, status.branch, status.head, ahead, ...status.changed], '|');
      }),
      '\n',
    ),
  };
};
