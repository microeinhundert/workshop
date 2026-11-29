import { Array, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type Reference, type SourceCode, type Variable } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { isReferenceTo, packageAndGlobalReferences, packageReferences } from '../../shared/lib/references.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * The functions that read a table by a key it is passed as the first argument: Effect's `Record` lookups and the
 * native own-property test.
 */
const KEYED_READERS = ['Record.get', 'Record.has', 'Object.hasOwn'];

/**
 * Whether an expression is an object literal, bare or under `as const`, `satisfies` and other type wrappers.
 */
const isObjectLiteral = (expression: ESTree.Expression): boolean => {
  return unwrapTypedExpression(expression).type === 'ObjectExpression';
};

/**
 * Whether a use of a table is a computed member access with a key that is not a literal: `TABLE[key]`.
 */
const isComputedRead = (use: ESTree.Node): boolean => {
  const { parent } = use;

  if (parent?.type !== 'MemberExpression' || parent.object !== use) {
    return false;
  }

  return parent.computed && Option.isNone(memberName(parent));
};

/**
 * Whether a use of a table is its first argument to a keyed reader: `Record.get(TABLE, key)`.
 */
const isKeyedReaderArgument = (sourceCode: SourceCode, use: ESTree.Node): boolean => {
  const { parent } = use;

  if (parent?.type !== 'CallExpression' || parent.arguments[0] !== use) {
    return false;
  }

  return isReferenceTo(packageAndGlobalReferences(sourceCode, 'effect'), parent.callee, KEYED_READERS);
};

/**
 * Whether a use of a table is the right side of an `in` test: `key in TABLE`.
 */
const isInTest = (use: ESTree.Node): boolean => {
  return Match.value(use.parent).pipe(
    Match.when(
      {
        operator: 'in',
        type: 'BinaryExpression',
      },
      ({ right }) => {
        return right === use;
      },
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a reference reads a table by a key that is not a literal, in any of the three forms.
 */
const isKeyedRead = (sourceCode: SourceCode, reference: Reference): boolean => {
  const use = reference.identifier;

  return Array.some([isComputedRead(use), isKeyedReaderArgument(sourceCode, use), isInTest(use)], Predicate.isTruthy);
};

/**
 * Whether a variable is read by a key that is not a literal.
 */
const isKeyedTable = (sourceCode: SourceCode, variable: Variable): boolean => {
  return Array.some(variable.references, (reference) => {
    return isKeyedRead(sourceCode, reference);
  });
};

/**
 * Whether a declaration is a `const` declaration.
 */
const isConstDeclaration = (declaration: ESTree.VariableDeclaration): boolean => {
  return Match.value(declaration.kind).pipe(Match.when('const', Function.constTrue), Match.orElse(Function.constFalse));
};

/**
 * Whether a declarator binds a `const` name to an object literal.
 */
const isConstObjectTable = (declarator: ESTree.VariableDeclarator): boolean => {
  const { parent } = declarator;

  if (parent.type !== 'VariableDeclaration' || declarator.id.type !== 'Identifier') {
    return false;
  }

  if (!isConstDeclaration(parent)) {
    return false;
  }

  return Option.exists(Option.fromNullishOr(declarator.init), isObjectLiteral);
};

/**
 * Whether an expression is a type assertion or a `satisfies` clause: the wrappers a `LookupTable.make` argument does
 * not need, since its type arguments check the entries.
 */
const isTypeCheckedArgument = (expression: ESTree.Node): boolean => {
  return expression.type === 'TSSatisfiesExpression' || expression.type === 'TSAsExpression';
};

/**
 * Requires a static lookup table to be a `LookupTable`: a `const` object literal that is read by a computed key that is
 * not a literal, passed to `Record.get`, `Record.has` or `Object.hasOwn`, or tested with `in`. An object read only by
 * property name stays a plain object. It also rejects a `satisfies` or `as` on the entries passed to
 * `LookupTable.make`, which takes type arguments to make its entries exhaustive.
 */
export const preferLookupTable = defineRule({
  create: (context) => {
    return {
      CallExpression: (call) => {
        const entries = Array.head(call.arguments).pipe(Option.filter(isTypeCheckedArgument));

        if (Option.isNone(entries) || !isReferenceTo(packageReferences(context.sourceCode, '@studio/effect-kit'), call.callee, ['LookupTable.make'])) {
          return;
        }

        context.report({
          messageId: 'makeTypeArguments',
          node: entries.value,
        });
      },
      VariableDeclarator: (declarator) => {
        const variables = context.sourceCode.getDeclaredVariables(declarator);

        const isKeyed =
          isConstObjectTable(declarator) &&
          Option.exists(Array.head(variables), (variable) => {
            return isKeyedTable(context.sourceCode, variable);
          });

        if (!isKeyed) {
          return;
        }

        context.report({
          messageId: 'lookupTable',
          node: declarator.id,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a static table read by a key that is not a literal to be a `LookupTable`.',
    },
    messages: {
      lookupTable:
        'A table read by a key that is not a literal is a `LookupTable`: write `LookupTable.make({ … })` and read it with `LookupTable.lookup(table, key)` for any string, `LookupTable.get(table, key)` for a key of the table, or `LookupTable.isKey(table)` to narrow a string, from `@studio/effect-kit`.',
      makeTypeArguments:
        'A `satisfies` or `as` on the entries of `LookupTable.make` checks them by hand: pass the type arguments instead, `LookupTable.make<Key, Value>({ … })`, which makes a missing key, an extra key and a wrong value type errors and keeps `get` typed by `Value`.',
    },
    type: 'suggestion',
  },
});
