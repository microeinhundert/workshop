import { Array, Data, Function, Option, pipe, String } from 'effect';

import type { PrExistsOptions } from '#src/features/pull-request/model/pull-request-options.ts';
import type { Objection } from '#src/features/session/lib/stop-check.ts';
import type { Touch } from '#src/features/session/model/touch.ts';
import { printedMerge, printedPush } from '#src/shared/model/printed-push.ts';
import { codeSpan, isInertName, UNNAMABLE } from '#src/shared/model/printed-text.ts';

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
 * A pull request a branch owes against its base.
 */
type OpenRequest = Data.TaggedEnum.Value<OwedRequest, 'Open'>;

/**
 * The push a worktree copy owes the branch it copies.
 */
type SiblingRequest = Data.TaggedEnum.Value<OwedRequest, 'Sibling'>;

/**
 * Builds and matches what a branch owes.
 */
export const OwedRequest = Data.taggedEnum<OwedRequest>();

/**
 * The base the message names when the branch's base is not known or cannot stand in the `createHint`.
 */
const UNKNOWN_BASE = '<the branch this one was cut from>';

/**
 * What stands for the branch in the `createHint` when its name cannot.
 */
const UNSAFE_BRANCH = '<this branch>';

/**
 * The base a message may name: the branch's base when it may stand in the `createHint`, however that quotes it
 * ({@link isInertName}).
 */
export const safeBase = (base: Option.Option<string>) => {
  return pipe(base, Option.filter(isInertName), Option.getOrElse(Function.constant(UNKNOWN_BASE)));
};

/**
 * The lines that push a branch and open its pull request.
 */
const openSteps = ({ createHint, remote }: PrExistsOptions, owed: OpenRequest) => {
  const branch = isInertName(owed.touch.branch) ? owed.touch.branch : UNSAFE_BRANCH;

  const push = printedPush({
    remote,
    source: Option.none(),
    target: Option.none(),
    tracks: true,
  });

  return [...Option.toArray(push), pipe(createHint, String.replaceAll('{base}', owed.base), String.replaceAll('{branch}', branch))];
};

/**
 * The lines that bring a copy's commits to its sibling, merging that first when the copy is behind it, or what to do
 * where no command can name the sibling.
 */
const siblingSteps = (remote: string, { behind, sibling }: SiblingRequest) => {
  const push = printedPush({
    remote,
    source: Option.none(),
    target: Option.some(sibling),
    tracks: false,
  });

  const merge = Option.filter(printedMerge(remote, sibling), Function.constant(behind));

  if (Option.isNone(push)) {
    return [`its name ${UNNAMABLE}: push \`HEAD\` to it by hand${behind ? ', once you merged it' : ''}.`];
  }

  return [...Option.toArray(merge), push.value];
};

/**
 * The fix one owed request gives.
 */
const owedFix = (options: PrExistsOptions) => {
  return OwedRequest.$match({
    Open: (owed) => {
      return Array.join([`Push it and open a draft pull request against ${owed.base}:`, ...openSteps(options, owed)], '\n');
    },
    Sibling: (owed) => {
      return Array.join([`Push to the sibling branch ${codeSpan(owed.sibling)}, which has the pull request; open no new one:`, ...siblingSteps(options.remote, owed)], '\n');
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
    return codeSpan(one.touch.branch);
  });

  return {
    fix: `${Array.join(Array.map(owed, owedFix(options)), '\n\n')}\nIf the work rightly stays without a pull request, say why in your hand-off and end the turn again.`,
    reason: `No pull request carries the commits of ${Array.join(branches, ', ')}.`,
    state: Array.join(Array.map(owed, owedState), '\n'),
  };
};
