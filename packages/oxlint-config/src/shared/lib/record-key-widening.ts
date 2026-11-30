import { Array, Option } from 'effect';
import type { Context, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { packageReferences, referencePath } from './references.ts';
import type { TypeEnvironment } from './type-environment.ts';
import { hasKnownEvidence } from './value-evidence.ts';
import { isBroadKeyType } from './widening-target.ts';

/**
 * The Effect `Record` functions that read a record by a key, whose first type argument is the key type the record is
 * read with. A function that does not read by a key (`Record.map`, `Record.filter`) takes its type arguments for other
 * purposes, and widens nothing by them.
 */
const KEYED_RECORD_FUNCTIONS = ['Record.get', 'Record.has', 'Record.modify', 'Record.pop', 'Record.remove', 'Record.replace'];

/**
 * The first type argument of a call, when it has one.
 */
const firstTypeArgument = (call: ESTree.CallExpression): Option.Option<ESTree.TSType> => {
  return Option.flatMap(Option.fromNullishOr(call.typeArguments), ({ params }) => {
    return Array.head(params);
  });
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
 * Whether a call reads a record by a key type that admits every key of a kind (`Record.get<string, V>(TABLE, key)`).
 */
const hasBroadKeyArgument = (call: ESTree.CallExpression, environment: TypeEnvironment): boolean => {
  return Option.exists(firstTypeArgument(call), (key) => {
    return isBroadKeyType(key, environment);
  });
};

/**
 * The path of the keyed Effect `Record` function a call widens by a broad key type argument, when its record argument is
 * a table of known keys; none for a call without a broad key type argument, a call of any other function and a record
 * built at runtime.
 */
const widenedRecordCall = (sourceCode: SourceCode, environment: TypeEnvironment, call: ESTree.CallExpression): Option.Option<string> => {
  if (!hasBroadKeyArgument(call, environment) || !hasKnownRecordArgument(sourceCode, call)) {
    return Option.none();
  }

  return Option.filter(referencePath(packageReferences(sourceCode, 'effect'), call.callee), (path) => {
    return Array.contains(KEYED_RECORD_FUNCTIONS, path);
  });
};

/**
 * Reports a keyed Effect `Record` function called with a broad key type argument on a table of known keys.
 */
export const checkRecordKeyWidening = (context: Context, environment: TypeEnvironment) => {
  return (call: ESTree.CallExpression) => {
    const callee = widenedRecordCall(context.sourceCode, environment, call);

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
