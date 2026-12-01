import { Array, Data, Function, Option, pipe, String } from 'effect';

import type { PrExistsOptions } from '#src/features/pull-request/model/pull-request-options.ts';
import type { Objection } from '#src/features/session/lib/stop-check.ts';
import type { Touch } from '#src/features/session/model/touch.ts';

/**
 * What a touched branch without a pull request owes, at its tip: `Open` one against its base, or, as a worktree copy
 * of a branch with an open pull request, `Sibling`: push to that branch, merging it first when it is `behind`.
 */
export type OwedRequest = Data.TaggedEnum<{
  readonly Open: {
    readonly base: string;
    readonly tip: string;
    readonly touch: Touch;
  };
  readonly Sibling: {
    readonly behind: boolean;
    readonly sibling: string;
    readonly tip: string;
    readonly touch: Touch;
  };
}>;

/**
 * Builds and matches what a branch owes.
 */
export const OwedRequest = Data.taggedEnum<OwedRequest>();

/**
 * A base name a command may hold: letters, digits, `.`, `_`, `/` and `-`.
 */
const SAFE_BASE = /^[A-Za-z0-9._/-]+$/u;

/**
 * The base the message names when the branch's base cannot be written safely.
 */
const UNKNOWN_BASE = '<the branch this one was cut from>';

/**
 * The base a message may name: the branch's base when it is safe to put into a command.
 */
export const safeBase = (base: Option.Option<string>) => {
  return pipe(
    base,
    Option.filter((name) => {
      return SAFE_BASE.test(name);
    }),
    Option.getOrElse(Function.constant(UNKNOWN_BASE)),
  );
};

/**
 * The fix one owed request gives.
 */
const owedFix = (options: PrExistsOptions) => {
  return OwedRequest.$match({
    Open: (owed) => {
      const create = pipe(options.createHint, String.replaceAll('{base}', owed.base), String.replaceAll('{branch}', owed.touch.branch));

      return `Push it and open a draft pull request against ${owed.base}:\ngit push -u ${options.remote} HEAD\n${create}`;
    },
    Sibling: (owed) => {
      const merge = owed.behind ? `git merge ${options.remote}/${owed.sibling}\n` : '';

      return `Push to the sibling branch ${owed.sibling}, which has the pull request; open no new one:\n${merge}git push ${options.remote} HEAD:${owed.sibling}`;
    },
  });
};

/**
 * The state one owed request blocks once on: its working copy, branch and tip, and what it owes.
 */
const owedState = OwedRequest.$match({
  Open: (owed) => {
    return `${owed.touch.root}|${owed.touch.branch}|${owed.tip}|open ${owed.base}`;
  },
  Sibling: (owed) => {
    return `${owed.touch.root}|${owed.touch.branch}|${owed.tip}|sibling ${owed.sibling} ${owed.behind}`;
  },
});

/**
 * The objection to the branches that owe a pull request.
 */
export const owedRequestObjection = (owed: readonly [OwedRequest, ...OwedRequest[]], options: PrExistsOptions): Objection => {
  const branches = Array.map(owed, (one) => {
    return one.touch.branch;
  });

  return {
    fix: `${Array.join(Array.map(owed, owedFix(options)), '\n\n')}\nIf the work rightly stays without a pull request, say why in your hand-off and end the turn again.`,
    reason: `No pull request carries the commits of ${Array.join(branches, ', ')}.`,
    state: Array.join(Array.map(owed, owedState), '\n'),
  };
};
