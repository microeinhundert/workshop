import { Array, Data, HashSet, Option } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { resolveVariable } from './scope.ts';

/**
 * Syntax-only wrappers around an expression: parentheses, optional chains and type-level annotations.
 */
type SyntaxWrapper = ESTree.ChainExpression | ESTree.ParenthesizedExpression | ESTree.TSAsExpression | ESTree.TSNonNullExpression | ESTree.TSSatisfiesExpression | ESTree.TSTypeAssertion;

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
  readonly Decided: { readonly isArray: boolean };
  readonly DerivedFrom: { readonly source: ESTree.Argument; readonly visited: readonly Variable[] };
}>;

/**
 * Constructors and the exhaustive matcher for {@link ArrayEvidence}.
 */
const { $match: matchArrayEvidence, Decided, DerivedFrom } = Data.taggedEnum<ArrayEvidence>();

/**
 * Node types that wrap an expression without changing its runtime value.
 */
const SYNTAX_WRAPPER_TYPES = HashSet.make('ChainExpression', 'ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion');

/**
 * Array methods whose result is again an array when called on an array.
 */
const ARRAY_RETURNING_METHODS = HashSet.make('concat', 'filter', 'flatMap', 'map', 'slice', 'toReversed', 'toSorted', 'toSpliced');

/**
 * Generic type names that denote arrays.
 */
const ARRAY_TYPE_NAMES = HashSet.make('Array', 'ReadonlyArray');

/**
 * Whether a node only wraps another expression syntactically.
 */
export const isSyntaxWrapper = (node: ESTree.Node): node is SyntaxWrapper => {
  return HashSet.has(SYNTAX_WRAPPER_TYPES, node.type);
};

/**
 * Expression inside all syntax-only wrappers, as inspected for array methods and accumulator references.
 */
export const unwrapArrayExpression = (node: ESTree.Argument): ESTree.Argument => {
  if (isSyntaxWrapper(node)) {
    return unwrapArrayExpression(node.expression);
  }

  return node;
};

/**
 * Local binding an expression names, resolved by scope rather than by identifier spelling.
 */
export const resolveArrayBinding = (sourceCode: SourceCode, node: ESTree.Argument): Option.Option<Variable> => {
  const expression = unwrapArrayExpression(node);

  if (expression.type !== 'Identifier') {
    return Option.none();
  }

  return resolveVariable(sourceCode, expression);
};

/**
 * Statically named method a call target accesses, including computed string literals, without evaluating expressions.
 */
export const arrayMethodTarget = (node: ESTree.Argument): Option.Option<ArrayMethodTarget> => {
  const expression = unwrapArrayExpression(node);

  if (expression.type !== 'MemberExpression') {
    return Option.none();
  }

  return Option.map(memberName(expression), (name) => {
    return { name, object: expression.object };
  });
};

/**
 * Whether a type annotation denotes an array or tuple, possibly readonly or parenthesized.
 */
const isArrayAnnotation = (type: ESTree.TSType): boolean => {
  if (type.type === 'TSArrayType' || type.type === 'TSTupleType') {
    return true;
  }

  if (type.type === 'TSParenthesizedType' || (type.type === 'TSTypeOperator' && type.operator === 'readonly')) {
    return isArrayAnnotation(type.typeAnnotation);
  }

  return type.type === 'TSTypeReference' && type.typeName.type === 'Identifier' && HashSet.has(ARRAY_TYPE_NAMES, type.typeName.name);
};

/**
 * Whether a binding is assigned again after its declaration.
 */
export const isReassigned = (variable: Variable): boolean => {
  return Array.some(variable.references, (reference) => {
    return reference.isWrite() && !reference.init;
  });
};

/**
 * Initializer of a binding declared once by `const name = initializer`.
 */
export const constInitializer = (variable: Variable): Option.Option<ESTree.Expression> => {
  return Array.findFirst(variable.defs, (definition) => {
    const { node } = definition;

    if (node.type !== 'VariableDeclarator' || definition.type !== 'Variable' || node.id.type !== 'Identifier' || node.init === null) {
      return Option.none();
    }

    if (node.parent.type !== 'VariableDeclaration' || node.parent.kind !== 'const') {
      return Option.none();
    }

    return Option.some(node.init);
  });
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
 * Whether a binding is one of the given bindings, compared by identity.
 */
export const isAmongVariables = (variables: readonly Variable[], variable: Variable): boolean => {
  return Array.some(variables, (candidate) => {
    return candidate === variable;
  });
};

/**
 * Evidence of an array method call: an array-returning method derives from its receiver; any other call decides nothing.
 */
const callEvidence = (call: ESTree.CallExpression, visited: readonly Variable[]): ArrayEvidence => {
  const method = Option.filter(arrayMethodTarget(call.callee), (target) => {
    return HashSet.has(ARRAY_RETURNING_METHODS, target.name);
  });

  if (Option.isNone(method)) {
    return Decided({ isArray: false });
  }

  return DerivedFrom({ source: method.value.object, visited });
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
    return Decided({ isArray: false });
  }

  const annotation = bindingAnnotation(variable.value);

  if (Option.isSome(annotation)) {
    return Decided({ isArray: isArrayAnnotation(annotation.value) });
  }

  return Option.match(constInitializer(variable.value), {
    onNone: () => {
      return Decided({ isArray: false });
    },
    onSome: (initializer) => {
      return DerivedFrom({ source: initializer, visited: [...visited, variable.value] });
    },
  });
};

/**
 * Local evidence about whether an expression is an array: array literals, array-returning methods and array bindings.
 */
const arrayEvidence = (sourceCode: SourceCode, node: ESTree.Argument, visited: readonly Variable[]): ArrayEvidence => {
  const expression = unwrapArrayExpression(node);

  if (expression.type === 'ArrayExpression') {
    return Decided({ isArray: true });
  }

  if (expression.type === 'CallExpression') {
    return callEvidence(expression, visited);
  }

  if (expression.type === 'Identifier') {
    return bindingEvidence(sourceCode, expression, visited);
  }

  return Decided({ isArray: false });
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
