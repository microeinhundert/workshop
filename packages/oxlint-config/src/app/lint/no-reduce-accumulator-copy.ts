import { Array, HashSet, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type SourceCode, type Variable } from 'vite-plus/lint/plugins';

import { arrayMethodTarget, isKnownArrayExpression, resolveArrayBinding } from '../../shared/lib/array-method.ts';
import { isKeyOf } from '../../shared/lib/key-of.ts';
import { enclosingReducer, type Reducer } from '../../shared/lib/reducer-calls.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { constInitializer, isAmongVariables, isReassigned } from '../../shared/lib/variable-bindings.ts';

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
 * Array methods that return a copy of their receiver.
 */
const ARRAY_COPY_METHODS = HashSet.make('concat', 'slice', 'toReversed', 'toSorted', 'toSpliced', 'with');

/**
 * The Effect functions that return a copy of their first argument, by the number of arguments their data-first form
 * takes.
 */
const EFFECT_COPIERS = {
  'Array.append': 2,
  'Array.appendAll': 2,
  'Array.prepend': 2,
  'Array.prependAll': 2,
  'Record.set': 3,
} satisfies {
  readonly [key: string]: number;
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
 * Whether a call is a data-first Effect copier such as `Array.append(accumulator, item)` or
 * `Record.set(accumulator, key, value)`.
 */
const isEffectCopy = (references: References, accumulator: Variable): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed, callee }) => {
    const isDataFirstCopier = pipe(
      referencePath(references, callee),
      Option.flatMap((path) => {
        return Option.map(Option.liftPredicate(path, isKeyOf(EFFECT_COPIERS)), (known) => {
          return EFFECT_COPIERS[known];
        });
      }),
      Option.contains(passed.length),
    );

    return (
      isDataFirstCopier &&
      Option.exists(Array.head(passed), (source) => {
        return referencesAccumulator(references.sourceCode, source, accumulator);
      })
    );
  };
};

/**
 * Whether a call inside a reducer copies its accumulator.
 */
const copiesAccumulator = (references: References, call: ESTree.CallExpression, current: Reduction): boolean => {
  const { sourceCode } = references;

  return pipe(isObjectAssignCopy(sourceCode, current.accumulator), Predicate.or(isArrayFromCopy(sourceCode, current.accumulator)), Predicate.or(isArrayMethodCopy(sourceCode, current)), Predicate.or(isEffectCopy(references, current.accumulator)))(call);
};

/**
 * Rejects non-spread copies of reducer accumulators, in a native `reduce` as well as the Effect `Array.reduce`, with
 * `Object.assign`, `Array.from`, array copy methods or the Effect copiers `Array.append`, `Array.appendAll`,
 * `Array.prepend`, `Array.prependAll` and `Record.set`; pairs with `oxc/no-accumulating-spread`.
 */
export const noReduceAccumulatorCopy = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (Option.isNone(arrayMethodTarget(node.callee))) {
          return;
        }

        const current = Option.flatMap(enclosingReducer(references, node), (reducer) => {
          return reduction(context.sourceCode, reducer);
        });

        if (Option.isNone(current) || !copiesAccumulator(references, node, current.value)) {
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
      description: 'Disallow copying growing reducer accumulators with Object.assign, Array.from, array copy methods, or the Effect Array and Record copiers.',
    },
    messages: {
      accumulatorCopy:
        'Do not copy the reducer accumulator on every iteration; growing copies can cause quadratic work. Build the result without a reducer: `Array.flatMap` or `Array.filterMap` for a list, `Record.fromEntries` for a record, or `Array.append` on a `Ref` or `MutableRef` when the value is built up over time. `push` is not an alternative, `studio/no-mutation` bans it.',
    },
    type: 'problem',
  },
});
