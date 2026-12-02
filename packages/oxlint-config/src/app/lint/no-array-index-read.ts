import { Array, Boolean, Function, HashSet, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { arrayMethodTarget } from '../../shared/lib/array-method.ts';
import { childNodes } from '../../shared/lib/child-nodes.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceStartingWith, isReferenceTo, packageReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';
import { constInitializer } from '../../shared/lib/variable-bindings.ts';

/**
 * Methods that return an array whatever receiver they are called on.
 */
const ARRAY_PRODUCING_METHODS = HashSet.make('filter', 'flat', 'flatMap', 'map', 'split', 'toReversed', 'toSorted', 'toSpliced', 'with');

/**
 * Methods that return an array only when called on one, since a string has them too.
 */
const ARRAY_PRESERVING_METHODS = HashSet.make('concat', 'slice');

/**
 * The guard that narrows an array to a tuple of a fixed length, every element of which is typed.
 */
const EXACT_TUPLE_GUARDS = ['Predicate.isTupleOf'];

/**
 * The guard that narrows an array to a tuple of at least a length, which types only the elements below that length.
 */
const LEAST_TUPLE_GUARDS = ['Predicate.isTupleOfAtLeast'];

/**
 * The guards that narrow an array to a non-empty one, which types the read of its first element.
 */
const NON_EMPTY_GUARDS = ['Array.isArrayNonEmpty', 'Array.isReadonlyArrayNonEmpty'];

/**
 * The functions of `Array` whose result is a tuple, which a read by index types without an `undefined`.
 */
const TUPLE_RESULTS = ['Array.mapAccum', 'Array.partition', 'Array.separate', 'Array.span', 'Array.splitAt', 'Array.splitAtNonEmpty', 'Array.splitWhere', 'Array.unappend', 'Array.unprepend', 'Array.unzip'];

/**
 * Whether a node reads a function of `Array` of `effect` that returns an array rather than a tuple.
 */
const isArrayFunction = (references: References, node: ESTree.Node): boolean => {
  return isReferenceStartingWith(references, node, 'Array.') && !isReferenceTo(references, node, TUPLE_RESULTS);
};

/**
 * Whether a node is a call of an `Array` function of `effect`, data-first, as a step, or curried and applied
 * (`Array.drop(2)(words)`), or of `String.split`.
 */
const isEffectArrayCall = (references: References, node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return Boolean.some([isArrayFunction(references, callee), isReferenceTo(references, callee, ['String.split']), isEffectArrayCall(references, callee)]);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a method name returns an array: always (`split`, `filter`), or only when its receiver is an array
 * (`slice`, `concat`), which `isArray` tells.
 */
const returnsArray = (name: string, isArray: Function.LazyArg<boolean>): boolean => {
  if (HashSet.has(ARRAY_PRODUCING_METHODS, name)) {
    return true;
  }

  return HashSet.has(ARRAY_PRESERVING_METHODS, name) && isArray();
};

/**
 * Whether a call of a method returns an array. A receiver that is a reference of `effect` (`Option.map`,
 * `Effect.filter`) is no array.
 */
const isNativeArrayCall = (references: References, call: ESTree.CallExpression, isArray: Predicate.Predicate<ESTree.Node>): boolean => {
  return Option.exists(arrayMethodTarget(call.callee), ({ name, object }) => {
    if (Option.isSome(referencePath(references, object))) {
      return false;
    }

    return returnsArray(name, () => {
      return isArray(object);
    });
  });
};

/**
 * Whether a step reads as a function of `Array` or a call of one.
 */
const isArrayStep = (references: References, step: ESTree.Node): boolean => {
  return isArrayFunction(references, step) || isEffectArrayCall(references, step);
};

/**
 * Whether a pipe ends in a step that returns an array.
 */
const isArrayPipe = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, call), ({ steps }) => {
    return Option.exists(Array.last(steps), (step) => {
      return isArrayStep(references, step);
    });
  });
};

/**
 * Whether an expression is known to be an array: the result of an `Array` function of `effect`, of `String.split` or of
 * a native method that returns an array, or a `const` bound to one. `visited` ends a cycle between bindings.
 */
