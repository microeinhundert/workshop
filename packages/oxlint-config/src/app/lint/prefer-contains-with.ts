import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { constInitializer } from '../../shared/lib/const-initializers.ts';
import { isReferenceTo, packageReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether a path is that of an `Equivalence` value: a member `Equivalence` of a module (`String.Equivalence`) or a
 * member of the `Equivalence` module (`Equivalence.String`).
 */
const isEquivalencePath = (path: string): boolean => {
  return pipe(path, String.endsWith('.Equivalence')) || pipe(path, String.startsWith('Equivalence.'));
};

/**
 * The endings of the path of a function that builds an `Equivalence`.
 */
const BUILDER_SUFFIXES = ['.makeEquivalence', '.toEquivalence'];

/**
 * Whether a path is that of a builder of an `Equivalence`: `Array.makeEquivalence`, `Record.makeEquivalence`,
 * `Schema.toEquivalence`, or any helper of the `Equivalence` module.
 */
const isBuilderPath = (path: string): boolean => {
  return (
    Array.some(BUILDER_SUFFIXES, (suffix) => {
      return pipe(path, String.endsWith(suffix));
    }) || pipe(path, String.startsWith('Equivalence.'))
  );
};

/**
 * Whether a `const` initializer is an `Equivalence`: a call of a builder, or an alias of an `Equivalence` member.
 */
const isEquivalenceInitializer = (references: References, initializer: ESTree.Expression): boolean => {
  return Match.value(unwrapParentheses(initializer)).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return Option.exists(referencePath(references, callee), isBuilderPath);
    }),
    Match.orElse((expression) => {
      return Option.exists(referencePath(references, expression), isEquivalencePath);
    }),
  );
};

/**
 * Whether a callee is an `Equivalence`: a member as `String.Equivalence`, or a name bound to a `const` of one.
 */
const isEquivalence = (context: Context, references: References, callee: ESTree.Expression | ESTree.Super): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(resolveVariable(context.sourceCode, identifier), (variable) => {
        return Option.exists(constInitializer(variable), (initializer) => {
          return isEquivalenceInitializer(references, initializer);
        });
      });
    }),
    Match.orElse((expression) => {
      return Option.exists(referencePath(references, expression), isEquivalencePath);
    }),
  );
};

/**
 * Whether an argument is the identifier of a name.
 */
const isNamed = (argument: ESTree.Argument, name: string): boolean => {
  return argument.type === 'Identifier' && argument.name === name;
};

/**
 * Whether the parameter of a lambda is read once only, in the argument given.
 */
