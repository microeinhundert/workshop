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
 * The property names whose array value holds a view function's children.
 */
const CHILDREN_PROPERTIES = ['view', 'children'];

/**
 * Whether a node is the `view` or `children` property of an object literal, not a computed one.
 */
const isChildrenProperty = (node: ESTree.Node | null | undefined): node is ESTree.ObjectProperty => {
  if (node?.type !== 'Property' || node.computed) {
    return false;
  }

  return node.key.type === 'Identifier' && Array.contains(CHILDREN_PROPERTIES, node.key.name);
};

/**
 * Whether a node is an object literal that a call takes as an argument.
 */
const isCallOptions = (node: ESTree.Node | null | undefined): boolean => {
  return node?.type === 'ObjectExpression' && node.parent?.type === 'CallExpression';
};

/**
 * Whether a spread element sits in an array literal that is the `view` or `children` property of the options object a
 * call takes (`SheetActions(h, { view: [...options.view, button] })`).
 */
const isChildrenArraySpread = (spread: ESTree.SpreadElement): boolean => {
  const array = spread.parent;

  if (array?.type !== 'ArrayExpression') {
    return false;
  }

  const property = array.parent;

  return isChildrenProperty(property) && isCallOptions(property.parent);
};

/**
 * Forbids spreading a wrapper's children option into `.children(...)` (`.children(...options.leading, words)`) or into
 * the `view` or `children` array of a call's options (`{ view: [...options.view, button] }`): `View.Children` is a
 * readonly array that `.children` takes whole, and a spread flattens it into a tuple that loses each child's
 * requirements. Pass the option as it is, `.children(options.leading, words)`; an element of a `View.Children` array
 * cannot be an array, so a component that joins a children option with its own child gives each a slot of its own
 * (`SheetActions(h, { primary: options.view, secondary: button })`).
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
      SpreadElement: (spread) => {
        if (isChildrenArraySpread(spread) && isOptionMember(spread.argument)) {
          context.report({
            messageId: 'spreadChildren',
            node: spread,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Forbid spreading a children option of a view function into `.children(...)` or into the `view` or `children` array of a call's options.",
    },
    messages: {
      spreadChildren:
        "Pass the children option whole, `.children(options.leading, words)`, instead of spreading it: a spread loses each child's requirements. Type the option as `C extends View.Children<Msg>`; for the `view` or `children` array of a component's options, give the component one slot per child (`SheetActions(h, { primary: options.view, secondary: button })`).",
    },
    type: 'suggestion',
  },
});
