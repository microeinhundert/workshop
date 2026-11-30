import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isBooleanExpression } from '../../shared/lib/boolean-matches.ts';
import { declarationPaths } from '../../shared/lib/module-imports.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { guardCallOn, returnedExpression, soleParameter } from '../../shared/lib/predicate-lambdas.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { bindingNamedAt, resolveVariable } from '../../shared/lib/scope.ts';

/**
 * Whether an argument is the global `Boolean`, which no binding of the module declares.
 */
const isGlobalBoolean = (argument: ESTree.Argument, isDeclared: Predicate.Predicate<ESTree.IdentifierReference>): boolean => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return identifier.name === 'Boolean' && !isDeclared(identifier);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The check that an identifier is declared by a binding of the module.
 */
const isDeclared = (context: Context): Predicate.Predicate<ESTree.IdentifierReference> => {
  return (identifier) => {
    return Option.exists(resolveVariable(context.sourceCode, identifier), ({ defs }) => {
      return Array.isReadonlyArrayNonEmpty(defs);
    });
  };
};

/**
 * The guard a lambda only passes its parameter to, as written.
 */
const wrappedGuard = (context: Context, node: ESTree.ArrowFunctionExpression): Option.Option<string> => {
  return pipe(
    soleParameter(node),
    Option.flatMap((parameter) => {
      return Option.flatMap(returnedExpression(node), (expression) => {
        return guardCallOn(context, expression, parameter);
      });
    }),
    Option.filter(({ field }) => {
      return Option.isNone(field);
    }),
    Option.map(({ callee }) => {
      return callee;
    }),
  );
};

/**
 * The local name of the `Boolean` module of `effect` that a file imports as a value, checked to resolve to an import
 * where the call is.
 */
const effectBooleanName = (context: Context, node: ESTree.Node): Option.Option<string> => {
  return pipe(
    context.sourceCode.ast.body,
    Array.flatMap((statement) => {
      if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') {
        return [];
      }

      return Array.filter(declarationPaths(statement, 'effect'), ([, path]) => {
        return Predicate.isTupleOf(path, 1) && path[0] === 'Boolean';
      });
    }),
    Array.head,
    Option.map(([local]) => {
      return local;
    }),
    Option.filter((local) => {
      return Option.exists(bindingNamedAt(context.sourceCode, node, local), ({ defs }) => {
        return Array.some(defs, ({ type }) => {
          return type === 'ImportBinding';
        });
      });
    }),
  );
};

/**
 * The functions of `effect`'s `Array` that `Boolean` of `effect` has under the same name for an array of booleans.
 */
const BOOLEAN_COLLECTORS: readonly ('every' | 'some')[] = ['some', 'every'];

/**
 * The name of the `Array.some` or `Array.every` of `effect` that a call is, when it searches an array literal with
 * `Predicate.isTruthy`, which `Boolean.some` or `Boolean.every` of `effect` do directly.
 */
const truthinessSearch = (references: References, node: ESTree.CallExpression): Option.Option<'every' | 'some'> => {
  const callback = Array.get(node.arguments, 1);

  if (
    node.arguments.length !== 2 ||
    !Option.exists(callback, (argument) => {
      return isReferenceTo(references, argument, ['Predicate.isTruthy']);
    })
  ) {
    return Option.none();
  }

  return Array.findFirst(BOOLEAN_COLLECTORS, (name) => {
    return isReferenceTo(references, node.callee, [`Array.${name}`]);
  });
};

/**
 * Whether an element of an array literal is a boolean as written, which `Boolean.some` and `Boolean.every` of `effect`
 * take: a hole or a spread is not.
 */
const isBooleanElement = (references: References, element: ESTree.ArrayExpression['elements'][number]): boolean => {
  if (Predicate.isNull(element)) {
    return false;
  }

  return isBooleanExpression(references, element);
};

/**
 * Reports an `Array.some` or `Array.every` of an array literal with `Predicate.isTruthy`, fixed where the file imports
 * `Boolean` from `effect`.
 */
const reportTruthinessSearch = (context: Context, references: References, node: ESTree.CallExpression): void => {
  const array = pipe(Array.head(node.arguments), Option.filter(isNodeOfType('ArrayExpression')));

  Option.match(Option.all([array, truthinessSearch(references, node)]), {
    onNone: Function.constVoid,
    onSome: ([literal, name]) => {
      const isAllBoolean = Array.every(literal.elements, (element) => {
        return isBooleanElement(references, element);
      });

      context.report({
        data: {
          name,
        },
        fix: (fixer) => {
          return Option.match(effectBooleanName(context, node), {
            onNone: Function.constant(null),
            onSome: (local) => {
              if (!isAllBoolean) {
                return null;
              }

              return fixer.replaceText(node, `${local}.${name}(${context.sourceCode.getText(literal)})`);
            },
          });
        },
        messageId: isAllBoolean ? 'booleanArray' : 'mixedArray',
        node,
      });
    },
  });
};

/**
 * Reports each argument that is the global `Boolean`, passed as a callback.
 */
const reportBooleanCallbacks = (context: Context, node: ESTree.CallExpression): void => {
  const declared = isDeclared(context);

  Array.forEach(node.arguments, (argument) => {
    if (isGlobalBoolean(argument, declared)) {
      context.report({
        messageId: 'booleanCallback',
        node: argument,
      });
    }
  });
};

/**
 * Requires `Predicate.isTruthy` for `Boolean` passed as a callback, the guard itself for a lambda that only passes its
 * parameter on to one (`(value) => isFoo(value)`), and `Boolean.some` or `Boolean.every` of `effect` for an array
 * literal searched with `Predicate.isTruthy`. The last is fixed only where every element is a boolean as written
 * (`Boolean.some` takes booleans, not any truthy value) and the file already imports `Boolean` from `effect`, since the
 * fix adds no import.
 */
export const preferPredicateCallback = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      ArrowFunctionExpression: (node) => {
        Option.match(wrappedGuard(context, node), {
          onNone: Function.constVoid,
          onSome: (callee) => {
            context.report({
              data: {
                callee,
              },
              messageId: 'wrappedGuard',
              node,
            });
          },
        });
      },
      CallExpression: (node) => {
        reportTruthinessSearch(context, references, node);
        reportBooleanCallbacks(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Predicate.isTruthy instead of Boolean as a callback, and a guard passed directly instead of wrapped in a lambda.',
    },
    fixable: 'code',
    messages: {
      booleanArray: 'Search an array of booleans with `Boolean.{{name}}([…])` from `effect`, not `Array.{{name}}([…], Predicate.isTruthy)`.',
      booleanCallback: 'Pass `Predicate.isTruthy` from `effect` instead of `Boolean`.',
      mixedArray:
        'This array holds values that are not booleans as written, which `Boolean.{{name}}([…])` from `effect` does not take. Make each element a boolean as written (`count > 0`, `Option.isSome(found)`) and call `Boolean.{{name}}`, or search the values themselves with `Array.{{name}}(values, predicate)` and a predicate that tests the value (`Predicate.isNotUndefined`) rather than `Predicate.isTruthy`.',
      wrappedGuard: 'This lambda only passes its parameter to `{{callee}}`. Pass `{{callee}}` itself.',
    },
    type: 'suggestion',
  },
});
