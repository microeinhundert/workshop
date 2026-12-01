import { Array, Boolean, Function, Match, Option } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { isNodeOfType, parentOfType } from './node-types.ts';
import { pipeCall } from './pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from './references.ts';
import { staticKeyName, staticString } from './static-name.ts';

/**
 * The functions that read a value by a key: Effect's `Record` lookups, `Struct.get`, `Predicate.hasProperty` and the
 * native own-property test. Each takes the key as an argument, data-first (`Record.get(table, key)`) or data-last
 * (`Record.get(key)(table)`, `pipe(table, Record.get(key))`). It lists reads only: `KEYED_RECORD_FUNCTIONS` of
 * `record-key-widening.ts` also lists `Record.modify`, `Record.pop`, `Record.remove` and `Record.replace`, which widen a
 * table by their type arguments but build a new record from it instead of reading a value out of it.
 */
const KEYED_READERS = ['Object.hasOwn', 'Predicate.hasProperty', 'Record.get', 'Record.has', 'Struct.get'];

/**
 * The functions that list the keys, values or entries of an object, which a table is read through when it is iterated
 * and not read by key.
 */
const ITERATORS = ['Object.entries', 'Object.keys', 'Object.values', 'Record.keys', 'Record.toEntries', 'Record.values', 'Struct.keys'];

/**
 * Whether a node is a call of a keyed reader.
 */
const isKeyedReaderCall = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isReferenceTo(references, node.callee, KEYED_READERS);
};

/**
 * Whether a member access is written to: assigned, updated or deleted (`seen[key] = true`, `counts[key]++`,
 * `delete seen[key]`).
 */
