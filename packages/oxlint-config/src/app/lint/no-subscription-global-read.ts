import { Array, Boolean, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { EFFECT_UI } from '../../shared/lib/effect-ui/component-constructions.ts';
import { type IdentifierNode, isNodeOfType, listContainsNode, parentOfType } from '../../shared/lib/node-types.ts';
import { globalReferences, isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';

/**
 * The globals a Subscription's source reads the environment through.
 */
const GLOBALS = ['Date', 'Intl', 'globalThis', 'navigator', 'window'];

/**
 * Whether an identifier only names a property (`clock.Date`, `{ Date: 1 }`), which reads no global.
 */
const isPropertyName = (node: IdentifierNode): boolean => {
  return Boolean.some([
    Option.exists(parentOfType(node, 'MemberExpression'), (member) => {
      return member.property === node && !member.computed;
    }),
    Option.exists(parentOfType(node, 'Property'), (property) => {
      if (property.computed || property.shorthand) {
        return false;
      }

      return property.key === node;
    }),
  ]);
};

/**
 * Whether a call is `Subscription.make` and the child is one of the arguments after its name: the source.
 */
const isSourceOf = (references: References, parent: ESTree.Node, child: ESTree.Node): boolean => {
  if (!isNodeOfType('CallExpression')(parent) || !isReferenceTo(references, parent.callee, ['Subscription.make'])) {
    return false;
  }

  return listContainsNode(Array.drop(parent.arguments, 1), child);
};

/**
 * Whether a node sits in the source of a `Subscription.make` call.
 */
const isInSource = (references: References, node: ESTree.Node): boolean => {
  return Option.exists(Option.fromNullishOr(node.parent), (parent) => {
    return isSourceOf(references, parent, node) || isInSource(references, parent);
  });
};

/**
 * Rejects a Subscription's source that reads the environment from a global instead of a service: the zone of
 * `DateTime.zoneMakeLocal`, `Intl`, `Date`, `window`, `navigator` or `globalThis`. A source runs in the browser only,
 * and a global it reads cannot be replaced in a test; the service (`DateTime.CurrentTimeZone`, `Clock`) can.
 */
export const noSubscriptionGlobalRead = defineRule({
  create: (context) => {
    const ui = packageReferences(context.sourceCode, EFFECT_UI);
    const effect = packageReferences(context.sourceCode, 'effect');
    const globals = globalReferences(context.sourceCode);

    return {
      Identifier: (node) => {
        if (!isPropertyName(node) && isReferenceTo(globals, node, GLOBALS) && isInSource(ui, node)) {
          context.report({
            messageId: 'globalRead',
            node,
          });
        }
      },
      MemberExpression: (node) => {
        if (isReferenceTo(effect, node, ['DateTime.zoneMakeLocal']) && isInSource(ui, node)) {
          context.report({
            messageId: 'globalRead',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Disallow a Subscription's source reading `DateTime.zoneMakeLocal`, `Intl`, `Date`, `window`, `navigator` or `globalThis`.",
    },
    messages: {
      globalRead: "A Subscription's source and deps read the environment through a service, not a global: take the zone from `DateTime.CurrentTimeZone` and the time from `Clock`, so that a test can replace them.",
    },
    type: 'problem',
  },
});