const isKnownArray = (references: References, node: ESTree.Node, visited: readonly Variable[]): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Boolean.some([
        isEffectArrayCall(references, call),
        isArrayPipe(references, call),
        isNativeArrayCall(references, call, (receiver) => {
          return unwrapSyntax(receiver).type === 'ArrayExpression' || isKnownArray(references, receiver, visited);
        }),
      ]);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(
        Option.filter(resolveVariable(references.sourceCode, identifier), (variable) => {
          return !Array.contains(visited, variable);
        }),
        (variable) => {
          return Option.exists(constInitializer(variable), (initializer) => {
            return isKnownArray(references, initializer, Array.append(visited, variable));
          });
        },
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The binding an expression names, through syntax wrappers.
 */
const bindingOf = (references: References, node: ESTree.Node): Option.Option<Variable> => {
  return Option.flatMap(Option.liftPredicate(unwrapSyntax(node), isNodeOfType('Identifier')), (identifier) => {
    return resolveVariable(references.sourceCode, identifier);
  });
};

/**
 * The test of a step that reads one of the guards, bare (`Array.isReadonlyArrayNonEmpty`) or as a call
 * (`Predicate.isTupleOf(2)`).
 */
const guardStepOf = (references: References, paths: readonly string[]): Predicate.Predicate<ESTree.Node> => {
  return (step) => {
    if (isReferenceTo(references, step, paths)) {
      return true;
    }

    return step.type === 'CallExpression' && isReferenceTo(references, step.callee, paths);
  };
};

/**
 * The test of a node that applies one of the guards to a binding: data-first (`isTupleOf(parts, 2)`) or data-last
 * (`isTupleOf(2)(parts)`). A guard as a step of a pipe (`pipe(parts, isTupleOf(2))`) narrows nothing, since `pipe`
 * returns a plain `boolean`. `isBinding` tells the binding.
 */
const appliesGuard = (references: References, paths: readonly string[], isBinding: Predicate.Predicate<ESTree.Node>): Predicate.Predicate<ESTree.Node> => {
  const isStep = guardStepOf(references, paths);

  return (node) => {
    if (node.type !== 'CallExpression') {
      return false;
    }

    return isStep(node.callee) && Array.some(Array.take(node.arguments, 1), isBinding);
  };
};

/**
 * The argument a guard call passes its length in: the first argument of its callee data-last
 * (`isTupleOfAtLeast(2)(parts)`), else its second argument (`isTupleOfAtLeast(parts, 2)`).
 */
const lengthArgument = (node: ESTree.CallExpression): Option.Option<ESTree.Argument> => {
  return Match.value(node.callee).pipe(
    Match.discriminator('type')('CallExpression', (callee) => {
      return Array.head(callee.arguments);
    }),
    Match.orElse(() => {
      return Array.get(node.arguments, 1);
    }),
  );
};

/**
 * The number literal a guard call passes as its length: its second argument data-first (`isTupleOfAtLeast(parts, 2)`),
 * the first argument of its callee data-last (`isTupleOfAtLeast(2)(parts)`); none for any other argument.
 */
const guardLength = (node: ESTree.Node): Option.Option<number> => {
  if (node.type !== 'CallExpression') {
    return Option.none();
  }

  return Option.flatMap(lengthArgument(node), (found) => {
    if (found.type !== 'Literal' || !Predicate.isNumber(found.value)) {
      return Option.none();
    }

    return Option.some(found.value);
  });
};

/**
 * The test of a guard call whose length lies above the given index, so the tuple it narrows to types that element.
 */
const coversIndex = (index: number): Predicate.Predicate<ESTree.Node> => {
  return (node) => {
    return Option.exists(guardLength(node), (length) => {
      return length > index;
    });
  };
};

/**
 * Whether the code that declares an array narrows it with a guard that types the read of the element at `index`:
 * `Predicate.isTupleOf` for any index, `Predicate.isTupleOfAtLeast` for an index below its length, and a non-empty
 * guard for the first. The whole declaring function counts, nested callbacks
 * included, since TypeScript keeps the narrowing of a `const` in a closure. It is not flow-sensitive: a guard anywhere
 * in that function covers every read.
 */
const isNarrowed = (references: References, read: ESTree.MemberExpression, index: number): boolean => {
  const { sourceCode } = references;
  const exactPaths = index === 0 ? [...EXACT_TUPLE_GUARDS, ...NON_EMPTY_GUARDS] : EXACT_TUPLE_GUARDS;

  /**
   * Whether a node, or a node below it, applies a guard to the binding.
   */
  const holdsGuard = (isGuard: Predicate.Predicate<ESTree.Node>, node: ESTree.Node): boolean => {
    return (
      isGuard(node) ||
      Array.some(childNodes(node, sourceCode.visitorKeys), (child) => {
        return holdsGuard(isGuard, child);
      })
    );
  };

  return Option.exists(bindingOf(references, read.object), (variable) => {
    /**
     * Whether a node is the declared array.
     */
    const isBinding = (node: ESTree.Node) => {
      return Option.contains(bindingOf(references, node), variable);
    };

    const isGuard = pipe(appliesGuard(references, exactPaths, isBinding), Predicate.or(pipe(appliesGuard(references, LEAST_TUPLE_GUARDS, isBinding), Predicate.and(coversIndex(index)))));

    return Option.exists(Array.head(variable.defs), (definition) => {
      return holdsGuard(isGuard, enclosingBoundary(definition.node));
    });
  });
};

/**
 * Whether a member expression is the target of a write: assigned, updated, deleted or the target of a `for` loop.
 */
const isWriteTarget = (member: ESTree.MemberExpression): boolean => {
  return Match.value(member.parent).pipe(
    Match.discriminator('type')('AssignmentExpression', ({ left }) => {
      return left === member;
    }),
    Match.discriminator('type')('UpdateExpression', Function.constTrue),
    Match.discriminator('type')('UnaryExpression', ({ operator }) => {
      return operator === 'delete';
    }),
    Match.discriminator('type')('ForInStatement', 'ForOfStatement', ({ left }) => {
      return left === member;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The number literal key a member expression reads, `0` of `x[0]`; none for a write and for any other key.
 */
const numericIndex = (member: ESTree.MemberExpression): Option.Option<number> => {
  if (!member.computed || isWriteTarget(member)) {
    return Option.none();
  }

  return Match.value(member.property).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return Option.liftPredicate(value, Predicate.isNumber);
    }),
    Match.orElse(Option.none<number>),
  );
};

/**
 * Rejects reading an element of an array by a number literal index (`rest[0]`, `line.split(',')[1]`) where the array is
 * known: the result of an `Array` function of `effect` that returns an array (not a tuple, as `Array.splitAt` does), of
 * `String.split` or of a native method that returns an array (not the match array of `match` or `exec`), or a `const`
 * bound to one. Such a read is typed as an element that may be missing, which `noUncheckedIndexedAccess` surfaces as
 * `undefined` and the read then hides. Read it with `Array.head` or `Array.get`, which return an `Option`, with
 * `Array.headNonEmpty` after `Array.isReadonlyArrayNonEmpty` or `Predicate.isTupleOfAtLeast`, with `Tuple.get` for an
 * element of a tuple, or destructure a call's tuple result. An array narrowed by `Predicate.isTupleOf`, by
 * `Predicate.isTupleOfAtLeast` for an index below its length (data-first or data-last; a guard as a pipe step narrows
 * nothing), or for the first element by
 * `Array.isReadonlyArrayNonEmpty` or `Array.isArrayNonEmpty`, in the function that declares it is not reported. That
 * check is not flow-sensitive: a guard anywhere in the function covers every read, so `if (!Predicate.isTupleOf(p, 2)) {
 * p[0] }` is a known false negative.
 */
export const noArrayIndexRead = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      MemberExpression: (node) => {
        const unguarded = Option.exists(numericIndex(node), (index) => {
          return isKnownArray(references, node.object, []) && !isNarrowed(references, node, index);
        });

        if (unguarded) {
          context.report({
            messageId: 'indexRead',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow reading an element of a known array by a number literal index; read it with Array.head, Array.get or a tuple guard.',
    },
    messages: {
      indexRead:
        'Do not read an array element by index. Use `Array.head(array)` or `Array.get(array, index)`, which return an `Option`, `Array.headNonEmpty` after `Array.isReadonlyArrayNonEmpty` or `Predicate.isTupleOfAtLeast`, `Tuple.get` for an element of a tuple, or destructure a call that returns a tuple, such as `Array.splitAt`.',
    },
    type: 'suggestion',
  },
});
