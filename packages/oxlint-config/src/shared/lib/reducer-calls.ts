import { Array, Function, HashSet, Match, Option, pipe, Predicate, Result } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { arrayMethodTarget } from './array-method.ts';
import { isNodeOfType } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { isSyntaxWrapper, unwrapSyntax } from './typed-wrappers.ts';

/**
 * The accumulator parameter of a reducer: a plain name, or an object or array pattern whose names all count as the
 * accumulator.
 */
export type AccumulatorPattern = ESTree.ArrayPattern | ESTree.BindingIdentifier | ESTree.ObjectPattern;

/**
 * Function expression passed to `reduce` or `reduceRight`.
 */
export type ReducerFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * A `reduce` or `reduceRight` function, its accumulator parameter and the initial value the call passes.
 */
export interface Reducer {
  readonly accumulator: AccumulatorPattern;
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
 * Nearest function around a node, a function declaration included; no function at all ends the search.
 */
const enclosingReducerFunction = (node: ESTree.Node): Option.Option<ReducerFunction> => {
  return Match.value(node.parent).pipe(
    Match.withReturnType<Option.Option<ReducerFunction>>(),
    Match.when(Predicate.isNull, Option.none<ReducerFunction>),
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression', (parent) => {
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
const startsWithReducer = (reducerFunction: ESTree.Node): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed }) => {
    return Option.exists(Array.head(passed), (argument) => {
      return unwrapSyntax(argument) === reducerFunction;
    });
  };
};

/**
 * Whether a call is `reduce` or `reduceRight` with the reducer function as its first argument and at most an initial value after it.
 */
const isReducerCall = (call: ESTree.CallExpression, reducerFunction: ESTree.Node): boolean => {
  return pipe(callsReducerMethod, Predicate.and(hasAtMostTwoArguments), Predicate.and(startsWithReducer(reducerFunction)))(call);
};

/**
 * A binding when it is a plain identifier or a destructuring pattern.
 */
const patternBinding = (binding: ESTree.BindingPattern | ESTree.ParamPattern): Option.Option<AccumulatorPattern> => {
  return Match.value(binding).pipe(
    Match.discriminator('type')('Identifier', 'ArrayPattern', 'ObjectPattern', (pattern) => {
      return Option.some(pattern);
    }),
    Match.orElse(Option.none<AccumulatorPattern>),
  );
};

/**
 * First parameter of a reducer function when it is a plain identifier or a destructuring pattern, with or without a
 * default value.
 */
const accumulatorParameter = (reducerFunction: ReducerFunction): Option.Option<AccumulatorPattern> => {
  return Option.flatMap(Array.head(reducerFunction.params), (parameter) => {
    return Match.value(parameter).pipe(
      Match.discriminator('type')('AssignmentPattern', (assignment) => {
        return patternBinding(assignment.left);
      }),
      Match.orElse(patternBinding),
    );
  });
};

/**
 * The check that a call passes the reducer function last.
 */
