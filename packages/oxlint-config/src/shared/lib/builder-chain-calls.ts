import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from './member-name.ts';
import { parentOfType } from './node-types.ts';
import { staticString } from './static-name.ts';

/**
 * Whether a call is of a member named `name`.
 */
export const isCallOf = (call: ESTree.CallExpression, name: string): boolean => {
  return call.callee.type === 'MemberExpression' && isMemberNamed(call.callee, name);
};

/**
 * The builder call that continues a chain after a call (`.class(…)` in `h.input.value(…).class(…)`); none at the end.
 */
export const nextCall = (call: ESTree.CallExpression): Option.Option<ESTree.CallExpression> => {
  return pipe(
    parentOfType(call, 'MemberExpression'),
    Option.filter((member) => {
      return member.object === call;
    }),
    Option.flatMap((member) => {
      return pipe(
        parentOfType(member, 'CallExpression'),
        Option.filter((outer) => {
          return outer.callee === member;
        }),
      );
    }),
  );
};

/**
 * The last call of the chain a call belongs to.
 */
export const chainEnd = (call: ESTree.CallExpression): ESTree.CallExpression => {
  return Option.match(nextCall(call), {
    onNone: Function.constant(call),
    onSome: chainEnd,
  });
};

/**
 * The calls of the chain that ends at a node, from the first to the last.
 */
export const chainCalls = (node: ESTree.Node): readonly ESTree.CallExpression[] => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Array.append(chainCalls(call.callee), call);
    }),
    Match.discriminator('type')('MemberExpression', ({ object }) => {
      return chainCalls(object);
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The text of a call's argument at an index when it is spelled statically.
 */
export const staticArgument = (call: ESTree.CallExpression, index: number): Option.Option<string> => {
  return Option.flatMap(Array.get(call.arguments, index), staticString);
};

/**
 * Whether a call is `.on('input', …)`.
 */
export const isInputHandler = (call: ESTree.CallExpression): boolean => {
  return isCallOf(call, 'on') && Option.contains(staticArgument(call, 0), 'input');
};
