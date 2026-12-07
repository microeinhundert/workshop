import { Array, HashSet, Option, pipe, Predicate, Record } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { type Accumulator, memberRoot, referencesAccumulator } from '../../shared/lib/accumulator-references.ts';
import { arrayMethodTarget } from '../../shared/lib/array-method.ts';
import { initialObject } from '../../shared/lib/initial-object.ts';
import { ARRAY_BY_LOCAL_EVIDENCE, isKnownArray } from '../../shared/lib/known-array.ts';
import { isPipeFunction } from '../../shared/lib/pipe-calls.ts';
import { enclosingReducer, type Reducer } from '../../shared/lib/reducer-calls.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { resolveExpressionBinding } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The accumulator binding of the enclosing reducer and the initial value it starts from.
 */
interface Reduction {
  readonly accumulator: Accumulator;
  readonly initialValue: Option.Option<ESTree.Argument>;
}

/**
 * Array methods that return a copy of their receiver.
 */
const ARRAY_COPY_METHODS = HashSet.make('concat', 'slice', 'toReversed', 'toSorted', 'toSpliced', 'with');

/**
 * The Effect functions that return a copy of their first argument, by the number of arguments their data-first form
 * takes.
 */
const EFFECT_COPIERS: {
  readonly [key: string]: number;
} = {
  'Array.append': 2,
  'Array.appendAll': 2,
  'Array.prepend': 2,
  'Array.prependAll': 2,
  'Record.set': 3,
  'Struct.assign': 2,
};

/**
 * The bindings the reducer's accumulator parameter declares, one for each name of a destructured parameter.
 */
const accumulatorBindings = (sourceCode: SourceCode, reducer: Reducer): Accumulator => {
  return Array.filter(sourceCode.getDeclaredVariables(reducer.reducerFunction), (variable) => {
    return Array.some(variable.identifiers, (identifier) => {
      return identifier.start >= reducer.accumulator.start && identifier.end <= reducer.accumulator.end;
    });
  });
};

/**
 * The accumulator of a reducer with the initial value it starts from. A destructured accumulator starts from none, since
 * its names hold parts of the initial value, not the initial value.
 */
const reduction = (sourceCode: SourceCode, reducer: Reducer): Option.Option<Reduction> => {
  const accumulator = accumulatorBindings(sourceCode, reducer);

  if (!Array.isReadonlyArrayNonEmpty(accumulator)) {
    return Option.none();
  }

  return Option.some({
    accumulator,
    initialValue: Option.filter(reducer.initialValue, () => {
      return reducer.accumulator.type === 'Identifier';
    }),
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

  return !Option.exists(resolveExpressionBinding(sourceCode, expression), (variable) => {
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
const copiesAccumulatorFrom = (sourceCode: SourceCode, accumulator: Accumulator): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed }) => {
    return Array.some(Array.drop(passed, 1), (source) => {
      return referencesAccumulator(sourceCode, source, accumulator);
    });
  };
};

/**
 * Whether a call is `Object.assign({}, ..., accumulator, ...)`, which copies the accumulator into a fresh object.
 */
const isObjectAssignCopy = (sourceCode: SourceCode, accumulator: Accumulator): Predicate.Predicate<ESTree.CallExpression> => {
  return pipe(callsObjectAssign(sourceCode), Predicate.and(startsWithFreshObject), Predicate.and(copiesAccumulatorFrom(sourceCode, accumulator)));
};

/**
 * Whether a call is `Array.from(accumulator)`.
 */
const isArrayFromCopy = (sourceCode: SourceCode, accumulator: Accumulator): Predicate.Predicate<ESTree.CallExpression> => {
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
 * The name a member or an object property is written under, when it is a plain name or a string.
 */
const staticName = (computed: boolean, key: ESTree.Node): Option.Option<string> => {
  if (!computed && key.type === 'Identifier') {
    return Option.some(key.name);
  }

  if (key.type === 'Literal' && Predicate.isString(key.value)) {
    return Option.some(key.value);
  }

  return Option.none();
};

/**
 * Whether a member of an object literal is the property `name` holding a known array.
 */
const isNamedArrayProperty = (sourceCode: SourceCode, property: ESTree.ObjectExpression['properties'][number], name: string): boolean => {
  if (property.type !== 'Property' || !Option.contains(staticName(property.computed, property.key), name)) {
    return false;
  }

  return isKnownArray(sourceCode, property.value, ARRAY_BY_LOCAL_EVIDENCE);
};

/**
 * Whether the initial value is an object literal, inline or as a `const`, whose property `name` starts as a known array.
 */
const startsWithArrayProperty = (sourceCode: SourceCode, initialValue: ESTree.Argument, name: string): boolean => {
  return Option.exists(initialObject(sourceCode, initialValue), ({ properties }) => {
    return Array.some(properties, (property) => {
      return isNamedArrayProperty(sourceCode, property, name);
    });
  });
};

/**
 * Whether the receiver of a copy method is an array the reducer carries: the accumulator that starts from a known
 * array, or a property of it that starts as one.
 */
const holdsArray = (sourceCode: SourceCode, current: Reduction, receiver: ESTree.Expression): boolean => {
  const expression = unwrapSyntax(receiver);

  if (expression.type !== 'MemberExpression') {
    return Option.exists(current.initialValue, (initialValue) => {
      return isKnownArray(sourceCode, initialValue, ARRAY_BY_LOCAL_EVIDENCE);
    });
  }

  return (
    referencesAccumulator(sourceCode, expression.object, current.accumulator) &&
    Option.exists(Option.all([current.initialValue, staticName(expression.computed, expression.property)]), ([initialValue, name]) => {
      return startsWithArrayProperty(sourceCode, initialValue, name);
    })
  );
};

/**
 * Whether a call copies an array accumulator, or an array property of it, with a method such as `concat` or `slice`.
 * Only arrays that start from a known array count, so string and custom collection methods stay allowed.
 */
const isArrayMethodCopy = (sourceCode: SourceCode, current: Reduction): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ callee }) => {
    return Option.exists(arrayMethodTarget(callee), (method) => {
      if (!HashSet.has(ARRAY_COPY_METHODS, method.name) || !referencesAccumulator(sourceCode, memberRoot(method.object), current.accumulator)) {
        return false;
      }

      return holdsArray(sourceCode, current, method.object);
    });
  };
};