const endsWithReducer = (reducerFunction: ESTree.Node): Predicate.Predicate<ESTree.CallExpression> => {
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
const reducerInitialValue = (references: References, call: ESTree.CallExpression, reducerFunction: ESTree.Node): Option.Option<Option.Option<ESTree.Argument>> => {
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
 * The declaring node of a function and the identifier it declares the function under.
 */
interface FunctionDeclaration {
  readonly declarator: ESTree.Node;
  readonly identifier: ESTree.Node | null;
}

/**
 * The declaration a function is bound by: a function declaration, or the `const` declarator a function expression is
 * initialised into.
 */
const functionDeclaration = (reducerFunction: ReducerFunction): Option.Option<FunctionDeclaration> => {
  return pipe(
    Option.liftPredicate(reducerFunction, isNodeOfType('FunctionDeclaration')),
    Option.map((declared) => {
      return {
        declarator: declared,
        identifier: declared.id,
      };
    }),
    Option.orElse(() => {
      return pipe(
        Option.fromNullishOr(reducerFunctionOwner(reducerFunction)),
        Option.filter(isNodeOfType('VariableDeclarator')),
        Option.filter((declarator) => {
          return declarator.parent.type === 'VariableDeclaration' && declarator.parent.kind === 'const';
        }),
        Option.map((declarator) => {
          return {
            declarator,
            identifier: declarator.id,
          };
        }),
      );
    }),
  );
};

/**
 * The binding a function is declared under: a function declaration's name, or the `const` a function expression is
 * initialised into.
 */
const functionBinding = (sourceCode: SourceCode, reducerFunction: ReducerFunction): Option.Option<Variable> => {
  return Option.flatMap(functionDeclaration(reducerFunction), ({ declarator, identifier }) => {
    return Array.findFirst(sourceCode.getDeclaredVariables(declarator), (variable) => {
      return Array.some(variable.identifiers, (declared) => {
        return Predicate.isNotNull(identifier) && declared.start === identifier.start;
      });
    });
  });
};

/**
 * The initial value a reduce call passes, as an option; none when the call does not reduce with the node it receives.
 */
const passedReduction = (references: References, passed: ESTree.Node): Option.Option<Option.Option<ESTree.Argument>> => {
  return pipe(
    Option.fromNullishOr(reducerFunctionOwner(passed)),
    Option.filter(isNodeOfType('CallExpression')),
    Option.flatMap((owner) => {
      return reducerInitialValue(references, owner, passed);
    }),
  );
};

/**
 * The nodes a function is passed to a call as: its references by name, or, when it is a function a factory returns,
 * the calls of the factory.
 */
const referencesOf = (sourceCode: SourceCode, reducerFunction: ReducerFunction): readonly ESTree.Node[] => {
  return pipe(
    functionBinding(sourceCode, reducerFunction),
    Option.match({
      onNone: Array.empty<ESTree.Node>,
      onSome: (variable) => {
        return Array.map(variable.references, ({ identifier }) => {
          return identifier;
        });
      },
    }),
  );
};

/**
 * The function that returns a function: the arrow whose body it is, or the function around the `return` of it.
 */
const factoryOf = (reducerFunction: ReducerFunction): Option.Option<ReducerFunction> => {
  const owner = reducerFunctionOwner(reducerFunction);

  if (Predicate.isNull(owner)) {
    return Option.none();
  }

  return Match.value(owner).pipe(
    Match.withReturnType<Option.Option<ReducerFunction>>(),
    Match.discriminator('type')('ArrowFunctionExpression', (arrow) => {
      return Option.some(arrow);
    }),
    Match.discriminator('type')('ReturnStatement', enclosingReducerFunction),
    Match.orElse(Option.none<ReducerFunction>),
  );
};

/**
 * The calls of a factory that return the reducer function.
 */
const factoryCalls = (sourceCode: SourceCode, reducerFunction: ReducerFunction): readonly ESTree.Node[] => {
  return pipe(
    factoryOf(reducerFunction),
    Option.match({
      onNone: Array.empty<ESTree.Node>,
      onSome: (factory) => {
        return Array.filterMap(referencesOf(sourceCode, factory), (identifier) => {
          return pipe(
            Option.fromNullishOr(reducerFunctionOwner(identifier)),
            Option.filter(isNodeOfType('CallExpression')),
            Option.filter((call) => {
              return unwrapSyntax(call.callee) === identifier;
            }),
            Result.fromOption(Function.constVoid),
          );
        });
      },
    }),
  );
};

/**
 * The initial value of the first reduce call that receives the function: inline, by name or as the result of a
 * factory call of the same module.
 */
const functionReduction = (references: References, reducerFunction: ReducerFunction): Option.Option<Option.Option<ESTree.Argument>> => {
  const { sourceCode } = references;

  return pipe(
    passedReduction(references, reducerFunction),
    Option.orElse(() => {
      return Array.findFirst([...referencesOf(sourceCode, reducerFunction), ...factoryCalls(sourceCode, reducerFunction)], (passed) => {
        return passedReduction(references, passed);
      });
    }),
  );
};

/**
 * Whether a function is a callback: an argument of a call, or a property of an object that is one.
 */
const isCallback = (node: ESTree.Node): boolean => {
  const owner = reducerFunctionOwner(node);

  if (Predicate.isNull(owner)) {
    return false;
  }

  return Match.value(owner).pipe(
    Match.withReturnType<boolean>(),
    Match.discriminator('type')('CallExpression', (call) => {
      return Array.some(call.arguments, (argument) => {
        return unwrapSyntax(argument) === node;
      });
    }),
    Match.discriminator('type')('Property', 'ObjectExpression', isCallback),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Reducer around a node: the nearest function that is passed inline, by name or from a factory to a native `reduce` or
 * `reduceRight` or to the Effect `Array.reduce` or `Array.reduceRight`. Callbacks between the node and that function,
 * such as the handlers of a `match`, are looked through; any other function ends the search.
 */
export const enclosingReducer = (references: References, node: ESTree.Node): Option.Option<Reducer> => {
  return Option.flatMap(enclosingReducerFunction(node), (reducerFunction) => {
    const reducer = Option.flatMap(Option.all([functionReduction(references, reducerFunction), accumulatorParameter(reducerFunction)]), ([initialValue, accumulator]) => {
      return Option.some({
        accumulator,
        initialValue,
        reducerFunction,
      });
    });

    return Option.orElse(reducer, () => {
      return Option.flatMap(Option.liftPredicate(reducerFunction, isCallback), (callback) => {
        return enclosingReducer(references, callback);
      });
    });
  });
};
