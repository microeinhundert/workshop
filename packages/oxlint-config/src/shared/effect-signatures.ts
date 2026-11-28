import { Array, Number, Option, pipe, Record, Tuple } from 'effect';

import { proofOfName } from './effect-dual-call.ts';
import type { DualProof } from './effect-dual-predicate.ts';
import { isUnary, type Overload, overloadsOfName, requiredCount, signatureThreshold } from './effect-overloads.ts';
import { hasPlainDataLast } from './effect-plain-types.ts';
import { type ModuleFile, type Resolve, scopeOf } from './effect-source-scope.ts';

/**
 * What a helper's overloads and `dual` predicate make it.
 */
export interface Classification {
  /**
   * Whether a call of this helper with a `pipe` as its first argument is data-first: its `dual` is told by the first
   * argument (`isX(args[0])`) and the data-last form never takes a `pipe` there.
   */
  readonly firstArgument: boolean;
  /**
   * The index of the argument that is a function when the call is data-first (`typeof args[1] === "function"`).
   */
  readonly functionAt: Option.Option<number>;
  /**
   * The fewest arguments that prove a call data-first: more than the widest data-last overload takes, or as many as the
   * `dual` asks for.
   */
  readonly threshold: Option.Option<number>;
  /**
   * Whether the one required argument of the helper is its data, so the bare helper is a `pipe` step.
   */
  readonly unary: boolean;
}

/**
 * The helpers whose first argument is a pipe when the call is data-first, which no rule over their declarations can tell:
 * the first argument of their data-last form is a tag, a name, a scope, a count or an options object, whose declared type
 * is a type parameter the syntax cannot resolve or a kind a `pipe` can build, and their `dual` is told by the first
 * argument (`isEffect(args[0])`, `typeof arguments[0] !== "string"`), not by a count. Each is listed with why it is
 * reviewed by hand.
 */
const REVIEWED_FIRST_ARGUMENTS: Record.ReadonlyRecord<string, string> = {
  'Effect.catchTag': 'its data-last form takes the tag first, typed by type parameters the syntax cannot resolve',
  'Effect.catchTags': 'its dual is isEffect(args[0]) with a threshold of 3, so the 2-argument data-first call (effect, cases) counts as data-last',
  'Effect.forkChild': 'one generic signature whose Arg is an Effect or an options object, so no data-last overload shows',
  'Effect.forkDetach': 'one generic signature whose Arg is an Effect or an options object, so no data-last overload shows',
  'Effect.forkIn': 'its data-last form takes the scope first, a class type the syntax cannot tell from an Effect',
  'Effect.forkScoped': 'one generic signature whose Arg is an Effect or an options object, so no data-last overload shows',
  'Effect.fromOption': 'one conditional signature whose first argument is an Option or the lazy onNone of the data-last form',
  'Effect.replicateEffect': 'its data-last form takes the count first, a number a pipe can also build',
  'Effect.withSpan': 'its dual is told by `typeof arguments[0] !== "string"` (not isEffect), so the span name is the data-last first argument',
  'Layer.withSpan': 'its dual is told by `typeof arguments[0] !== "string"` (not isEffect), so the span name is the data-last first argument',
};

/**
 * Whether a helper whose first argument is its data takes one argument at most besides it, so that the data alone is a
 * call: the data-last forms need a second argument, the data-first form needs none.
 */
const takesDataAlone = (overloads: readonly Overload[]): boolean => {
  return Array.every(overloads, (overload) => {
    return requiredCount(overload) <= 1;
  });
};

/**
 * What the overloads and the proof of one helper make it.
 */
const classify = (overloads: readonly Overload[], proof: DualProof, name: string): Classification => {
  const firstArgument = Record.has(REVIEWED_FIRST_ARGUMENTS, name) || (proof.firstArgument && hasPlainDataLast(overloads));

  return {
    firstArgument,
    functionAt: proof.functionAt,
    threshold: pipe([signatureThreshold(overloads), proof.count], Array.getSomes, Number.ReducerMin.combineAll, Option.liftPredicate(Number.isLessThan(Infinity))),
    unary: isUnary(overloads) || (firstArgument && takesDataAlone(overloads)),
  };
};

/**
 * The classification of every helper a module exports, by exported name (`export { catch_ as catch }` is `catch`).
 */
export const helpersOf = (module: string, file: ModuleFile, resolve: Resolve): Record.ReadonlyRecord<string, Classification> => {
  const scope = scopeOf(file);

  return Record.mapEntries(scope.exports, (local, exported) => {
    return Tuple.make(exported, classify(overloadsOfName(scope, local, resolve), proofOfName(scope, local, resolve), `${module}.${exported}`));
  });
};
