import { Array, Data, Function, HashSet, Match, Option } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { identifierName } from './effect-source-scope.ts';
import { memberName } from './member-name.ts';
import { globalReferences, isReferenceTo } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName } from './static-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { constInitializer, isReassigned } from './variable-bindings.ts';

/**
 * Called member of an array method call: the method name and the receiver it is called on.
 */
export interface ArrayMethodTarget {
  readonly name: string;
  readonly object: ESTree.Expression;
}

/**
 * What local evidence says about an expression: decided outright, or as decided for the expression it derives from.
 * Bindings visited on the way to a source end the search, which breaks cycles between aliases.
 */
type ArrayEvidence = Data.TaggedEnum<{
  readonly Decided: {
    readonly isArray: boolean;
  };
  readonly DerivedFrom: {
    readonly source: ESTree.Argument;
    readonly visited: readonly Variable[];
  };
}>;

/**
 * Constructors and the exhaustive matcher for {@link ArrayEvidence}.
 */
const { $match: matchArrayEvidence, Decided, DerivedFrom } = Data.taggedEnum<ArrayEvidence>();

/**
 * Array methods whose result is again an array when called on an array.
 */
const ARRAY_RETURNING_METHODS = HashSet.make('concat', 'filter', 'flatMap', 'map', 'slice', 'toReversed', 'toSorted', 'toSpliced');

/**
 * Global functions that always return an array.
 */
const ARRAY_BUILDERS = ['Array.from', 'Array.of', 'Object.entries', 'Object.keys', 'Object.values'];

/**
 * Methods that return an array whatever receiver they are called on, such as `String.prototype.split`.
 */
const ARRAY_PRODUCING_METHODS = HashSet.make('split');

/**
 * Generic type names that denote arrays.
 */
const ARRAY_TYPE_NAMES = HashSet.make('Array', 'ReadonlyArray');

/**
 * Properties of an ESTree node that always hold an array: the `arguments` of a call, the `params` of a function, the
 * `elements` of an array expression or pattern.
 */
const NODE_ARRAY_PROPERTIES = HashSet.make('arguments', 'elements', 'params');

/**
 * Local binding an expression names, resolved by scope rather than by identifier spelling.
 */
export const resolveArrayBinding = (sourceCode: SourceCode, node: ESTree.Argument): Option.Option<Variable> => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return resolveVariable(sourceCode, identifier);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Statically named method a call target accesses, including computed string literals, without evaluating expressions.
 */
export const arrayMethodTarget = (node: ESTree.Argument): Option.Option<ArrayMethodTarget> => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.map(memberName(member), (name) => {
        return {
          name,
          object: member.object,
        };
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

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
 * Whether a call always returns an array: a global builder such as `Object.keys(…)` or `Array.from(…)`, or a method
 * such as `split(…)`.
 */
const isArrayBuilderCall = (sourceCode: SourceCode, call: ESTree.CallExpression): boolean => {
  return (
    isReferenceTo(globalReferences(sourceCode), call.callee, ARRAY_BUILDERS) ||
    Option.exists(arrayMethodTarget(call.callee), ({ name }) => {
      return HashSet.has(ARRAY_PRODUCING_METHODS, name);
    })
  );
};

/**
 * Evidence of a call: an array builder decides, an array-returning method derives from its receiver, and any other
 * call decides nothing.
 */
const callEvidence = (sourceCode: SourceCode, call: ESTree.CallExpression, visited: readonly Variable[]): ArrayEvidence => {
  if (isArrayBuilderCall(sourceCode, call)) {
    return Decided({
      isArray: true,
    });
  }

  const method = Option.filter(arrayMethodTarget(call.callee), (target) => {
    return HashSet.has(ARRAY_RETURNING_METHODS, target.name);
  });

  if (Option.isNone(method)) {
    return Decided({
      isArray: false,
    });
  }

  return DerivedFrom({
    source: method.value.object,
    visited,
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
 * Evidence of a resolved, unvisited and never-reassigned binding: its type annotation decides, otherwise its `const`
 * initializer is derived from.
 */
const variableEvidence = (variable: Variable, visited: readonly Variable[]): ArrayEvidence => {
  const annotation = bindingAnnotation(variable);

  if (isNodeArrayBinding(variable)) {
    return Decided({
      isArray: true,
    });
  }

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
        source: initializer,
        visited: [...visited, variable],
      });
    },
  });
};

/**
 * Evidence of a binding: its type annotation decides, otherwise a never-reassigned `const` derives from its initializer.
 */
const bindingEvidence = (sourceCode: SourceCode, identifier: ESTree.IdentifierReference, visited: readonly Variable[]): ArrayEvidence => {
  const variable = Option.filter(resolveVariable(sourceCode, identifier), (candidate) => {
    return (
      !Array.some(visited, (visitedVariable) => {
        return visitedVariable === candidate;
      }) && !isReassigned(candidate)
    );
  });

  if (Option.isNone(variable)) {
    return Decided({
      isArray: false,
    });
  }

  return variableEvidence(variable.value, visited);
};

/**
 * Local evidence about whether an expression is an array: array literals, array builders, array-returning methods and
 * array bindings.
 */
const arrayEvidence = (sourceCode: SourceCode, node: ESTree.Argument, visited: readonly Variable[]): ArrayEvidence => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('ArrayExpression', () => {
      return Decided({
        isArray: true,
      });
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return callEvidence(sourceCode, call, visited);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return bindingEvidence(sourceCode, identifier, visited);
    }),
    Match.orElse(() => {
      return Decided({
        isArray: false,
      });
    }),
  );
};

/**
 * Whether local evidence shows an expression is an array; unknown receivers and iterator pipelines are deliberately excluded.
 */
export const isKnownArrayExpression = (sourceCode: SourceCode, node: ESTree.Argument, visited: readonly Variable[] = []): boolean => {
  return matchArrayEvidence(arrayEvidence(sourceCode, node, visited), {
    Decided: ({ isArray }) => {
      return isArray;
    },
    DerivedFrom: ({ source, visited: derivedVisited }) => {
      return isKnownArrayExpression(sourceCode, source, derivedVisited);
    },
  });
};
