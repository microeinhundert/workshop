import { Array, Option } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageReferences } from './references.ts';
import { unwrapTypedExpression } from './typed-wrappers.ts';

/**
 * Whether an argument can be a tuple of literals that `Schema.Literals` accepts: an array literal, or a property read,
 * whose declared type (`StudioFailureSchema.discriminants`, `Schema.Literals(…).literals`) may be a tuple. A call
 * (`Struct.keys(TABLE)`) or a name may return or hold a widened array; the rule asks for the literals inline rather than
 * follow it to a tuple (`Tuple.make(…)`).
 */
const isTupleSource = (argument: ESTree.Node): boolean => {
  const unwrapped = unwrapTypedExpression(argument);

  return unwrapped.type === 'ArrayExpression' || unwrapped.type === 'MemberExpression';
};

/**
 * Reports a `Schema.Literals` call whose argument is a call or a name, which may be a widened array.
 */
export const checkLiteralsArgument = (context: Context) => {
  return (call: ESTree.CallExpression) => {
    if (!isReferenceTo(packageReferences(context.sourceCode, 'effect'), call.callee, ['Schema.Literals'])) {
      return;
    }

    const argument = Array.head(call.arguments);

    if (Option.isNone(argument) || isTupleSource(argument.value)) {
      return;
    }

    context.report({
      messageId: 'literalsWidening',
      node: argument.value,
    });
  };
};
