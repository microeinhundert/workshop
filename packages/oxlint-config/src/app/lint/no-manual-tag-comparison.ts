import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { comparedOperand, isInsideBroadEffectHandler, isStaticStringValue, isTagRead, unwrapRead } from '../../shared/lib/tagged-values.ts';

/**
 * Whether an element of an array literal is a static string, not a hole or a spread.
 */
const isStaticStringElement = (element: ESTree.ArrayExpression['elements'][number]): boolean => {
  return Predicate.isNotNull(element) && isStaticStringValue(element);
};

/**
 * Whether a node is a written-out, non-empty list of static strings: `['Ready', 'Done']`, also `as const`.
 */
const isStaticStringList = (node: ESTree.Node): boolean => {
  return Match.value(unwrapRead(node)).pipe(
    Match.discriminator('type')('ArrayExpression', ({ elements }) => {
      return Array.isReadonlyArrayNonEmpty(elements) && Array.every(elements, isStaticStringElement);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The list a call tests for membership with `includes` (`list.includes(value)`), or none.
 */
const includesList = (call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(unwrapRead(call.callee), isNodeOfType('MemberExpression')),
    Option.filter((callee) => {
      return isMemberNamed(callee, 'includes');
    }),
    Option.map((callee) => {
      return callee.object;
    }),
  );
};

/**
 * Whether a call tests a `_tag` read for membership in a written-out list of static strings:
 * `['Ready', 'Done'].includes(value._tag)`.
 */
const isTagListMembership = (sourceCode: SourceCode, call: ESTree.CallExpression): boolean => {
  const readsTag = Option.exists(Array.head(call.arguments), (argument) => {
    return isTagRead(sourceCode, argument);
  });

  return readsTag && Option.exists(includesList(call), isStaticStringList);
};

/**
 * Whether an equality comparison tests a `_tag` read against a static string.
 */
const isTagComparison = (sourceCode: SourceCode, node: ESTree.BinaryExpression): boolean => {
  return Option.exists(comparedOperand(node), (operand) => {
    return isTagRead(sourceCode, operand);
  });
};

/**
 * Requires `Match` or `Predicate` helpers instead of branching on `_tag` by hand: comparing a `_tag` read (a member,
 * also through `as`, `satisfies` or `!`, or a destructured `_tag`) with a static string, switching on one, or testing
 * it against a written-out list (`['Ready', 'Done'].includes(value._tag)`). Comparisons inside broad Effect catch
 * handlers are left to `no-manual-effect-error-tag`.
 */
export const noManualTagComparison = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports a manual branch on `_tag`, unless a broad Effect catch handler holds it.
     */
    const report = (node: ESTree.Node, messageId: 'manualComparison' | 'manualSwitch') => {
      if (isInsideBroadEffectHandler(references, node)) {
        return;
      }

      context.report({
        messageId,
        node,
      });
    };

    return {
      BinaryExpression: (node) => {
        if (isTagComparison(context.sourceCode, node)) {
          report(node, 'manualComparison');
        }
      },
      CallExpression: (node) => {
        if (isTagListMembership(context.sourceCode, node)) {
          report(node, 'manualComparison');
        }
      },
      SwitchStatement: (node) => {
        if (isTagRead(context.sourceCode, node.discriminant)) {
          report(node, 'manualSwitch');
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Use Effect Match or Predicate helpers instead of manually branching on `_tag`.',
    },
    messages: {
      manualComparison: 'Use Match.tag/Match.tags for tagged-value branching, or Predicate.isTagged for a simple reusable predicate.',
      manualSwitch: 'Use Match.value(value).pipe(Match.tag/Match.tags/Match.tagsExhaustive) or the tagged enum `$match` helper instead of switching on `_tag`.',
    },
    type: 'problem',
  },
});
