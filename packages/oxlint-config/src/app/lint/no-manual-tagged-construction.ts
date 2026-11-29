import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { isMatchPatternObject, isStringLiteral } from '../../shared/lib/tagged-values.ts';

/**
 * Whether an object member writes a string literal `_tag`.
 */
const isLiteralTagProperty = (property: ESTree.ObjectPropertyKind): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (member) => {
      return Option.contains(staticKeyName(member), '_tag') && isStringLiteral(member.value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Requires the existing Effect constructor for a tagged value instead of a hand-written `_tag` object.
 */
export const noManualTaggedConstruction = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ObjectExpression: (node) => {
        if (isMatchPatternObject(references, node)) {
          return;
        }

        const tag = Array.findFirst(node.properties, isLiteralTagProperty);

        if (Option.isNone(tag)) {
          return;
        }

        context.report({
          messageId: 'manualConstruction',
          node: tag.value,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Construct tagged values with their existing Effect constructor instead of writing `_tag` manually.',
    },
    messages: {
      manualConstruction: 'Use the existing Schema tagged `.make`, tagged class/error constructor, or Data.taggedEnum variant constructor instead of writing a literal `_tag` object.',
    },
    type: 'problem',
  },
});
