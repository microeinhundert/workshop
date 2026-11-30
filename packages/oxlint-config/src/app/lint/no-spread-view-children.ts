import { Array, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The names a view function gives its options object.
 */
const OPTIONS_NAMES = ['options', 'props'];

/**
 * The expressions a spread argument may yield: the left side of a `??` or `||` (`options.facts ?? []`), both branches
 * of a ternary, or the argument itself.
 */
const yieldedOperands = (argument: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(unwrapSyntax(argument)).pipe(
    Match.withReturnType<readonly ESTree.Node[]>(),
    Match.discriminator('type')('LogicalExpression', ({ left }) => {
      return yieldedOperands(left);
    }),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return [...yieldedOperands(consequent), ...yieldedOperands(alternate)];
    }),
    Match.orElse((node) => {
      return [node];
    }),
  );
};

/**
 * Whether `operand` is a member access on an identifier named `options` or `props`, such as `options.leading`.
 */
const isOptionOperand = (operand: ESTree.Node): boolean => {
  return pipe(
    Option.some(operand),
    Option.filter(isNodeOfType('MemberExpression')),
    Option.exists((member) => {
      const owner = unwrapSyntax(member.object);

      return owner.type === 'Identifier' && Array.contains(OPTIONS_NAMES, owner.name);
    }),
  );
};

/**
 * Whether a spread argument yields a member of the options, alone or behind a `??`, `||` or ternary
 * (`...(options.facts ?? [])`).
 */
const isOptionMember = (argument: ESTree.Node): boolean => {
  return Array.some(yieldedOperands(argument), isOptionOperand);
};

/**
 * Forbids spreading a wrapper's children option into `.children(...)` (`.children(...options.leading, words)`):
 * `View.Children` is a readonly array that `.children` takes whole, and a spread flattens it into a tuple that loses
 * each child's requirements. Pass the option as it is: `.children(options.leading, words)`.
 */
export const noSpreadViewChildren = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        const callee = unwrapSyntax(node.callee);

        if (callee.type !== 'MemberExpression' || !isMemberNamed(callee, 'children')) {
          return;
        }

        Array.forEach(node.arguments, (argument) => {
          if (argument.type === 'SpreadElement' && isOptionMember(argument.argument)) {
            context.report({
              messageId: 'spreadChildren',
              node: argument,
            });
          }
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Forbid spreading a children option of a view function into `.children(...)`.',
    },
    messages: {
      spreadChildren: "Pass the children option whole, `.children(options.leading, words)`, instead of spreading it: a spread loses each child's requirements. Type the option as `C extends View.Children<Msg>`.",
    },
    type: 'suggestion',
  },
});
