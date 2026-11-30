import { Array, Option, Predicate, String } from 'effect';
import type { Context, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { packageReferences, referencePath } from './references.ts';
import { hasKnownEvidence } from './value-evidence.ts';

/**
 * Whether a call has type arguments.
 */
const hasTypeArguments = (call: ESTree.CallExpression): boolean => {
  return Predicate.isNotNullish(call.typeArguments) && Array.isReadonlyArrayNonEmpty(call.typeArguments.params);
};

/**
 * Whether the first argument of a call is a table of known keys.
 */
const hasKnownRecordArgument = (sourceCode: SourceCode, call: ESTree.CallExpression): boolean => {
  return Option.exists(Array.head(call.arguments), (record) => {
    return record.type !== 'SpreadElement' && hasKnownEvidence(sourceCode, record);
  });
};

/**
 * The path of the Effect `Record` function a call widens by explicit type arguments (`Record.get<string, V>(TABLE, key)`),
 * when its record argument is a table of known keys; none for a call without type arguments, a call of any other function
 * and a record built at runtime.
 */
const widenedRecordCall = (sourceCode: SourceCode, call: ESTree.CallExpression): Option.Option<string> => {
  if (!hasTypeArguments(call) || !hasKnownRecordArgument(sourceCode, call)) {
    return Option.none();
  }

  return Option.filter(referencePath(packageReferences(sourceCode, 'effect'), call.callee), String.startsWith('Record.'));
};

/**
 * Reports an Effect `Record` function called with explicit type arguments on a table of known keys.
 */
export const checkRecordTypeArguments = (context: Context) => {
  return (call: ESTree.CallExpression) => {
    const callee = widenedRecordCall(context.sourceCode, call);

    if (Option.isNone(callee)) {
      return;
    }

    context.report({
      data: {
        callee: callee.value,
      },
      messageId: 'recordWidening',
      node: call,
    });
  };
};
