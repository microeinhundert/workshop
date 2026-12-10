import { Array, Order, pipe, Predicate, String } from 'effect';

import type { Policy } from '#src/features/hook/model/policy.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import { namesTool } from '#src/shared/model/tool-matcher.ts';

/**
 * What the guard of a missing bin takes from a Policy: its fail mode and the tools it runs for.
 */
type GuardedPolicy = Pick<Policy, 'failMode' | 'tools'>;

/**
 * The tools whose calls a hook whose bin is not built always blocks, whatever Policies run for them: Bash and the
 * editing tools, which change the checkout.
 */
const ALWAYS_GUARDED: readonly string[] = ['Bash', ...EDITING_TOOLS];

/**
 * The tools of an event's Policies that no fail-closed Policy of it runs for, by their exact names, Bash and the
 * editing tools aside ({@link ALWAYS_GUARDED}): a hook whose bin is not built lets their calls through, since no guard
 * would judge them, as a CodeGraph query. None where a fail-closed Policy runs for every tool.
 */
export const unguardedTools = (policies: readonly GuardedPolicy[]): readonly string[] => {
  const closed = Array.filter(policies, (policy) => {
    return policy.failMode === 'closed';
  });

  if (
    Array.some(closed, (policy) => {
      return Predicate.isUndefined(policy.tools);
    })
  ) {
    return [];
  }

  const closedTools = [
    ...ALWAYS_GUARDED,
    ...Array.flatMap(closed, (policy) => {
      return policy.tools ?? [];
    }),
  ];

  return pipe(
    Array.flatMap(policies, (policy) => {
      return policy.tools ?? [];
    }),
    Array.filter((tool) => {
      return !pipe(tool, String.includes('*')) && !Array.some(closedTools, namesTool(tool));
    }),
    Array.dedupe,
    Array.sort(Order.String),
  );
};
