import { Array, Option } from 'effect';
import type { Context, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { listContainsNode, parentOfType } from './node-types.ts';
import { pipeCall } from './pipe-calls.ts';
import { packageReferences, referencePath, type References } from './references.ts';
import type { TypeEnvironment } from './type-environment.ts';
import { hasKnownEvidence } from './value-evidence.ts';
import { isBroadKeyType } from './widening-target.ts';

/**
 * The Effect `Record` functions that take a key and a first type argument that is the key type, every one of them, not
 * only the reads: a widened `Record.modify<string, V, V>(TABLE, key, f)` widens the table like a widened `Record.get`.
 * `KEYED_READERS` of `keyed-reads.ts` is the narrower list of functions that read a value by a key (it adds
 * `Struct.get`, `Predicate.hasProperty` and `Object.hasOwn`, which take no type argument that widens), because
 * `studio/prefer-lookup-table` asks for a `LookupTable` only for a table that is read: `modify`, `replace`, `remove` and
 * `pop` build a new record from the table, which a `LookupTable`, whose entries are fixed, does not do. A function that
 * does not take a key (`Record.map`, `Record.filter`) takes its type arguments for other purposes, and widens nothing by
 * them.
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
 * The first argument of a call, when it is an expression and not a spread.
 */
const firstExpression = (call: ESTree.CallExpression): Option.Option<ESTree.Expression> => {
  return Option.filter(Array.head(call.arguments), (argument): argument is ESTree.Expression => {
    return argument.type !== 'SpreadElement';
  });
};

/**
 * The table a keyed call is applied to when it is written data-last: the argument of the call that calls it
 * (`Record.get<string, V>(key)(TABLE)`) or the value of the `pipe` that has it as a step
 * (`pipe(TABLE, Record.get<string, V>(key))`); none for a call that is not applied that way.
 */
const appliedTable = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Expression> => {
  return Option.flatMap(parentOfType(call, 'CallExpression'), (parent) => {
    if (parent.callee === call) {
      return firstExpression(parent);
    }

    return pipeCall(references, parent).pipe(
      Option.filter(({ steps }) => {
        return listContainsNode(steps, call);
      }),
      Option.map(({ value }) => {
        return value;
      }),
    );
  });
};

/**
 * The table a keyed call reads, written data-last or data-first (`Record.get<string, V>(TABLE, key)`): the first
 * argument of a call that nothing applies.
 */
const tableOf = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Expression> => {
  return Option.orElse(appliedTable(references, call), () => {
    return firstExpression(call);
  });
};

/**
 * Whether the table a call reads is a table of known keys.
 */
const hasKnownRecordArgument = (sourceCode: SourceCode, call: ESTree.CallExpression): boolean => {
  return Option.exists(tableOf(packageReferences(sourceCode, 'effect'), call), (table) => {
    return hasKnownEvidence(sourceCode, table);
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
 * The path of the keyed Effect `Record` function a call widens by a broad key type argument, when the table it reads, as
 * its first argument or data-last, is a table of known keys; none for a call without a broad key type argument, a call of any other function and a record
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
