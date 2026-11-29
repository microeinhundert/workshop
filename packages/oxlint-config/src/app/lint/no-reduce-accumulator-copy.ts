import { Array, HashSet, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type SourceCode, type Variable } from 'vite-plus/lint/plugins';

import { arrayMethodTarget, isKnownArrayExpression, resolveArrayBinding } from '../../shared/lib/array-method.ts';
import { isSyntaxWrapper, unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { constInitializer, isAmongVariables, isReassigned } from '../../shared/lib/variable-bindings.ts';

/**
 * Function expression passed to `reduce` or `reduceRight`.
 */
type ReducerFunction = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * A `reduce` or `reduceRight` function, its accumulator parameter and the initial value the call passes.
 */
interface Reducer {
  readonly accumulator: ESTree.BindingIdentifier;
  readonly initialValue: Option.Option<ESTree.Argument>;
  readonly reducerFunction: ReducerFunction;
}

/**
 * The accumulator binding of the enclosing reducer and the initial value it starts from.
 */
interface Reduction {
  readonly accumulator: Variable;
  readonly initialValue: Option.Option<ESTree.Argument>;
}

/**
 * Search along `const` aliases for the accumulator; bindings already visited end the search.
 */
interface AccumulatorSearch {
  readonly accumulator: Variable;
  readonly visited: readonly Variable[];
}

/**
 * Array methods that fold a function over the elements.
 */
const REDUCER_METHODS = HashSet.make('reduce', 'reduceRight');

/**
 * Array methods that return a copy of their receiver.
 */
const ARRAY_COPY_METHODS = HashSet.make('concat', 'slice', 'toReversed', 'toSorted', 'toSpliced', 'with');

/**
 * Nearest function expression around a node; a function declaration, or no function at all, ends the search.
 */
const enclosingReducerFunction = (node: ESTree.Node): Option.Option<ReducerFunction> => {
  const { parent } = node;

  if (Predicate.isNull(parent) || parent.type === 'FunctionDeclaration') {
    return Option.none();
  }

  if (parent.type === 'ArrowFunctionExpression' || parent.type === 'FunctionExpression') {
    return Option.some(parent);
  }

  return enclosingReducerFunction(parent);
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
 * Reducer whose function is the nearest function around a node.
 */
const enclosingReducer = (node: ESTree.Node): Option.Option<Reducer> => {
  return Option.flatMap(enclosingReducerFunction(node), (reducerFunction) => {
    const owner = reducerFunctionOwner(reducerFunction);

    if (owner?.type !== 'CallExpression' || !isReducerCall(owner, reducerFunction)) {
      return Option.none();
    }

    return Option.map(accumulatorParameter(reducerFunction), (accumulator) => {
      return {
        accumulator,
        initialValue: Array.get(owner.arguments, 1),
        reducerFunction,
      };
    });
  });
};

/**
 * Binding the reducer's accumulator parameter declares.
 */
const reduction = (sourceCode: SourceCode, reducer: Reducer): Option.Option<Reduction> => {
  const accumulator = Array.findFirst(sourceCode.getDeclaredVariables(reducer.reducerFunction), (variable) => {
    return Array.some(variable.identifiers, (identifier) => {
      return identifier.start === reducer.accumulator.start;
    });
  });

  return Option.map(accumulator, (variable) => {
    return {
      accumulator: variable,
      initialValue: reducer.initialValue,
    };
  });
};

/**
 * Whether an expression names the accumulator, directly or through never-reassigned `const` aliases.
 */
const reachesAccumulator = (sourceCode: SourceCode, node: ESTree.Argument, search: AccumulatorSearch): boolean => {
  const variable = Option.filter(resolveArrayBinding(sourceCode, node), (candidate) => {
    return !isAmongVariables(search.visited, candidate);
  });

  if (Option.isNone(variable)) {
    return false;
  }

  if (variable.value === search.accumulator) {
    return true;
  }

  if (isReassigned(variable.value)) {
    return false;
  }

  return Option.exists(constInitializer(variable.value), (initializer) => {
    return reachesAccumulator(sourceCode, initializer, {
      accumulator: search.accumulator,
      visited: [...search.visited, variable.value],
    });
  });
};

/**
 * Whether an expression refers to the reducer's accumulator.
 */
const referencesAccumulator = (sourceCode: SourceCode, node: ESTree.Argument, accumulator: Variable): boolean => {
  return reachesAccumulator(sourceCode, node, {
    accumulator,
    visited: [],
  });
};

/**
 * Whether an expression is the global object `name`, not a local binding of that name.
 */
const isGlobalCopyOwner = (sourceCode: SourceCode, node: ESTree.Expression, name: string): boolean => {
  const expression = unwrapSyntax(node);

  if (expression.type !== 'Identifier' || expression.name !== name) {
    return false;
  }

  return !Option.exists(resolveArrayBinding(sourceCode, expression), (variable) => {
    return Array.isReadonlyArrayNonEmpty(variable.defs);
  });
};

/**
 * The check that a call is `Object.assign`.
 */
const callsObjectAssign = (sourceCode: SourceCode): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ callee }) => {
    return Option.exists(arrayMethodTarget(callee), (method) => {
      return method.name === 'assign' && isGlobalCopyOwner(sourceCode, method.object, 'Object');
    });
  };
};

