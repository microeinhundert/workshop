import { Array, Boolean, Match, Option, pipe, type Predicate, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { pipeCall, type PipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticString } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * A method call, `owner.name(…)`.
 */
type MethodCall = ESTree.CallExpression & {
  readonly callee: ESTree.MemberExpression;
};

/**
 * An unescaped `(` that opens a capturing group: any group but `(?:`, `(?=`, `(?!`, `(?<=` and `(?<!` (a named group,
 * `(?<name>`, captures). A `(` inside a character class counts too, which only leaves such a split unreported.
 */
const CAPTURING_GROUP = /(?:^|[^\\])(?:\\\\)*\((?!\?(?:[:=!]|<[=!]))/u;

/**
 * Whether a separator splits exactly where `replaceAll` replaces: a non-empty string spelled statically,
 * or a regular expression literal without a capturing group. The empty string splits a text into its
 * characters, which a join puts the replacement only between, while `replaceAll('', replacement)` puts it
 * at both ends too; a capturing group keeps what it captures in the split's parts (`'a1b'.split(/(\d)/)`
 * is `['a', '1', 'b']`), which `replaceAll` drops; and a separator held in a variable may be either.
 */
const isPlainSeparator = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.when(
      {
        regex: {
          pattern: Match.string,
        },
        type: 'Literal',
      },
      ({ regex }) => {
        return !CAPTURING_GROUP.test(regex.pattern);
      },
    ),
    Match.orElse((separator) => {
      return Option.exists(staticString(separator), String.isNonEmpty);
    }),
  );
};

/**
 * Whether a replacement reads the same to a join and to `replaceAll`: a string spelled statically without a `$`, which
 * `replaceAll` expands (`$&`, `$1`, `$$`) and a join keeps; a replacement held in a variable may hold one.
 */
const isPlainReplacement = (node: ESTree.Node): boolean => {
  return Option.exists(staticString(node), (replacement) => {
    return !pipe(replacement, String.includes('$'));
  });
};

/**
 * Whether a node's last argument passes a test; false for a node that is no call.
 */
const hasLastArgument = (node: ESTree.Node, test: Predicate.Predicate<ESTree.Node>): node is ESTree.CallExpression => {
  return node.type === 'CallExpression' && Option.exists(Array.last(node.arguments), test);
};

/**
 * Whether a call is `String.split` of `effect` with the given
 * number of arguments, on a plain separator (its last argument).
 */
const isEffectSplit = (references: References, node: ESTree.Node, arity: number): boolean => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression' || call.arguments.length !== arity) {
    return false;
  }

  return isReferenceTo(references, call.callee, ['String.split']) && hasLastArgument(call, isPlainSeparator);
};

/**
 * Whether a call is `Array.join` of `effect` with the given number
 * of arguments, on a plain replacement (its last argument).
 */
const isEffectJoin = (references: References, node: ESTree.Node, arity: number): boolean => {
  if (node.type !== 'CallExpression' || node.arguments.length !== arity) {
    return false;
  }

  return isReferenceTo(references, node.callee, ['Array.join']) && hasLastArgument(node, isPlainReplacement);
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
 * Whether a call is the native `text.split(separator).join(replacement)`, on a plain separator and replacement.
 */
const isNativeSplitJoin = (call: ESTree.CallExpression): boolean => {
  if (!isMethodCall(call, 'join') || !hasLastArgument(call, isPlainReplacement)) {
    return false;
  }

  const split = unwrapSyntax(call.callee.object);

  return isMethodCall(split, 'split') && hasLastArgument(split, isPlainSeparator);
};

/**
 * Requires `String.replaceAll` of `effect` for a text whose every separator is replaced: a split piped straight into a
 * join (`pipe(text, String.split(separator), Array.join(replacement))`, `Array.join(String.split(text, separator),
 * replacement)` or the native `text.split(separator).join(replacement)`) builds a list only to glue it back together.
 * It reports only where the two agree, which the syntax shows: a separator that is a non-empty static string or a
 * regular expression literal without a capturing group, and a replacement that is a static string without a `$`.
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