/**
 * The number of arguments the data-first form of the Effect copier a callee names takes, none for any other callee.
 */
const copierArity = (references: References, callee: ESTree.Node): Option.Option<number> => {
  return Option.flatMap(referencePath(references, callee), (path) => {
    return Record.get<string, number>(EFFECT_COPIERS, path);
  });
};

/**
 * Whether an expression is a data-last Effect copier ready to receive the accumulator, such as `Array.append(item)`.
 */
const isDataLastCopier = (references: References, node: ESTree.Argument): boolean => {
  const expression = unwrapSyntax(node);

  if (expression.type !== 'CallExpression') {
    return false;
  }

  return Option.exists(copierArity(references, expression.callee), (arity) => {
    return arity === expression.arguments.length + 1;
  });
};

/**
 * Whether an argument reaches the accumulator, directly or through a property of it.
 */
const reachesFrom = (references: References, accumulator: Accumulator, source: ESTree.Argument): boolean => {
  return referencesAccumulator(references.sourceCode, memberRoot(source), accumulator);
};

/**
 * Whether a call is a data-first Effect copier such as `Array.append(accumulator, item)` or
 * `Record.set(accumulator, key, value)`.
 */
const isDataFirstCopy = (references: References, accumulator: Accumulator): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed, callee }) => {
    return (
      Option.contains(copierArity(references, callee), passed.length) &&
      Option.exists(Array.head(passed), (source) => {
        return reachesFrom(references, accumulator, source);
      })
    );
  };
};

/**
 * Whether a call applies a data-last Effect copier to the accumulator, as in `Array.append(item)(accumulator)`.
 */
const isDataLastCopy = (references: References, accumulator: Accumulator): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed, callee }) => {
    return (
      isDataLastCopier(references, callee) &&
      Option.exists(Array.head(passed), (source) => {
        return reachesFrom(references, accumulator, source);
      })
    );
  };
};

/**
 * Whether a call is `pipe(accumulator, ..., Array.append(item), ...)` (or `Function.pipe`), a data-last copier applied to
 * the accumulator.
 */
const isPipedCopy = (references: References, accumulator: Accumulator): Predicate.Predicate<ESTree.CallExpression> => {
  return ({ arguments: passed, callee }) => {
    if (!isPipeFunction(references, callee)) {
      return false;
    }

    const startsAtAccumulator = Option.exists(Array.head(passed), (source) => {
      return reachesFrom(references, accumulator, source);
    });

    return (
      startsAtAccumulator &&
      Array.some(Array.drop(passed, 1), (step) => {
        return isDataLastCopier(references, step);
      })
    );
  };
};

/**
 * Whether a call is an Effect copier applied to the accumulator, data-first, data-last or piped.
 */
const isEffectCopy = (references: References, accumulator: Accumulator): Predicate.Predicate<ESTree.CallExpression> => {
  return pipe(isDataFirstCopy(references, accumulator), Predicate.or(isDataLastCopy(references, accumulator)), Predicate.or(isPipedCopy(references, accumulator)));
};