const isReadOnce = (context: Context, argument: ESTree.Argument): boolean => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(resolveVariable(context.sourceCode, identifier), ({ references }) => {
        return Predicate.isTupleOf(
          Array.filter(references, (reference) => {
            return reference.isRead();
          }),
          1,
        );
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an expression reads the same wherever it is evaluated, and, in type-checked code without getters, never
 * throws or changes anything: a name, a
 * literal, or a static member chain over them. `containsWith` evaluates the value once, before the search, where the
 * callback of `some` evaluated it for every element.
 */
const isPlainValue = (expression: ESTree.Argument): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name !== 'arguments';
    }),
    Match.discriminator('type')('Literal', Function.constTrue),
    Match.discriminator('type')('MemberExpression', ({ computed, object }) => {
      return !computed && isPlainValue(object);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a call compares the parameter with another value: one argument is the parameter, read nowhere else, the other
 * is a plain value.
 */
const comparesParameter = (context: Context, call: ESTree.CallExpression, parameter: string): boolean => {
  return pipe(
    Option.liftPredicate(call.arguments, Predicate.isTupleOf(2)),
    Option.exists(([first, second]) => {
      if (isNamed(first, parameter) === isNamed(second, parameter)) {
        return false;
      }

      const [argument, other] = isNamed(first, parameter) ? [first, second] : [second, first];

      return isReadOnce(context, argument) && isPlainValue(other);
    }),
  );
};

/**
 * The name of the only parameter of a lambda, a plain identifier.
 */
const parameterName = (lambda: ESTree.ArrowFunctionExpression | ESTree.Function): Option.Option<string> => {
  return pipe(
    Option.liftPredicate(lambda.params, Predicate.isTupleOf(1)),
    Option.flatMap(Array.head),
    Option.flatMap((parameter) => {
      return Match.value(parameter).pipe(
        Match.discriminator('type')('Identifier', ({ name }) => {
          return Option.some(name);
        }),
        Match.orElse(Function.constant(Option.none<string>())),
      );
    }),
  );
};

/**
 * The equivalence a lambda applies to its only parameter and one other value, as `(target) => WORDS(passed, target)`.
 */
const equivalenceOf = (context: Context, references: References, lambda: ESTree.ArrowFunctionExpression | ESTree.Function): Option.Option<string> => {
  return pipe(
    parameterName(lambda),
    Option.flatMap((parameter) => {
      return pipe(
        returnedExpression(lambda),
        Option.map(unwrapParentheses),
        Option.flatMap((expression) => {
          return Match.value(expression).pipe(
            Match.discriminator('type')('CallExpression', (call) => {
              return Option.some(call);
            }),
            Match.orElse(Function.constant(Option.none<ESTree.CallExpression>())),
          );
        }),
        Option.filter((call) => {
          return isEquivalence(context, references, call.callee) && comparesParameter(context, call, parameter);
        }),
      );
    }),
    Option.map(({ callee }) => {
      return context.sourceCode.getText(callee);
    }),
  );
};

/**
 * The lambda that an `Array.some` call is given as its predicate, written data-first (`Array.some(xs, f)`) or data-last
 * (`Array.some(f)`).
 */
const predicateLambda = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.ArrowFunctionExpression | ESTree.Function> => {
  return pipe(
    Option.liftPredicate(call, ({ callee }) => {
      return isReferenceTo(references, callee, ['Array.some']);
    }),
    Option.flatMap(({ arguments: passed }) => {
      return Array.last(passed);
    }),
    Option.flatMap((argument) => {
      return Match.value(argument).pipe(
        Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', (lambda): Option.Option<ESTree.ArrowFunctionExpression | ESTree.Function> => {
          return Option.some(lambda);
        }),
        Match.orElse(Function.constant(Option.none<ESTree.ArrowFunctionExpression | ESTree.Function>())),
      );
    }),
  );
};

/**
 * Requires `Array.containsWith(equivalence)(items, value)` for a membership test written as `Array.some(items, (item)
 * => equivalence(value, item))`, where `equivalence` is an `Equivalence` (a `const` of `Array.makeEquivalence(…)`,
 * `Record.makeEquivalence(…)`, `Schema.toEquivalence(…)` or any `Equivalence.*` helper, or a member such as
 * `String.Equivalence`) that the lambda applies to its parameter and one other value, in either order, as an expression
 * or a returned block.
 */
export const preferContainsWith = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        Option.match(
          Option.flatMap(predicateLambda(references, node), (lambda) => {
            return equivalenceOf(context, references, lambda);
          }),
          {
            onNone: Function.constVoid,
            onSome: (equivalence) => {
              context.report({
                data: {
                  equivalence,
                },
                messageId: 'containsWith',
                node,
              });
            },
          },
        );
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Array.containsWith for a membership test that applies an Equivalence in an Array.some callback.',
    },
    messages: {
      containsWith:
        'This `Array.some` tests membership with the equivalence `{{equivalence}}`. Write `Array.containsWith({{equivalence}})(items, value)` from `effect`, which takes the equivalence first and then the items and the value (data-last in a pipe: `pipe(items, Array.containsWith({{equivalence}})(value))`). It returns a plain `boolean` and does not narrow `items` to a non-empty array as `Array.some` does, and it evaluates the value once, before the search.',
    },
    type: 'suggestion',
  },
});