/**
 * Whether a call passes an object literal as its target.
 */
const startsWithFreshObject: Predicate.Predicate<ESTree.CallExpression> = ({ arguments: passed }) => {
  return Option.exists(Array.head(passed), (target) => {
    return unwrapSyntax(target).type === 'ObjectExpression';
  });
};

/**
 * The check that a source of a call after its target references the accumulator.
 */
const copiesAccumulatorFrom = (sourceCode: SourceCode, accumulator: Variable): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed }) => {
    return Array.some(Array.drop(passed, 1), (source) => {
      return referencesAccumulator(sourceCode, source, accumulator);
    });
  };
};

/**
 * Whether a call is `Object.assign({}, ..., accumulator, ...)`, which copies the accumulator into a fresh object.
 */
const isObjectAssignCopy = (sourceCode: SourceCode, accumulator: Variable): Predicate.Predicate<ESTree.CallExpression> => {
  return pipe(callsObjectAssign(sourceCode), Predicate.and(startsWithFreshObject), Predicate.and(copiesAccumulatorFrom(sourceCode, accumulator)));
};

/**
 * Whether a call is `Array.from(accumulator)`.
 */
const isArrayFromCopy = (sourceCode: SourceCode, accumulator: Variable): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed, callee }) => {
    const isArrayFrom = Option.exists(arrayMethodTarget(callee), (method) => {
      return method.name === 'from' && isGlobalCopyOwner(sourceCode, method.object, 'Array');
    });

    return (
      isArrayFrom &&
      Option.exists(Array.head(passed), (source) => {
        return referencesAccumulator(sourceCode, source, accumulator);
      })
    );
  };
};

/**
 * Whether a call copies an array accumulator with a method such as `concat` or `slice`.
 * Only accumulators that start from a known array count, so string and custom collection methods stay allowed.
 */
const isArrayMethodCopy = (sourceCode: SourceCode, current: Reduction): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ callee }) => {
    const isArrayAccumulator = Option.exists(current.initialValue, (initialValue) => {
      return isKnownArrayExpression(sourceCode, initialValue);
    });

    return (
      isArrayAccumulator &&
      Option.exists(arrayMethodTarget(callee), (method) => {
        return HashSet.has(ARRAY_COPY_METHODS, method.name) && referencesAccumulator(sourceCode, method.object, current.accumulator);
      })
    );
  };
};

/**
 * Whether a call inside a reducer copies its accumulator.
 */
const copiesAccumulator = (sourceCode: SourceCode, call: ESTree.CallExpression, current: Reduction): boolean => {
  return pipe(isObjectAssignCopy(sourceCode, current.accumulator), Predicate.or(isArrayFromCopy(sourceCode, current.accumulator)), Predicate.or(isArrayMethodCopy(sourceCode, current)))(call);
};

/**
 * Rejects non-spread copies of reducer accumulators; pairs with `oxc/no-accumulating-spread`.
 */
export const noReduceAccumulatorCopy = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (Option.isNone(arrayMethodTarget(node.callee))) {
          return;
        }

        const current = Option.flatMap(enclosingReducer(node), (reducer) => {
          return reduction(context.sourceCode, reducer);
        });

        if (Option.isNone(current) || !copiesAccumulator(context.sourceCode, node, current.value)) {
          return;
        }

        context.report({
          messageId: 'accumulatorCopy',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow copying growing reducer accumulators with Object.assign, Array.from, or array copy methods.',
    },
    messages: {
      accumulatorCopy: 'Do not copy the reducer accumulator on every iteration; growing copies can cause quadratic work. Mutate a fresh, locally owned accumulator and return it, or use an iterator pipeline/flatMap.',
    },
    type: 'problem',
  },
});
