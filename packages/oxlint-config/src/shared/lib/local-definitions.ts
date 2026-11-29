import { Array, HashSet, Match, Option, Predicate } from 'effect';
import type { Definition, ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { parameterBindingName, parameterTypeAnnotation } from './function-parameters.ts';
import { resolveVariable } from './scope.ts';
import { unwrapTypedExpression } from './typed-wrappers.ts';
import { isReassigned } from './variable-bindings.ts';

/**
 * Function declaration, expression, overload or body-less signature, all of which declare parameters and a return type.
 */
export type FunctionLike = ESTree.ArrowFunctionExpression | ESTree.Function;

/**
 * Node types of function-like declarations and expressions.
 */
const FUNCTION_LIKE_TYPES = HashSet.make('ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression', 'TSDeclareFunction', 'TSEmptyBodyFunctionExpression');

/**
 * Whether a node is function-like.
 */
export const isFunctionLike = (node: ESTree.Node): node is FunctionLike => {
  return HashSet.has(FUNCTION_LIKE_TYPES, node.type);
};

/**
 * The only definition of a binding, or none when it is declared more than once.
 */
const singleDefinition = (variable: Variable): Option.Option<Definition> => {
  if (!Predicate.isTupleOf(variable.defs, 1)) {
    return Option.none();
  }

  return Array.head(variable.defs);
};

/**
 * Declarator of a binding defined once by a variable declaration.
 */
export const variableDeclarator = (variable: Variable): Option.Option<ESTree.VariableDeclarator> => {
  return Option.flatMap(singleDefinition(variable), ({ node, type }) => {
    if (type !== 'Variable' || node.type !== 'VariableDeclarator') {
      return Option.none();
    }

    return Option.some(node);
  });
};

/**
 * Initializer of a binding defined once by `const` and never reassigned.
 */
export const stableConstInitializer = (variable: Variable): Option.Option<ESTree.Expression> => {
  return Option.flatMap(variableDeclarator(variable), (declarator) => {
    if (Predicate.isNull(declarator.init) || declarator.parent.type !== 'VariableDeclaration' || declarator.parent.kind !== 'const' || isReassigned(variable)) {
      return Option.none();
    }

    return Option.some(declarator.init);
  });
};

/**
 * Function a binding is defined as: a function declaration, or a declarator initialized with a function expression.
 */
const definedFunction = (definition: Definition): Option.Option<FunctionLike> => {
  const { node } = definition;

  if (definition.type === 'FunctionName' && isFunctionLike(node)) {
    return Option.some(node);
  }

  if (definition.type !== 'Variable' || node.type !== 'VariableDeclarator' || Predicate.isNull(node.init)) {
    return Option.none();
  }

  return Option.liftPredicate(unwrapTypedExpression(node.init), isFunctionLike);
};

/**
 * Local function a callee refers to, written inline or bound once by name.
 */
export const localFunctionForCall = (sourceCode: SourceCode, callee: ESTree.Expression): Option.Option<FunctionLike> => {
  const unwrapped = unwrapTypedExpression(callee);

  if (isFunctionLike(unwrapped)) {
    return Option.some(unwrapped);
  }

  return Match.value(unwrapped).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.flatMap(Option.flatMap(resolveVariable(sourceCode, identifier), singleDefinition), definedFunction);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Type annotation of the parameter a definition declares, matched by the binding's name.
 */
const parameterAnnotation = (sourceCode: SourceCode, definition: Definition, name: string): Option.Option<ESTree.TSTypeAnnotation> => {
  const { node } = definition;

  if (definition.type !== 'Parameter' || !isFunctionLike(node)) {
    return Option.none();
  }

  const parameter = Array.findFirst(node.params, (candidate) => {
    return parameterBindingName(candidate, sourceCode) === name;
  });

  return Option.flatMap(parameter, parameterTypeAnnotation);
};

/**
 * Explicit type annotation of a binding defined once, as a variable or as a function parameter.
 */
export const variableTypeAnnotation = (sourceCode: SourceCode, variable: Variable): Option.Option<ESTree.TSTypeAnnotation> => {
  return Option.flatMap(singleDefinition(variable), (definition) => {
    const { node } = definition;

    if (definition.type === 'Variable' && node.type === 'VariableDeclarator' && node.id.type === 'Identifier') {
      return Option.fromNullishOr(node.id.typeAnnotation);
    }

    return parameterAnnotation(sourceCode, definition, variable.name);
  });
};
