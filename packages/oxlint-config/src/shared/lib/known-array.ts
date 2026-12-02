import { Array, Boolean, Data, Function, HashSet, Match, Option } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { arrayMethodTarget } from './array-method.ts';
import { identifierName } from './effect-source-scope.ts';
import { pipeCall } from './pipe-calls.ts';
import { globalReferences, isReferenceStartingWith, isReferenceTo, packageReferences, referencePath, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName } from './static-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { constInitializer, isReassigned } from './variable-bindings.ts';

/**
 * How much evidence a rule needs before it takes an expression for an array. One question, "is this known to be an
 * array", is asked with the strictness the rule can live with: a rule that reports on the array as such wants every
 * trace of one ({@link ARRAY_BY_LOCAL_EVIDENCE}), a rule that reports on reading an element wants only results that
 * type as an array rather than a tuple ({@link ARRAY_BY_RESULT_TYPE}).
 */
export interface ArrayStrictness {
  /**
   * Whether a binding counts as an array from its declaration: a type annotation (parameters included) or a
   * destructured ESTree node property that holds an array (`arguments`, `params`).
   */
  readonly declarations: boolean;
  /**
   * Whether a call of an `Array` function of `effect` (data-first, curried or as the last step of a pipe) or of
   * `String.split` counts, except the functions that return a tuple.
   */
  readonly effectResults: boolean;
  /**
   * Whether an array literal counts as an array itself. Off, a literal reads like a tuple (`const pair = [a, b]`), and
   * counts only as the receiver of a method that returns an array.
   */
  readonly literals: boolean;
  /**
   * Whether a method named for returning an array (`map`, `filter`) counts whatever its receiver is. Off, the receiver
   * has to be a known array too.
   */
  readonly methodNames: boolean;
}

/**
 * Every local trace of an array counts: literals, annotated bindings, builders and methods on known arrays. For a rule
 * that reports on the array as such, such as comparing its `length`. Unknown receivers and `effect` results are not
 * arrays here.
 */
export const ARRAY_BY_LOCAL_EVIDENCE: ArrayStrictness = {
  declarations: true,
  effectResults: false,
  literals: true,
  methodNames: false,
};

/**
 * Only results that type as an array count: the results of `effect`'s `Array` functions, of `split` and of methods named
 * for returning one, and a `const` bound to those; not literals, which read like tuples, and not annotations. For a rule
 * that reports on reading an element, which a tuple types.
 */
export const ARRAY_BY_RESULT_TYPE: ArrayStrictness = {
  declarations: false,
  effectResults: true,
  literals: false,
  methodNames: true,
};

/**
 * The expression asked about: the bindings visited on the way to it end the search, which breaks cycles between aliases,
 * and whether an array literal counts as the array it is (`literal`).
 */
interface Subject {
  readonly literal: boolean;
  readonly node: ESTree.Argument;
  readonly visited: readonly Variable[];
}

/**
 * What the search reads from: the references of `effect` and of the globals, and the strictness asked for.
 */
interface Search {
  readonly effect: References;
  readonly globals: References;
  readonly strictness: ArrayStrictness;
}

/**
 * What local evidence says about an expression: decided outright, or as decided for the expression it derives from.
 */
type ArrayEvidence = Data.TaggedEnum<{
  readonly Decided: {
    readonly isArray: boolean;
  };
  readonly DerivedFrom: {
    readonly subject: Subject;
  };
}>;

/**
 * Constructors and the exhaustive matcher for {@link ArrayEvidence}.
 */
const { $match: matchArrayEvidence, Decided, DerivedFrom } = Data.taggedEnum<ArrayEvidence>();

/**
 * Methods that return an array whatever receiver they are called on, such as `String.prototype.split`.
 */
const ARRAY_PRODUCING_METHODS = HashSet.make('split');

/**
 * Methods named for returning an array, which a string and an `effect` module have too, so only the strictness that
 * trusts method names takes them for arrays on an unknown receiver.
 */
const ARRAY_NAMED_METHODS = HashSet.make('filter', 'flat', 'flatMap', 'map', 'toReversed', 'toSorted', 'toSpliced', 'with');

/**
 * Methods that return an array only when called on one, since a string has them too.
 */
const ARRAY_PRESERVING_METHODS = HashSet.make('concat', 'slice');

/**
 * Global functions that always return an array.
 */
