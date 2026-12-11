import { Array, Boolean, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { pipeCall, type PipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * A method call, `owner.name(…)`.
 */
type MethodCall = ESTree.CallExpression & {
  readonly callee: ESTree.MemberExpression;
};

/**
 * Whether a separator is the empty string, which splits a text into its characters: joining those puts the
 * replacement between them, while `replaceAll('', replacement)` puts it at both ends too.
 */
const isEmptyText = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.when(
      {
        type: 'Literal',
        value: '',
      },
      Function.constTrue,
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a call is `String.split` of `effect` with the given number of arguments, on a separator other than the empty
 * string (its last argument).
 */
const isEffectSplit = (references: References, node: ESTree.Node, arity: number): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression' || call.arguments.length !== arity) {
    return false;
  }

  return isReferenceTo(references, call.callee, ['String.split']) && !Option.exists(Array.last(call.arguments), isEmptyText);
};

/**
 * Whether a call is `Array.join` of `effect` with the given number of arguments.
 */
const isEffectJoin = (references: References, node: ESTree.Node, arity: number): boolean => {
  if (node.type !== 'CallExpression') {
    return false;
  }

  return node.arguments.length === arity && isReferenceTo(references, node.callee, ['Array.join']);
};

/**
 * Whether a `pipe` call starts from a data-first split and joins it in its first step:
 * `pipe(String.split(text, separator), Array.join(replacement))`.
 */
const joinsPipedSplit = (references: References, { steps, value }: PipeCall): boolean => {
  if (!isEffectSplit(references, value, 2)) {
    return false;
  }

  return Option.exists(Array.head(steps), (step) => {
    return isEffectJoin(references, step, 1);
  });
};

/**
 * Whether the steps of a `pipe` call hold a split followed straight by a join:
 * `pipe(text, String.split(separator), Array.join(replacement))`.
 */
const splitsIntoJoinStep = (references: References, { steps }: PipeCall): boolean => {
  return pipe(
    Array.zip(steps, Array.drop(steps, 1)),
    Array.some(([split, join]) => {
      return isEffectSplit(references, split, 1) && isEffectJoin(references, join, 1);
    }),
  );
};

/**
 * Whether a call pipes a split straight into a join, from a data-first split or between its steps.
 */
const pipesSplitIntoJoin = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, call), (piped) => {
    return joinsPipedSplit(references, piped) || splitsIntoJoinStep(references, piped);
  });
};

/**
 * Whether a call is `Array.join(String.split(text, separator), replacement)`, both data-first.
 */
const joinsDataFirstSplit = (references: References, call: ESTree.CallExpression): boolean => {
  if (!isEffectJoin(references, call, 2)) {
    return false;
  }

  return Option.exists(Array.head(call.arguments), (text) => {
    return isEffectSplit(references, text, 2);
  });
};

/**
 * Whether a node is a call of the method `name` with exactly one argument.
 */
const isMethodCall = (node: ESTree.Node, name: string): node is MethodCall => {
  if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') {
    return false;
  }

  return isMemberNamed(node.callee, name) && node.arguments.length === 1;
};

/**
 * Whether a call is the native `text.split(separator).join(replacement)`, on a separator other than the empty string.
 */
const isNativeSplitJoin = (call: ESTree.CallExpression): boolean => {
  if (!isMethodCall(call, 'join')) {
    return false;
  }

  const split = unwrapSyntax(call.callee.object);

  return isMethodCall(split, 'split') && !Option.exists(Array.head(split.arguments), isEmptyText);
};

/**
 * Requires `String.replaceAll` of `effect` for a text whose every separator is replaced: a split piped straight into a
 * join (`pipe(text, String.split(separator), Array.join(replacement))`, `Array.join(String.split(text, separator),
 * replacement)` or the native `text.split(separator).join(replacement)`) builds a list only to glue it back together.
 * A split on the empty string is left alone, since joining characters puts the replacement only between them.
 */
export const preferStringReplaceAll = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const splitsIntoJoin = Boolean.some([pipesSplitIntoJoin(references, node), joinsDataFirstSplit(references, node), isNativeSplitJoin(node)]);

        if (!splitsIntoJoin) {
          return;
        }

        context.report({
          messageId: 'stringReplaceAll',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `String.replaceAll` from `effect` for a split piped straight into a join.',
    },
    messages: {
      stringReplaceAll: 'This splits a text only to join it again. Write `pipe(text, String.replaceAll(separator, replacement))` with `String` from `effect` (a regular expression separator takes the `g` flag).',
    },
    type: 'suggestion',
  },
});
