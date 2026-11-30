import { Array, Function, Match, Option } from 'effect';
import { type Context, defineRule, type ESTree, type SourceCode, type Variable } from 'vite-plus/lint/plugins';

import { isKeyedArraySearch } from '../../shared/lib/array-lookup-tables.ts';
import { isKeyedUse } from '../../shared/lib/keyed-reads.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { isConstAssertion } from '../../shared/lib/type-assertions.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether an expression is an object literal, bare or under `as const`, `satisfies` and other type wrappers.
 */
const isObjectLiteral = (expression: ESTree.Expression): boolean => {
  return unwrapTypedExpression(expression).type === 'ObjectExpression';
};

/**
 * Whether a variable is read by a key that is not a literal.
 */
const isKeyedTable = (sourceCode: SourceCode, variable: Variable): boolean => {
  return Array.some(variable.references, (reference) => {
    return isKeyedUse(sourceCode, reference.identifier);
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
const isTypeCheckedArgument = (expression: ESTree.Node): expression is ESTree.TSAsExpression | ESTree.TSSatisfiesExpression => {
  return expression.type === 'TSSatisfiesExpression' || expression.type === 'TSAsExpression';
};

/**
 * The `satisfies` or `as` the `const` declaration of an identifier puts on its initializer, when there is one.
 */
const checkedInitializer = (sourceCode: SourceCode, identifier: ESTree.Node): Option.Option<ESTree.TSAsExpression | ESTree.TSSatisfiesExpression> => {
  return Option.liftPredicate(identifier, isNodeOfType('Identifier')).pipe(
    Option.flatMap((name) => {
      return resolveVariable(sourceCode, name);
    }),
    Option.flatMap((variable) => {
      return Array.head(variable.defs);
    }),
    Option.map((definition) => {
      return definition.node;
    }),
    Option.filter(isNodeOfType('VariableDeclarator')),
    Option.filter((declarator) => {
      return declarator.parent.type === 'VariableDeclaration' && isConstDeclaration(declarator.parent);
    }),
    Option.flatMap((declarator) => {
      return Option.fromNullishOr(declarator.init);
    }),
    Option.filter(isTypeCheckedArgument),
  );
};

/**
 * The wrapper to report on the entries a `LookupTable.make` call is given: the `satisfies` or `as` on the argument, or
 * on the `const` it names.
 */
const checkedEntries = (sourceCode: SourceCode, argument: ESTree.Node) => {
  return Option.orElse(Option.liftPredicate(argument, isTypeCheckedArgument), () => {
    return checkedInitializer(sourceCode, argument);
  });
};

/**
 * The diagnostic of a wrapper on the entries: `as const` has its own, since `make` infers literals by itself.
 */
const wrapperMessageId = (wrapper: ESTree.TSAsExpression | ESTree.TSSatisfiesExpression) => {
  if (wrapper.type === 'TSAsExpression' && isConstAssertion(wrapper)) {
    return 'makeAsConst';
  }

  return 'makeTypeArguments';
};

/**
 * Reports the `satisfies` or `as` on the entries of a `LookupTable.make` call, directly or on the `const` they are read
 * from, and entries that are not an object literal: a variable skips the excess-property check of the type arguments
 * and widens what `isKey` narrows to.
 */
const reportMakeEntries = (context: Context, effectKit: References, call: ESTree.CallExpression) => {
  if (!isReferenceTo(effectKit, call.callee, ['LookupTable.make'])) {
    return;
  }

  const argument = Array.head(call.arguments);

  const wrapper = argument.pipe(
    Option.flatMap((entries) => {
      return checkedEntries(context.sourceCode, entries);
    }),
  );

  if (Option.isSome(wrapper)) {
    context.report({
      messageId: wrapperMessageId(wrapper.value),
      node: wrapper.value,
    });

    return;
  }

  const notInline = argument.pipe(
    Option.filter((entries) => {
      return entries.type !== 'SpreadElement' && !isObjectLiteral(entries);
    }),
  );

  if (Option.isSome(notInline)) {
    context.report({
      messageId: 'makeInline',
      node: notInline.value,
    });
  }
};

/**
 * Requires a static lookup table to be a `LookupTable`: a `const` object literal that is read by a computed key that is
 * not a literal, passed to a keyed reader (`Record.get`, `Record.has`, `Struct.get`, `Predicate.hasProperty`,
 * `Object.hasOwn`, data-first or data-last), tested with `in` or destructured by a computed key. A computed write is
 * not a read. An object read only by property name stays a plain object. It also rejects a `satisfies` or `as` on the
 * entries passed to `LookupTable.make`, directly or on the `const` they are read from, which take type arguments to
 * make the entries exhaustive, and `as const`, which `make` does by itself. A module-scope array searched by a key,
 * `Array.findFirst(TABLE, (entry) => entry.key === key)`, data-first or as a pipe step, is reported too: nothing makes
 * it cover the union of its keys.
 */
export const preferLookupTable = defineRule({
  create: (context) => {
    const effectKit = packageReferences(context.sourceCode, '@studio/effect-kit');
    const effect = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (call) => {
        reportMakeEntries(context, effectKit, call);

        if (isKeyedArraySearch(effect, call)) {
          context.report({
            messageId: 'arrayLookupTable',
            node: call,
          });
        }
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
      arrayLookupTable:
        'A module-scope array searched by a key (`Array.findFirst(TABLE, (entry) => entry.key === key)`) does not have to cover the union of its keys. Make it a `LookupTable` with `LookupTable.make<Key, Value>({ … })`, keyed by the field, and read it with `LookupTable.get(table, key)`, from `@studio/effect-kit`.',
      lookupTable:
        'A table read by a key that is not a literal is a `LookupTable`: write `LookupTable.make({ … })` and read it with `LookupTable.lookup(table, key)` for any string, `LookupTable.get(table, key)` for a key of the table, or `LookupTable.isKey(table)` to narrow a string, from `@studio/effect-kit`. Its keys are string literals: key a numeric code by its string (`\'0\' | \'4\'`, read with `String(code)`).',
      makeAsConst: 'Drop `as const` on the entries of `LookupTable.make`: its `const` type parameter already infers literal keys and values.',
      makeInline: 'Pass the entries of `LookupTable.make` inline, as an object literal: an argument that is not one skips the excess-property check, so an extra key compiles and `isKey` narrows to it.',
      makeTypeArguments:
        'A `satisfies` or `as` on the entries of `LookupTable.make` checks them by hand: pass the type arguments instead, `LookupTable.make<Key, Value>({ … })` for one value type or `LookupTable.make<Entries>({ … })` for a value type per key, which make a missing key, an extra key and a wrong value type errors.',
    },
    type: 'suggestion',
  },
});
