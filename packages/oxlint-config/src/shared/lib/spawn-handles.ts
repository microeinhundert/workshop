import { Array, HashSet, Match, Option, pipe, String } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The functions that return the handle they wrap, so a binding of what they return is still the process's handle:
 * `Effect.catch…`, `mapError`, `tapError`, `orDie` and `withSpan`. A function that maps the handle (`map`, `flatMap`,
 * `andThen`) returns something else.
 */
const HANDLE_PRESERVING = HashSet.make('mapError', 'orDie', 'tapError', 'withSpan');

/**
 * Whether a callee is a member named `spawn`.
 */
const isSpawnMember = (callee: ESTree.Node): boolean => {
  return callee.type === 'MemberExpression' && Option.contains(memberName(callee), 'spawn');
};

/**
 * The name of the function a callee is: a member's property (`Effect.mapError`).
 */
const calleeName = (callee: ESTree.Node): Option.Option<string> => {
  return Match.value(callee).pipe(Match.discriminator('type')('MemberExpression', memberName), Match.orElse(Option.none<string>));
};

/**
 * Whether a callee names a function that returns the handle it wraps.
 */
const preservesHandle = (callee: ESTree.Node): boolean => {
  return Option.exists(calleeName(callee), (name) => {
    return pipe(name, String.startsWith('catch')) || HashSet.has(HANDLE_PRESERVING, name);
  });
};

/**
 * Whether every step of a `.pipe(…)` returns the handle: each argument is a call of a handle-preserving function
 * (`Effect.mapError(failed)`).
 */
const pipeKeepsHandle = (call: ESTree.CallExpression): boolean => {
  return Array.every(call.arguments, (step) => {
    return step.type === 'CallExpression' && preservesHandle(step.callee);
  });
};

/**
 * The spawn call a pipeline wraps: the receiver of `.pipe(…)` when each step returns the handle
 * (`spawner.spawn(command).pipe(Effect.mapError(…))`), or the first argument of a handle-preserving wrapper
 * (`Effect.catch(spawner.spawn(command), recover)`).
 */
const wrappedSpawn = (call: ESTree.CallExpression): Option.Option<ESTree.Expression> => {
  if (call.callee.type === 'MemberExpression' && Option.contains(memberName(call.callee), 'pipe')) {
    return Option.liftPredicate(call.callee.object, () => {
      return pipeKeepsHandle(call);
    });
  }

  return pipe(
    Array.head(call.arguments),
    Option.filter((first): first is ESTree.Expression => {
      return first.type !== 'SpreadElement' && preservesHandle(call.callee);
    }),
  );
};

/**
 * The call of a spawner's `spawn` that a `yield*` runs, directly (`yield* spawner.spawn(command)`), at the start of a
 * pipeline or inside a handle-preserving wrapper.
 */
const spawnCall = (expression: ESTree.Expression): Option.Option<ESTree.CallExpression> => {
  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      if (isSpawnMember(call.callee)) {
        return Option.some(call);
      }

      return Option.flatMap(wrappedSpawn(call), spawnCall);
    }),
    Match.orElse(Option.none<ESTree.CallExpression>),
  );
};

/**
 * The spawn call a `const handle = yield* …` declaration runs.
 */
export const spawnedHandle = (declarator: ESTree.VariableDeclarator): Option.Option<ESTree.CallExpression> => {
  return pipe(
    Option.fromNullishOr(declarator.init),
    Option.filter((init): init is ESTree.YieldExpression => {
      return init.type === 'YieldExpression' && init.delegate;
    }),
    Option.flatMap(({ argument }) => {
      return Option.flatMap(Option.fromNullishOr(argument), spawnCall);
    }),
  );
};
