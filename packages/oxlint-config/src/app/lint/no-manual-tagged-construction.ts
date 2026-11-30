import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { isMatchPatternObject, isStaticStringValue } from '../../shared/lib/tagged-values.ts';

/**
 * The functions whose last argument maps keys to other keys, so a `_tag` in it names a key, not a tag:
 * `Schema.encodeKeys({ _tag: 'type' })`, `Struct.renameKeys(input, { _tag: 'kind' })`.
 */
const KEY_MAPPING_FUNCTIONS = ['Schema.encodeKeys', 'Struct.renameKeys'];

/**
 * Whether an object literal is the key map passed to `Schema.encodeKeys` or `Struct.renameKeys`.
 */
const isKeyMapObject = (references: References, node: ESTree.ObjectExpression): boolean => {
  const { parent } = node;

  if (parent.type !== 'CallExpression') {
    return false;
  }

  return isReferenceTo(references, parent.callee, KEY_MAPPING_FUNCTIONS) && Option.contains(Array.last(parent.arguments), node);
};

/**
 * Whether an object member writes a static string `_tag`: a string or template literal, also wrapped in `as` or
 * `satisfies` (`_tag: 'Ready' as const`).
 */
const isLiteralTagProperty = (property: ESTree.ObjectPropertyKind): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (member) => {
      return Option.contains(staticKeyName(member), '_tag') && isStaticStringValue(member.value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Requires the existing Effect constructor for a tagged value instead of a hand-written `_tag` object. A pattern passed
 * to `Match.when`, `Match.whenOr`, `Match.whenAnd` or `Match.not`, or nested in one, describes a value rather than
 * building one, so it may spell `_tag`; so may the key map of `Schema.encodeKeys` or `Struct.renameKeys`, where `_tag`
 * names a key to rename.
 */
export const noManualTaggedConstruction = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ObjectExpression: (node) => {
        if (isMatchPatternObject(references, node) || isKeyMapObject(references, node)) {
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
