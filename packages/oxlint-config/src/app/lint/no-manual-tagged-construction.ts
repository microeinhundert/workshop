import { Array, Function, HashSet, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMatchPatternObject } from '../../shared/lib/effect/match-patterns.ts';
import { containsNode } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The functions whose last argument maps keys to other keys, so a `_tag` in it names a key, not a tag:
 * `Schema.encodeKeys({ _tag: 'type' })`, `Struct.renameKeys(input, { _tag: 'kind' })`.
 */
const KEY_MAPPING_FUNCTIONS = ['Schema.encodeKeys', 'Struct.renameKeys'];

/**
 * The Effect constructors whose options take the tag of the value they build as `_tag`, so writing it there is the
 * sanctioned way to build that value: `PlatformError.systemError({ _tag: 'NotFound', … })`.
 */
const TAG_OPTION_CONSTRUCTORS = ['PlatformError.systemError'];

/**
 * Node types of the values a `_tag` member holds that are not a tag: a nested structure
 * such as a JSON Schema's `properties: { _tag: { enum: […] } }`, or a function.
 */
const NON_TAG_VALUES = HashSet.make('ArrayExpression', 'ArrowFunctionExpression', 'FunctionExpression', 'ObjectExpression');

/**
 * The test of whether an object literal is the argument `argument` picks from a call to one of the given functions.
 */
const argumentOf = (functions: readonly string[], argument: (call: ESTree.CallExpression) => Option.Option<ESTree.Node>) => {
  /**
   * Whether the object literal is that argument.
   */
  const isArgument = (references: References, node: ESTree.ObjectExpression): boolean => {
    const { parent } = node;

    if (parent.type !== 'CallExpression') {
      return false;
    }

    return isReferenceTo(references, parent.callee, functions) && containsNode(argument(parent), node);
  };

  return isArgument;
};

/**
 * Whether an object literal is the key map passed to `Schema.encodeKeys` or `Struct.renameKeys`.
 */
const isKeyMapObject = argumentOf(KEY_MAPPING_FUNCTIONS, (call) => {
  return Array.last(call.arguments);
});

/**
 * Whether an object literal is the options of an Effect constructor that takes the tag as `_tag`.
 */
const isTagOptionsObject = argumentOf(TAG_OPTION_CONSTRUCTORS, (call) => {
  return Array.head(call.arguments);
});

/**
 * Whether an object member writes a `_tag`: a string or template literal (also wrapped in `as` or `satisfies`, as in
 * `_tag: 'Ready' as const`), or a tag that arrives through a variable or a member (`_tag: tag`, `{ _tag }`,
 * `_tag: Tags.ready`); a nested object, array or function under the key is no tag.
 */
const isTagProperty = (property: ESTree.ObjectPropertyKind): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (member) => {
      return Option.contains(staticKeyName(member), '_tag') && !HashSet.has(NON_TAG_VALUES, unwrapSyntax(member.value).type);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Requires the existing Effect constructor for a tagged value instead of a hand-written `_tag` object.
 * A pattern passed to `Match.when`, `Match.whenOr`, `Match.whenAnd` or `Match.not`, or nested in one,
 * describes a value rather than building one, so it may spell `_tag`; so may the key map of
 * `Schema.encodeKeys` or `Struct.renameKeys`, where `_tag` names a key to rename, and the options of
 * `PlatformError.systemError`, the Effect constructor that takes the tag of the system error it builds
 * as `_tag`. A tag passed through a variable (`_tag: tag`, `{ _tag }`) is as manual as a literal one.
 */
export const noManualTaggedConstruction = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ObjectExpression: (node) => {
        if (isMatchPatternObject(references, node) || isKeyMapObject(references, node) || isTagOptionsObject(references, node)) {
          return;
        }

        const tag = Array.findFirst(node.properties, isTagProperty);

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
      manualConstruction: 'Use the existing Schema tagged `.make`, tagged class/error constructor, or Data.taggedEnum variant constructor instead of writing a `_tag` object, whether the tag is a literal or arrives through a variable.',
    },
    type: 'problem',
  },
});
