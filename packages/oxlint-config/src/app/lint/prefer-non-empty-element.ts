import { Array, Function, HashMap, Match, Option, Tuple } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isReferenceTo, packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The element readers of `Array` that have a non-empty twin, with the twin's name.
 */
const NON_EMPTY_TWINS: HashMap.HashMap<string, string> = HashMap.make(Tuple.make('Array.head', 'Array.headNonEmpty'), Tuple.make('Array.last', 'Array.lastNonEmpty'));

/**
 * The reader of `Array` a node refers to (`Array.head`, `Array.last`)
 * with its twin, whatever name the program imports it under.
 */
const readerOf = (references: References, node: ESTree.Node | undefined): Option.Option<readonly [string, string]> => {
  return Option.flatMap(Option.fromUndefinedOr(node), (found) => {
    return Option.flatMap(referencePath(references, found), (path) => {
      return Option.map(HashMap.get(NON_EMPTY_TWINS, path), (twin) => {
        return Tuple.make(path, twin);
      });
    });
  });
};

/**
 * Whether a node is a call of `String.split`, data-first (`String.split(text, ',')`),
 * as a step (`String.split(',')`) or curried and applied (`String.split(',')(text)`).
 */
const isSplitCall = (references: References, node: ESTree.Node | undefined): boolean => {
  return Match.value(node).pipe(
    Match.when(
      {
        type: 'CallExpression',
      },
      ({ callee }) => {
        return isReferenceTo(references, callee, ['String.split']) || isSplitCall(references, callee);
      },
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The steps of a pipe, `pipe(value, …)`, `Function.pipe(value, …)` or `value.pipe(…)`, that read an element directly
 * after a `String.split(...)` value or step, with their twins.
 */
const pipedReaders = (references: References, node: ESTree.CallExpression): readonly (readonly [ESTree.Node, string, string])[] => {
  const piped = Option.match(pipeCall(references, node), {
    onNone: Function.constant([]),
    onSome: ({ steps, value }) => {
      return [value, ...steps];
    },
  });

  return Array.flatMap(piped, (step, index) => {
    const reader = Option.filter(readerOf(references, step), () => {
      return index > 0 && isSplitCall(references, piped[index - 1]);
    });

    return Option.match(reader, {
      onNone: Function.constant([]),
      onSome: ([name, twin]) => {
        return [Tuple.make(step, name, twin)];
      },
    });
  });
};

/**
 * The reads of a call that this rule rejects: the piped readers of a pipe, or
 * the call itself when it is a reader applied to a `String.split(...)` call.
 */
const rejectedReads = (references: References, node: ESTree.CallExpression): readonly (readonly [ESTree.Node, string, string])[] => {
  return Option.match(readerOf(references, node.callee), {
    onNone: () => {
      return pipedReaders(references, node);
    },
    onSome: ([name, twin]) => {
      if (!isSplitCall(references, node.arguments[0])) {
        return [];
      }

      return [Tuple.make(node, name, twin)];
    },
  });
};

/**
 * Rejects reading the first or last element of a `String.split` result with `Array.head` or `Array.last`: the split
 * returns a non-empty array, so the `Option` is always `Some` and its fallback is dead code. Write
 * `Array.headNonEmpty` or `Array.lastNonEmpty`, which return the element itself.
 */
export const preferNonEmptyElement = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        Array.forEach(rejectedReads(references, node), ([reported, reader, twin]) => {
          context.report({
            data: {
              reader,
              twin,
            },
            messageId: 'nonEmpty',
            node: reported,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow reading a `String.split` result with `Array.head` or `Array.last`, which return an `Option` for an array that is never empty.',
    },
    messages: {
      nonEmpty: '`String.split` returns a non-empty array; read it with `{{twin}}` instead of `{{reader}}`, which drops the dead `Option` fallback.',
    },
    type: 'suggestion',
  },
});
