import { Array, Function, HashSet, Match, Option, pipe, Predicate, Record, String } from 'effect';
import type { Expression } from 'oxc-parser';

import { definitionsOf, type Scope, scopeOf } from './effect-source-scope.ts';
import { localModule } from './local-module.ts';

/**
 * The Effect modules whose constructors build a service as a value: `Effect.gen(…)`, `Layer.effect(…)`.
 */
const SERVICE_MODULES = HashSet.make('Effect', 'Layer');

/**
 * The `Effect` functions that make a function returning an Effect rather than an Effect: what they build takes its
 * input as parameters, so the module that has the input calls it.
 */
const FUNCTION_BUILDERS = HashSet.make('fn', 'fnUntraced');

/**
 * The Effect module a local name of a module stands for: `Effect` for `import { Effect } from 'effect'` and for
 * `import * as Effect from 'effect/Effect'`.
 */
const effectModuleOf = (scope: Scope, local: string): Option.Option<string> => {
  return Option.flatMap(Record.get(scope.imports, local), ({ imported, specifier }) => {
    return Match.value(specifier).pipe(
      Match.when('effect', () => {
        return Option.some(imported);
      }),
      Match.orElse(() => {
        return pipe(
          specifier,
          String.replace(/^effect\//u, ''),
          Option.liftPredicate(() => {
            return imported === '*' && pipe(specifier, String.startsWith('effect/'));
          }),
        );
      }),
    );
  });
};

/**
 * Whether a callee is a constructor of an Effect value of `Effect` or `Layer` (`Effect.gen`, `Layer.effect`), not a
 * builder of a function (`Effect.fn`).
 */
const isServiceModuleConstructor = (scope: Scope, callee: Expression): boolean => {
  if (callee.type !== 'MemberExpression' || callee.computed || callee.object.type !== 'Identifier') {
    return false;
  }

  const builder = callee.property.name;

  const isServiceModule = Option.exists(effectModuleOf(scope, callee.object.name), (module) => {
    return HashSet.has(SERVICE_MODULES, module);
  });

  return isServiceModule && !HashSet.has(FUNCTION_BUILDERS, builder);
};

/**
 * Whether an expression builds an Effect value with `Effect` or `Layer`, also in parentheses and TypeScript wrappers.
 */
const buildsService = (scope: Scope, expression: Expression): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', (wrapper) => {
      return buildsService(scope, wrapper.expression);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return isServiceModuleConstructor(scope, call.callee);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an export of a module is a service constructor: a constant whose value is an Effect built with `Effect` or
 * `Layer` (`export const makeIssueService = Effect.gen(…)`), which takes nothing but the context. A function (a pure
 * `makeLexer`, or an `Effect.fn` that builds a service from a value it is passed) is none.
 */
const isServiceConstructorOf = (scope: Scope, name: string): boolean => {
  return Option.exists(Record.get(scope.exports, name), (local) => {
    return Array.some(definitionsOf(scope, local), (definition) => {
      if (definition.type !== 'VariableDeclarator' || Predicate.isNull(definition.init)) {
        return false;
      }

      return buildsService(scope, definition.init);
    });
  });
};

/**
 * Whether the export a file imports by name from a module of its own package is a service constructor; none of a
 * module that cannot be read counts.
 */
export const isServiceConstructorExport = (filename: string, specifier: string, name: string): boolean => {
  return Option.exists(localModule(filename, specifier), (file) => {
    return isServiceConstructorOf(scopeOf(file), name);
  });
};
