import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { containsNode, isNodeOfType } from '../../shared/lib/node-types.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The codecs and the transformation that read a number from text as `Number(text)` does.
 */
const NUMBER_COERCIONS = ['Schema.FiniteFromString', 'Schema.NumberFromString', 'SchemaTransformation.numberFromString'];

/**
 * The checks of a text that say which numbers it may spell.
 */
const TEXT_CHECKS = ['Schema.isPattern', 'Schema.isStringFinite'];

/**
 * Whether a schema checks its text: one of {@link TEXT_CHECKS} is read anywhere in it.
 */
const checksText = (references: References, schema: ESTree.Node): boolean => {
  return holdsNode(schema, references.sourceCode.visitorKeys, (candidate) => {
    return isReferenceTo(references, candidate, TEXT_CHECKS);
  });
};

/**
 * Whether a coercion decodes checked text: it is in a step of a pipe that starts from a schema with a check of its
 * text, `Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(…, numberFromString))`.
 */
const readsCheckedText = (references: References, coercion: ESTree.Node): boolean => {
  const enclosing = ancestorsBelowProgram(coercion);

  return pipe(
    enclosing,
    Array.filter(isNodeOfType('CallExpression')),
    Array.some((call) => {
      return Option.exists(pipeCall(references, call), ({ value }) => {
        const isInValue = Array.some([coercion, ...enclosing], (node) => {
          return containsNode(Option.some<ESTree.Node>(value), node);
        });

        return !isInValue && checksText(references, value);
      });
    }),
  );
};

/**
 * Bans reading a number from text with `Schema.FiniteFromString`, `Schema.NumberFromString` or
 * `SchemaTransformation.numberFromString` where nothing checks the text first: they decode as `Number(text)` does, so
 * blank text is 0, `0x10` is 16 and `1.` is 1, and a check of the number comes too late to see it. The text is checked
 * by `Schema.isStringFinite` or a `Schema.isPattern` of the schema the pipe starts from; whether a pattern leaves the
 * wrong forms out is not read. A number inside other text is a `Schema.Finite` or `Schema.Int` part of a
 * `Schema.TemplateLiteralParser`, which checks its text itself.
 */
export const noUncheckedNumberText = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      MemberExpression: (node) => {
        const coercion = Option.filter(referencePath(references, node), (path) => {
          return Array.contains(NUMBER_COERCIONS, path);
        });

        if (Option.isNone(coercion) || readsCheckedText(references, node)) {
          return;
        }

        context.report({
          data: {
            coercion: coercion.value,
          },
          messageId: 'uncheckedText',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow reading a number from text as Number(text) does without a check of the text first.',
    },
    messages: {
      uncheckedText:
        '`{{coercion}}` reads its text as `Number(text)` does: blank text is 0 and `0x10` is 16. Check the text first: `Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString))`, with `Schema.isPattern(…)` for a narrower form, such as digits alone.',
    },
    type: 'problem',
  },
});
