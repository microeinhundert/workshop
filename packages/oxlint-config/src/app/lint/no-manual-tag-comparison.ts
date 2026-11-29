import { Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { isInsideBroadEffectHandler, tagMemberFromComparison, tagMemberOf } from '../../shared/lib/tagged-values.ts';

/**
 * Requires `Match` or `Predicate` helpers instead of branching on `_tag` by hand.
 * Comparisons inside broad Effect catch handlers are left to `no-manual-effect-error-tag`.
 */
export const noManualTagComparison = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      BinaryExpression: (node) => {
        if (Option.isNone(tagMemberFromComparison(node)) || isInsideBroadEffectHandler(references, node)) {
          return;
        }

        context.report({
          messageId: 'manualComparison',
          node,
        });
      },
      SwitchStatement: (node) => {
        if (Option.isNone(tagMemberOf(node.discriminant)) || isInsideBroadEffectHandler(references, node)) {
          return;
        }

        context.report({
          messageId: 'manualSwitch',
          node,
        });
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
