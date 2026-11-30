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
   * Whether the helper takes its configuration first and returns a `dual`: a call with the configuration alone is not a
   * data-last step, since the function it returns takes the data first or last.
   */
  readonly configured: boolean;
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
   * The index of the argument that is a number when the call is data-first, where the data-last form takes options.
   */
  readonly numberAt: Option.Option<number>;
  /**
   * The index of the argument that is a string, a template literal or an array when the call is data-first, where the
   * data-last form takes a function or options.
   */
  readonly stringAt: Option.Option<number>;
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
 * How a helper that the declarations cannot tell is proven data-first, with the reason it is reviewed by hand. The `dual`
 * of each is told by its first argument (`isEffect(args[0])`, `typeof arguments[0] !== "string"`), and the first argument
 * of its data-last form is a kind of value a `pipe` can build (a string, a number, a function, a `Scope`) or one whose
 * declared type is a type parameter the syntax cannot resolve. A call with a `pipe` first is then reported only when the
 * rest of it proves the data-first form:
 *
 * - `first`: the first argument of the data-last form is an options object or a record written out, never a `pipe`;
 * - `stringAt`: the argument at that index is a string, a template literal or an array of strings (the data-last form has
 *   a function or options there);
 * - `numberAt`: the argument at that index is a number (the data-last form has options there);
 * - `unary`: the helper is also a `pipe` step when called with its data alone.
 *
 * A helper listed with none of these is proven by its argument count only (`Effect.forkIn`, whose data-last form takes a
 * `Scope` a `pipe` can build, is data-first from 3 arguments).
 */
interface Review {
  readonly first?: true;
  readonly numberAt?: number;
  readonly reason: string;
  readonly stringAt?: number;
  readonly unary?: true;
}

/**
 * The helpers reviewed by hand, by `Module.helper`.
 */
const REVIEWED_HELPERS = {
  'Effect.catchTag': {
    reason: 'its data-last form takes the tag first, a string a pipe can build, and then a function; the data-first form has the tag (a string or an array) second',
    stringAt: 1,
  },
  'Effect.catchTags': {
    first: true,
    reason: 'its dual only checks isEffect(args[0]), so no argument count tells the forms apart; its data-last form takes the record of handlers first, which a pipe never builds',
  },
  'Effect.forkChild': {
    first: true,
    reason: 'one generic signature whose Arg is an Effect or an options object, so no data-last overload shows',
  },
  'Effect.forkDetach': {
    first: true,
    reason: 'one generic signature whose Arg is an Effect or an options object, so no data-last overload shows',
  },
  'Effect.forkScoped': {
    first: true,
    reason: 'one generic signature whose Arg is an Effect or an options object, so no data-last overload shows',
  },
  'Effect.fromOption': {
    reason: 'one conditional signature whose first argument is an Option or the lazy onNone of the data-last form, a function a pipe can build, so only the argument count proves the data-first call',
    unary: true,
  },
  'Effect.replicateEffect': {
    numberAt: 1,
    reason: 'its data-last form takes the count first, a number a pipe can build, and then options; the data-first form has the count second',
  },
  'Effect.withSpan': {
    reason: 'its dual is told by `typeof arguments[0] !== "string"`, so the data-last form takes the span name, a string a pipe can build, and then options; the data-first form has the name second',
    stringAt: 1,
  },
  'Layer.withSpan': {
    reason: 'its dual is told by `typeof arguments[0] !== "string"`, so the data-last form takes the span name, a string a pipe can build, and then options; the data-first form has the name second',
    stringAt: 1,
  },
} satisfies {
  readonly [key: string]: Review;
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
 * Whether the `dual` of a helper is told by its first argument and the data-last form never takes a `pipe` there.
 */
const isProvenFirstArgument = (proof: DualProof, overloads: readonly Overload[]): boolean => {
  return proof.firstArgument && hasPlainDataLast(overloads);
};

/**
 * Whether the review lists a helper as a `pipe` step.
 */
const isReviewedUnary = (review: Option.Option<Review>): boolean => {
  return Option.exists(review, ({ unary }) => {
    return unary === true;
  });
};

/**
 * Whether a helper whose data is its first argument takes nothing else.
 */
const isFirstArgumentUnary = (firstArgument: boolean, overloads: readonly Overload[]): boolean => {
  return firstArgument && takesDataAlone(overloads);
};

/**
 * Whether a helper whose data is its first argument, or that the review lists as one, is also a `pipe` step.
 */
const isUnaryStep = (firstArgument: boolean, overloads: readonly Overload[], review: Option.Option<Review>): boolean => {
  return isReviewedUnary(review) || isFirstArgumentUnary(firstArgument, overloads);
};

/**
 * What the overloads and the proof of one helper make it.
 */
const classify = (overloads: readonly Overload[], proof: DualProof, name: string): Classification => {
  const review = Record.get<string, Review>(REVIEWED_HELPERS, name);

  const reviewedFirst = Option.exists(review, ({ first }) => {
    return first === true;
  });

  const firstArgument = reviewedFirst || isProvenFirstArgument(proof, overloads);

  return {
    configured: Array.some(overloads, ({ returnsDual }) => {
      return returnsDual;
    }),
    firstArgument,
    functionAt: proof.functionAt,
    numberAt: Option.flatMapNullishOr(review, ({ numberAt }) => {
      return numberAt;
    }),
    stringAt: Option.flatMapNullishOr(review, ({ stringAt }) => {
      return stringAt;
    }),
    threshold: pipe([signatureThreshold(overloads), proof.count], Array.getSomes, Number.ReducerMin.combineAll, Option.liftPredicate(Number.isLessThan(Infinity))),
    unary: isUnary(overloads) || isUnaryStep(firstArgument, overloads, review),
  };
};

/**
 * The classification of every helper a module exports, by exported name (`export { catch_ as catch }` is `catch`).
 */
export const helpersOf = (
  module: string,
  file: ModuleFile,
  resolve: Resolve,
): {
  readonly [key: string]: Classification;
} => {
  const scope = scopeOf(file);

  return Record.mapEntries(scope.exports, (local, exported) => {
    return Tuple.make(exported, classify(overloadsOfName(scope, local, resolve), proofOfName(scope, local, resolve), `${module}.${exported}`));
  });
};