const isWriteTarget = (member: ESTree.MemberExpression): boolean => {
  return Match.value(member.parent).pipe(
    Match.withReturnType<boolean>(),
    Match.discriminator('type')('AssignmentExpression', ({ left }) => {
      return left === member;
    }),
    Match.discriminator('type')('UpdateExpression', Function.constTrue),
    Match.discriminator('type')('UnaryExpression', ({ operator }) => {
      return operator === 'delete';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a use of a value is a computed member read with a key that is not a literal: `TABLE[key]`. A write
 * (`seen[key] = true`) is not a read: a frozen table would throw there.
 */
const isComputedRead = (use: ESTree.Node): boolean => {
  const { parent } = use;

  if (parent?.type !== 'MemberExpression' || parent.object !== use) {
    return false;
  }

  if (!parent.computed || isWriteTarget(parent)) {
    return false;
  }

  return Option.isNone(memberName(parent));
};

/**
 * Whether an expression is not a literal key: neither a literal nor an expression-free template literal.
 */
const isDynamicKey = (key: ESTree.Node): boolean => {
  return key.type !== 'Literal' && Option.isNone(staticString(key));
};

/**
 * Whether a use of a value is the right side of an `in` test whose left side is not a literal: `key in TABLE`.
 */
const isInTest = (use: ESTree.Node): boolean => {
  return Match.value(use.parent).pipe(
    Match.when(
      {
        operator: 'in',
        type: 'BinaryExpression',
      },
      ({ left, right }) => {
        return right === use && isDynamicKey(left);
      },
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The pattern a value is destructured by: the `{ [key]: value }` of `const { [key]: value } = TABLE` or of an
 * assignment.
 */
const destructuringPattern = (use: ESTree.Node): Option.Option<ESTree.Node> => {
  return Match.value(use.parent).pipe(
    Match.withReturnType<Option.Option<ESTree.Node>>(),
    Match.discriminator('type')('VariableDeclarator', ({ id, init }) => {
      return Option.liftPredicate(id, () => {
        return init === use;
      });
    }),
    Match.discriminator('type')('AssignmentExpression', ({ left, right }) => {
      return Option.liftPredicate(left, () => {
        return right === use;
      });
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * Whether a pattern destructures a property by a key that is not a literal.
 */
const hasComputedKey = (pattern: ESTree.Node): boolean => {
  return Option.exists(Option.liftPredicate(pattern, isNodeOfType('ObjectPattern')), ({ properties }) => {
    const entries: readonly ESTree.Node[] = properties;

    return Array.some(entries, (property) => {
      return property.type === 'Property' && Option.isNone(staticKeyName(property));
    });
  });
};

/**
 * Whether a use of a value is destructured by a key that is not a literal: `const { [key]: value } = TABLE`.
 */
const isComputedDestructuring = (use: ESTree.Node): boolean => {
  return Option.exists(destructuringPattern(use), hasComputedKey);
};

/**
 * Whether a callee is a keyed reader (`Record.get(table, key)`) or a call of one that returns the function to apply to
 * the value (`Record.get(key)(table)`).
 */
const isReaderCallee = (references: References, callee: ESTree.Node): boolean => {
  return isReferenceTo(references, callee, KEYED_READERS) || isKeyedReaderCall(references, callee);
};

/**
 * Whether a use of a value is the first argument of a keyed reader: `Record.get(TABLE, key)`, `Record.get(key)(TABLE)`.
 */
const isReaderCallArgument = (references: References, call: ESTree.CallExpression, use: ESTree.Node): boolean => {
  return call.arguments[0] === use && isReaderCallee(references, call.callee);
};

/**
 * Whether a use of a value is the value a `pipe` passes to one of its steps that is a keyed reader call:
 * `pipe(TABLE, Record.get(key))`.
 */
const isPipedToReader = (references: References, call: ESTree.CallExpression, use: ESTree.Node): boolean => {
  return pipeCall(references, call).pipe(
    Option.filter(({ value }) => {
      return value === use;
    }),
    Option.exists(({ steps }) => {
      return Array.some(steps, (step) => {
        return isKeyedReaderCall(references, step);
      });
    }),
  );
};

/**
 * Whether a use of a value is the argument of a keyed reader, directly or through a `pipe`.
 */
const isKeyedReaderArgument = (references: References, use: ESTree.Node): boolean => {
  return Option.exists(parentOfType(use, 'CallExpression'), (call) => {
    return isReaderCallArgument(references, call, use) || isPipedToReader(references, call, use);
  });
};

/**
 * Whether a use of a value is the value a `pipe` passes to one of the iterators.
 */
const isPipedToIterator = (references: References, call: ESTree.CallExpression, use: ESTree.Node): boolean => {
  return Option.exists(pipeCall(references, call), ({ steps, value }) => {
    if (value !== use) {
      return false;
    }

    return Array.some(steps, (step) => {
      return isReferenceTo(references, step, ITERATORS);
    });
  });
};

/**
 * Whether a use of a value is listed: the argument of an iterator (`Record.toEntries(TABLE)`, `Object.keys(TABLE)`) or
 * the value a `pipe` passes to one (`pipe(TABLE, Record.keys)`).
 */
const isListed = (references: References, use: ESTree.Node): boolean => {
  return Option.exists(parentOfType(use, 'CallExpression'), (call) => {
    if (call.arguments[0] === use && isReferenceTo(references, call.callee, ITERATORS)) {
      return true;
    }

    return isPipedToIterator(references, call, use);
  });
};

/**
 * Whether a use of a value reads it by a key that is not a literal: a computed member (`TABLE[key]`), a keyed reader
 * (`Record.get(TABLE, key)`, `pipe(TABLE, Record.get(key))`), an `in` test (`key in TABLE`) or a computed destructuring
 * (`const { [key]: value } = TABLE`).
 */
export const isKeyedUse = (sourceCode: SourceCode, use: ESTree.Node): boolean => {
  const references = packageAndGlobalReferences(sourceCode, 'effect');

  return Boolean.some([isComputedRead(use), isInTest(use), isComputedDestructuring(use), isKeyedReaderArgument(references, use)]);
};

/**
 * Whether a use of a value lists it: the argument of `Record.toEntries`, `Record.keys`, `Record.values`, `Struct.keys`,
 * `Object.keys`, `Object.values` or `Object.entries`, or the value a `pipe` passes to one.
 */
export const isListedUse = (sourceCode: SourceCode, use: ESTree.Node): boolean => {
  return isListed(packageAndGlobalReferences(sourceCode, 'effect'), use);
};