/**
 * Whether a call inside a reducer copies its accumulator.
 */
const copiesAccumulator = (references: References, call: ESTree.CallExpression, current: Reduction): boolean => {
  const { sourceCode } = references;

  return pipe(isObjectAssignCopy(sourceCode, current.accumulator), Predicate.or(isArrayFromCopy(sourceCode, current.accumulator)), Predicate.or(isArrayMethodCopy(sourceCode, current)), Predicate.or(isEffectCopy(references, current.accumulator)))(call);
};

/**
 * Whether a spread passes its elements as the arguments of a call (`Math.max(...accumulator)`), which reads the
 * accumulator without building a copy into the result.
 */
const isCallArgument = (spread: ESTree.SpreadElement): boolean => {
  return spread.parent.type === 'CallExpression' || spread.parent.type === 'NewExpression';
};

/**
 * The accumulator of the reducer around a node, with its initial value.
 */
const reductionAround = (references: References, node: ESTree.Node): Option.Option<Reduction> => {
  return Option.flatMap(enclosingReducer(references, node), (reducer) => {
    return reduction(references.sourceCode, reducer);
  });
};

/**
 * Rejects copies of reducer accumulators, in a native `reduce` as well as the Effect `Array.reduce`, whether the reducer
 * is written inline, passed by name or returned by a factory of the same module, and however deeply a callback such as a
 * `match` handler nests the copy. It reports a spread of the accumulator or of a property of it (also of a fixed-size
 * state record, which is written out field by field instead), `Object.assign`, `Array.from`, array copy methods and
 * the Effect copiers `Array.append`, `Array.appendAll`, `Array.prepend`, `Array.prependAll`, `Record.set` and
 * `Struct.assign` (data-first, data-last or as a step of a `pipe`), on the accumulator or on a property of it. It replaces `oxc/no-accumulating-spread`, which the shared preset turns off:
 * oxc misses the Effect data-first `Array.reduce` and reducers passed by name, and its help tells authors to mutate
 * the accumulator, which `house/no-mutation` bans (#1079).
 *
 * The names of a destructured accumulator (`({ links }, line) => …`) count as the accumulator, and a property's
 * initial value may be an object literal or a `const` bound to one. A spread into a call's arguments
 * (`Math.max(...acc)`) reads the accumulator without copying it into the result and is not reported.
 *
 * Known false negatives, since the rule follows syntax and one module only:
 * - an array copy method on a destructured accumulator (`({ links }) => links.concat(x)`), whose initial value the
 *   names do not carry;
 * - a reducer imported from another module, or bound by a `let`;
 * - a reducer wrapped by `bind` or by a higher-order function, which no reduce call receives as written;
 * - a reducer function used by two reduce calls, of which only the first counts (and its initial value is the one
 *   used);
 * - an initial value reached through more than one `const` (`const A = B`), or built by a call.
 */
export const noReduceAccumulatorCopy = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const current = reductionAround(references, node);

        if (Option.isNone(current) || !copiesAccumulator(references, node, current.value)) {
          return;
        }

        context.report({
          messageId: 'accumulatorCopy',
          node,
        });
      },
      SpreadElement: (node) => {
        const current = reductionAround(references, node);

        if (isCallArgument(node) || Option.isNone(current) || !referencesAccumulator(context.sourceCode, memberRoot(node.argument), current.value.accumulator)) {
          return;
        }

        context.report({
          messageId: 'accumulatorSpread',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow copying reducer accumulators with Object.assign, Array.from, array copy methods, or the Effect Array, Record and Struct copiers, data-first, data-last or in a pipe.',
    },
    messages: {
      accumulatorCopy:
        'Do not copy the reducer accumulator on every iteration; growing copies can cause quadratic work, and a fixed-size state is better written out field by field. Carry the state with `Array.mapAccum`, which returns the final state and the mapped items, and join the items afterwards with `Array.flatten`; or build the result without a reducer: `Array.flatMap` or `Array.filterMap` for a list, `Record.fromEntries` for a record. `Array.append` on a `Ref` or `MutableRef` fits only a value built up across effects, and still copies the list each time. `push` is not an alternative, `house/no-mutation` bans it.',
      accumulatorSpread:
        'Do not spread the reducer accumulator, or one of its properties, on every iteration: a growing array or record is copied each time, which can cause quadratic work, and a fixed-size state is better written out field by field. Carry the state with `Array.mapAccum`, which returns the final state and the mapped items, and join the items afterwards with `Array.flatten`.',
    },
    type: 'problem',
  },
});
