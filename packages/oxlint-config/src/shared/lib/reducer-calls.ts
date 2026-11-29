import { Array, HashSet, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { arrayMethodTarget } from './array-method.ts';
import { isNodeOfType } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { isSyntaxWrapper, unwrapSyntax } from './typed-wrappers.ts';

/**
 * Function expression passed to `reduce` or `reduceRight`.
 */
export type ReducerFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * A `reduce` or `reduceRight` function, its accumulator parameter and the initial value the call passes.
 */
export interface Reducer {
  readonly accumulator: ESTree.BindingIdentifier;
  readonly initialValue: Option.Option<ESTree.Argument>;
  readonly reducerFunction: ReducerFunction;
}

/**
 * Array methods that fold a function over the elements.
 */
const REDUCER_METHODS = HashSet.make('reduce', 'reduceRight');

/**
 * The Effect `Array` functions that fold a function over the elements.
 */
const EFFECT_REDUCERS = ['Array.reduce', 'Array.reduceRight'];

/**
 * Argument counts of an Effect reducer: data-first `(xs, init, f)` and data-last `(init, f)`.
 */
const EFFECT_REDUCER_ARITIES = [2, 3];

/**
 * Nearest function expression around a node; a function declaration, or no function at all, ends the search.
 */
const enclosingReducerFunction = (node: ESTree.Node): Option.Option<ReducerFunction> => {
  return Match.value(node.parent).pipe(
    Match.withReturnType<Option.Option<ReducerFunction>>(),
    Match.when(Predicate.isNull, Option.none<ReducerFunction>),
    Match.discriminator('type')('FunctionDeclaration', Option.none<ReducerFunction>),
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', (parent) => {
      return Option.some(parent);
    }),
    Match.orElse(enclosingReducerFunction),
  );
};

/**
 * Node that receives a function, above any parentheses or type-level wrappers around it.
 */
const reducerFunctionOwner = (node: ESTree.Node): ESTree.Node | null => {
  const { parent } = node;

  if (Predicate.isNotNull(parent) && isSyntaxWrapper(parent)) {
    return reducerFunctionOwner(parent);
  }

  return parent;
};

/**
 * Whether a call is of `reduce` or `reduceRight`.
 */
const callsReducerMethod: Predicate.Predicate<ESTree.CallExpression> = ({ callee }) => {
  return Option.exists(arrayMethodTarget(callee), (method) => {
    return HashSet.has(REDUCER_METHODS, method.name);
  });
};

/**
 * Whether a call passes the reducer and at most an initial value.
 */
const hasAtMostTwoArguments: Predicate.Predicate<ESTree.CallExpression> = ({ arguments: passed }) => {
  return !Predicate.isTupleOfAtLeast(passed, 3);
};

/**
 * The check that a call passes the reducer function first.
 */
const startsWithReducer = (reducerFunction: ReducerFunction): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed }) => {
    return Option.exists(Array.head(passed), (argument) => {
      return unwrapSyntax(argument) === reducerFunction;
    });
  };
};

/**
 * Whether a call is `reduce` or `reduceRight` with the reducer function as its first argument and at most an initial value after it.
 */
const isReducerCall = (call: ESTree.CallExpression, reducerFunction: ReducerFunction): boolean => {
  return pipe(callsReducerMethod, Predicate.and(hasAtMostTwoArguments), Predicate.and(startsWithReducer(reducerFunction)))(call);
};

/**
 * A binding when it is a plain identifier.
 */
const identifierBinding = (binding: ESTree.BindingPattern | ESTree.ParamPattern): Option.Option<ESTree.BindingIdentifier> => {
  return Match.value(binding).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier);
    }),
    Match.orElse(Option.none<ESTree.BindingIdentifier>),
  );
};

/**
 * First parameter of a reducer function when it is a plain identifier, with or without a default value.
 */
const accumulatorParameter = (reducerFunction: ReducerFunction): Option.Option<ESTree.BindingIdentifier> => {
  return Option.flatMap(Array.head(reducerFunction.params), (parameter) => {
    return Match.value(parameter).pipe(
      Match.discriminator('type')('AssignmentPattern', (assignment) => {
        return identifierBinding(assignment.left);
      }),
      Match.orElse(identifierBinding),
    );
  });
};

/**
 * The check that a call passes the reducer function last.
 */
const endsWithReducer = (reducerFunction: ReducerFunction): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed }) => {
    return Option.exists(Array.last(passed), (argument) => {
      return unwrapSyntax(argument) === reducerFunction;
    });
  };
};

/**
 * The check that a call is the Effect `Array.reduce` or `Array.reduceRight`, data-first or data-last.
 */
const callsEffectReducer = (references: References): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed, callee }) => {
    return Array.contains(EFFECT_REDUCER_ARITIES, passed.length) && isReferenceTo(references, callee, EFFECT_REDUCERS);
  };
};

/**
 * The initial value a call that reduces with the reducer function passes, as an option; none when the call does not
 * reduce with it. A native `reduce(f, init)` passes it second, the Effect `Array.reduce(xs, init, f)` and
 * `Array.reduce(init, f)` right before the function.
 */
const reducerInitialValue = (references: References, call: ESTree.CallExpression, reducerFunction: ReducerFunction): Option.Option<Option.Option<ESTree.Argument>> => {
  const effectReducer = pipe(callsEffectReducer(references), Predicate.and(endsWithReducer(reducerFunction)));

  return pipe(
    Option.liftPredicate(call, effectReducer),
    Option.map(({ arguments: passed }) => {
      return Array.get(passed, passed.length - 2);
    }),
    Option.orElse(() => {
      return Option.map(
        Option.liftPredicate(call, (candidate) => {
          return isReducerCall(candidate, reducerFunction);
        }),
        ({ arguments: passed }) => {
          return Array.get(passed, 1);
        },
      );
    }),
  );
};

/**
 * Reducer whose function is the nearest function around a node, passed to a native `reduce` or `reduceRight` or to
 * the Effect `Array.reduce` or `Array.reduceRight`.
 */
export const enclosingReducer = (references: References, node: ESTree.Node): Option.Option<Reducer> => {
  return Option.flatMap(enclosingReducerFunction(node), (reducerFunction) => {
    const initialValue = pipe(
      Option.fromNullishOr(reducerFunctionOwner(reducerFunction)),
      Option.filter(isNodeOfType('CallExpression')),
      Option.flatMap((owner) => {
        return reducerInitialValue(references, owner, reducerFunction);
      }),
    );

    return Option.flatMap(Option.all([initialValue, accumulatorParameter(reducerFunction)]), ([passed, accumulator]) => {
      return Option.some({
        accumulator,
        initialValue: passed,
        reducerFunction,
      });
    });
  });
};