const ARRAY_BUILDERS = ['Array.from', 'Array.of', 'Object.entries', 'Object.keys', 'Object.values'];

/**
 * The functions of `Array` whose result is a tuple, which a read by index types without an `undefined`.
 */
const TUPLE_RESULTS = ['Array.mapAccum', 'Array.partition', 'Array.separate', 'Array.span', 'Array.splitAt', 'Array.splitAtNonEmpty', 'Array.splitWhere', 'Array.unappend', 'Array.unprepend', 'Array.unzip'];

/**
 * Generic type names that denote arrays.
 */
const ARRAY_TYPE_NAMES = HashSet.make('Array', 'ReadonlyArray');

/**
 * Properties of an ESTree node that always hold an array: the `arguments` of a call and the `params` of a function.
 */
const NODE_ARRAY_PROPERTIES = HashSet.make('arguments', 'params');

/**
 * Whether a type annotation denotes an array or tuple, possibly readonly or parenthesized.
 */
const isArrayAnnotation = (type: ESTree.TSType): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSArrayType', 'TSTupleType', Function.constTrue),
    Match.discriminator('type')('TSParenthesizedType', ({ typeAnnotation }) => {
      return isArrayAnnotation(typeAnnotation);
    }),
    Match.discriminator('type')('TSTypeOperator', ({ operator, typeAnnotation }) => {
      return operator === 'readonly' && isArrayAnnotation(typeAnnotation);
    }),
    Match.discriminator('type')('TSTypeReference', ({ typeName }) => {
      return Option.exists(identifierName(typeName), (name) => {
        return HashSet.has(ARRAY_TYPE_NAMES, name);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Type annotation of the first annotated identifier that declares a binding.
 */
const bindingAnnotation = (variable: Variable): Option.Option<ESTree.TSType> => {
  return Array.findFirst(variable.identifiers, (identifier) => {
    return Option.map(Option.fromNullishOr(identifier.typeAnnotation), (annotation) => {
      return annotation.typeAnnotation;
    });
  });
};

/**
 * The property of a destructuring pattern that holds a binding, through its default (`{ key = fallback }`).
 */
const patternProperty = (name: ESTree.Node): ESTree.Node | null => {
  return Match.value(name.parent).pipe(
    Match.discriminator('type')('AssignmentPattern', ({ parent }) => {
      return parent;
    }),
    Match.orElse((holder) => {
      return holder;
    }),
  );
};

/**
 * Whether a node is a property of an object pattern named for an ESTree node property that holds an array.
 */
const isNodeArrayProperty = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Property', (property) => {
      return (
        property.parent.type === 'ObjectPattern' &&
        Option.exists(staticKeyName(property), (key) => {
          return HashSet.has(NODE_ARRAY_PROPERTIES, key);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a binding is destructured from a property that holds an array on an ESTree node (`({ arguments: args }) => …`,
 * `const { params } = node`), also with a default.
 */
const isNodeArrayBinding = (variable: Variable): boolean => {
  return Array.some(variable.defs, ({ name }) => {
    return Option.exists(Option.fromNullishOr(patternProperty(name)), isNodeArrayProperty);
  });
};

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
 * Whether a pipe ends in a step that reads as a function of `Array` or calls one.
 */
const isArrayPipe = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeCall(references, call), ({ steps }) => {
    return Option.exists(Array.last(steps), (step) => {
      return isArrayFunction(references, step) || isEffectArrayCall(references, step);
    });
  });
};

/**
 * Whether a call returns an array whatever its receiver: a global builder such as `Object.keys(…)`, a method such as
 * `split(…)`, and under the strictness that takes `effect` results, an `Array` function or a pipe ending in one.
 */
const isArrayBuilderCall = (search: Search, call: ESTree.CallExpression): boolean => {
  return Boolean.some([
    isReferenceTo(search.globals, call.callee, ARRAY_BUILDERS),
    Option.exists(arrayMethodTarget(call.callee), ({ name }) => {
      return HashSet.has(ARRAY_PRODUCING_METHODS, name);
    }),
    search.strictness.effectResults && isEffectArrayCall(search.effect, call),
    search.strictness.effectResults && isArrayPipe(search.effect, call),
  ]);
};

/**
 * Whether a method call returns an array without asking about its receiver: the strictness trusts method names, the
 * method is named for returning an array and its receiver is no reference of `effect` (`Option.map`, `Effect.filter`).
 */
const isTrustedMethodCall = (search: Search, { name, object }: { readonly name: string; readonly object: ESTree.Expression }): boolean => {
  return Boolean.every([search.strictness.methodNames, HashSet.has(ARRAY_NAMED_METHODS, name), Option.isNone(referencePath(search.effect, object))]);
};

/**
 * Evidence of a call: an array builder decides, a method that returns an array decides by name where the strictness
 * trusts that and otherwise derives from its receiver, and any other call decides nothing.
 */
const callEvidence = (search: Search, call: ESTree.CallExpression, subject: Subject): ArrayEvidence => {
  if (isArrayBuilderCall(search, call)) {
    return Decided({
      isArray: true,
    });
  }

  const method = Option.filter(arrayMethodTarget(call.callee), ({ name }) => {
    return HashSet.has(ARRAY_NAMED_METHODS, name) || HashSet.has(ARRAY_PRESERVING_METHODS, name);
  });

  if (Option.isNone(method)) {
    return Decided({
      isArray: false,
    });
  }

  if (isTrustedMethodCall(search, method.value)) {
    return Decided({
      isArray: true,
    });
  }

  return DerivedFrom({
    subject: {
      ...subject,
      literal: true,
      node: method.value.object,
    },
  });
};

/**
 * Evidence of a resolved, unvisited and never-reassigned binding: where the strictness reads declarations, its
 * declaration decides, otherwise its `const` initializer is derived from.
 */
const variableEvidence = (search: Search, variable: Variable, subject: Subject): ArrayEvidence => {
  if (search.strictness.declarations && isNodeArrayBinding(variable)) {
    return Decided({
      isArray: true,
    });
  }

  const annotation = search.strictness.declarations ? bindingAnnotation(variable) : Option.none();

  if (Option.isSome(annotation)) {
    return Decided({
      isArray: isArrayAnnotation(annotation.value),
    });
  }

  return Option.match(constInitializer(variable), {
    onNone: () => {
      return Decided({
        isArray: false,
      });
    },
    onSome: (initializer) => {
      return DerivedFrom({
        subject: {
          ...subject,
          node: initializer,
          visited: [...subject.visited, variable],
        },
      });
    },
  });
};

/**
 * Evidence of a binding that never reassigned and is not visited yet.
 */
const bindingEvidence = (search: Search, identifier: ESTree.IdentifierReference, subject: Subject): ArrayEvidence => {
  const variable = Option.filter(resolveVariable(search.effect.sourceCode, identifier), (candidate) => {
    return !Array.contains(subject.visited, candidate) && !isReassigned(candidate);
  });

  if (Option.isNone(variable)) {
    return Decided({
      isArray: false,
    });
  }

  return variableEvidence(search, variable.value, subject);
};

/**
 * Local evidence about whether an expression is an array: array literals, array builders, array-returning methods and
 * array bindings.
 */
const arrayEvidence = (search: Search, subject: Subject): ArrayEvidence => {
  return Match.value(unwrapSyntax(subject.node)).pipe(
    Match.discriminator('type')('ArrayExpression', () => {
      return Decided({
        isArray: subject.literal || search.strictness.literals,
      });
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return callEvidence(search, call, subject);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return bindingEvidence(search, identifier, subject);
    }),
    Match.orElse(() => {
      return Decided({
        isArray: false,
      });
    }),
  );
};

/**
 * Whether the evidence of a subject shows it is an array.
 */
const isArraySubject = (search: Search, subject: Subject): boolean => {
  return matchArrayEvidence(arrayEvidence(search, subject), {
    Decided: ({ isArray }) => {
      return isArray;
    },
    DerivedFrom: ({ subject: derived }) => {
      return isArraySubject(search, derived);
    },
  });
};

/**
 * Whether local evidence shows an expression is an array, with the strictness the calling rule needs: pass
 * {@link ARRAY_BY_LOCAL_EVIDENCE} or {@link ARRAY_BY_RESULT_TYPE} at the call, so the call says which of the two answers
 * the rule relies on. Unknown receivers and iterator pipelines are deliberately excluded.
 */
export const isKnownArray = (sourceCode: SourceCode, node: ESTree.Argument, strictness: ArrayStrictness): boolean => {
  return isArraySubject(
    {
      effect: packageReferences(sourceCode, 'effect'),
      globals: globalReferences(sourceCode),
      strictness,
    },
    {
      literal: false,
      node,
      visited: [],
    },
  );
};
