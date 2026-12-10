import { Array, Function, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from './member-name.ts';
import { isReferenceTo, type References } from './references.ts';

/**
 * The value a `pipe` call starts from and the steps it passes that value through, read alike from `value.pipe(f, g)`
 * and `pipe(value, f, g)`.
 */
export interface PipeCall {
  /**
   * The steps the value passes through, `[f, g]` of `pipe(value, f, g)`.
   */
  readonly steps: readonly ESTree.Node[];
  /**
   * The value the call starts from, `value` of `pipe(value, f, g)`.
   */
  readonly value: ESTree.Expression;
}

/**
 * The paths of Effect's `pipe` function, as `referencePath` resolves them.
 */
const PIPE_FUNCTIONS: readonly string[] = ['Function.pipe', 'pipe'];

/**
 * Whether a callee is the `pipe` method of a value, `value.pipe`, written statically.
 */
export const isPipeMethod = (callee: ESTree.Node): callee is ESTree.MemberExpression => {
  return callee.type === 'MemberExpression' && isMemberNamed(callee, 'pipe');
};

/**
 * Whether a callee is Effect's `pipe` function, as `pipe`, `Function.pipe` or a local name of either, as the references
 * resolve it.
 */
export const isPipeFunction = (references: References, callee: ESTree.Node): boolean => {
  return isReferenceTo(references, callee, PIPE_FUNCTIONS);
};

/**
 * The value and the steps of a `pipe` call, `pipe(value, …)` or `value.pipe(…)`; none for any other call and for a
 * `pipe(…)` without a value. `Function.pipe(value, …)` reads as the function, not as the method of `Function`.
 */
export const pipeCall = (references: References, call: ESTree.CallExpression): Option.Option<PipeCall> => {
  const { arguments: args, callee } = call;

  if (isPipeFunction(references, callee)) {
    return Array.head(args).pipe(
      Option.filter((value): value is ESTree.Expression => {
        return value.type !== 'SpreadElement';
      }),
      Option.map((value) => {
        return {
          steps: Array.drop(args, 1),
          value,
        };
      }),
    );
  }

  return Option.map(Option.liftPredicate(callee, isPipeMethod), (method) => {
    return {
      steps: args,
      value: method.object,
    };
  });
};

/**
 * Whether a call pipes a value: `value.pipe(…)`, or `pipe(value, …)` of Effect under any local name.
 */
export const isPipeCall = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.isSome(pipeCall(references, call));
};

/**
 * The steps a call pipes its value through, as `pipeCall` reads them; none for a call that pipes nothing.
 */
export const pipedSteps = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  return Option.match(pipeCall(references, call), {
    onNone: Function.constant([]),
    onSome: ({ steps }) => {
      return steps;
    },
  });
};
