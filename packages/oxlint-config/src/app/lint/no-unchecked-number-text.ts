import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isTextUnchecked } from '../../shared/lib/effect/checked-text.ts';
import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType, listContainsNode } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The codecs and the transformation that read a number from text as `Number(text)` does.
 */
const NUMBER_COERCIONS = ['Schema.FiniteFromString', 'Schema.NumberFromString', 'SchemaTransformation.numberFromString'];

/**
 * Whether a node is, or is inside, another one.
 */
const isWithin = (outer: ESTree.Node, node: ESTree.Node): boolean => {
  return listContainsNode([node, ...ancestorsBelowProgram(node)], outer);
};

/**
 * The schema that `Schema.encodeTo(text, …)` puts on the encoding side, whose text the steps before it read.
 */
const encodingSide = (references: References, step: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(step, isNodeOfType('CallExpression')),
    Option.filter(({ callee }) => {
      return isReferenceTo(references, callee, ['Schema.encodeTo']);
    }),
    Option.flatMap((call) => {
      return Array.head(call.arguments);
    }),
  );
};

/**
 * Whether one of the steps that follow a coercion encodes it to text the file does not show to be unchecked:
 * `Schema.FiniteFromString.pipe(Schema.encodeTo(text))`.
 */
const isEncodedToCheckedText = (references: References, steps: readonly ESTree.Node[]): boolean => {
  return Array.some(steps, (step) => {
    return Option.exists(encodingSide(references, step), (text) => {
      return !isTextUnchecked(references, text, []);
    });
  });
};

/**
 * Whether a pipe hands a coercion, which one of its steps holds, text the file does not show to be unchecked: the value
 * the pipe starts from, as the steps before that one leave it.
 */
const isHandedCheckedText = (references: References, coercion: ESTree.Node) => {
  return (call: ESTree.CallExpression): boolean => {
    return Option.exists(pipeCall(references, call), ({ steps, value }) => {
      if (isWithin(value, coercion)) {
        return isEncodedToCheckedText(references, steps);
      }

      const before = Array.takeWhile(steps, (step) => {
        return !isWithin(step, coercion);
      });

      return !isTextUnchecked(references, value, before);
    });
  };
};

/**
 * Whether a coercion decodes checked text. In `Schema.encodeTo(text, numberFromString)` that is the text it is given
 * there, or none where it is the encoding side itself; elsewhere it is that of the schema a pipe starts from,
 * `Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(…, numberFromString))`. A key of a struct reads
 * text of its own, so the pipes around the struct say nothing of it.
 */
const readsCheckedText = (references: References, coercion: ESTree.Node): boolean => {
  const calls = pipe(
    ancestorsBelowProgram(coercion),
    Array.takeWhile((ancestor) => {
      return ancestor.type !== 'ObjectExpression';
    }),
    Array.filter(isNodeOfType('CallExpression')),
  );

  /**
   * The encoding side that the innermost `Schema.encodeTo` around the coercion names.
   */
  const text = Array.findFirst(calls, (call) => {
    return encodingSide(references, call);
  });

  return Option.match(text, {
    onNone: () => {
      return Array.some(calls, isHandedCheckedText(references, coercion));
    },
    onSome: (side) => {
      return !isWithin(side, coercion) && !isTextUnchecked(references, side, []);
    },
  });
};

/**
 * Bans reading a number from text with `Schema.FiniteFromString`, `Schema.NumberFromString` or
 * `SchemaTransformation.numberFromString` where nothing checks the text first: they decode as `Number(text)` does, so
 * blank text is 0, `0x10` is 16 and `1.` is 1, and a check of the number comes too late to see it. The text is checked
 * by `Schema.isStringFinite` or a `Schema.isPattern` of the schema the pipe starts from, of a step before the coercion
 * or of the text `Schema.encodeTo` names, a `const` of the file followed; whether a pattern leaves the wrong forms out
 * is not read, and a schema of another module is taken to check its text. A number inside other text is a
 * `Schema.Finite` or `Schema.Int` part of a `Schema.TemplateLiteralParser`, which checks its text itself.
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
