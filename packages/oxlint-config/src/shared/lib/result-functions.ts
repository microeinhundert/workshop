import { Array, Function, Match, Option, pipe } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { childNodes, type VisitorKeys } from './child-nodes.ts';
import { isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, packageReferences, referencePath, type References, typeReferences } from './references.ts';

/**
 * What a rule run reads names and types through: the references to the `effect` package for values and for types, and
 * the visitor keys that walk a function body.
 */
export interface Scope {
  readonly context: Context;
  readonly references: References;
  readonly typeReferences: References;
  readonly visitorKeys: VisitorKeys;
}

/**
 * The `Effect` constructors of a function that returns an effect.
 */
const EFFECT_FUNCTIONS: readonly string[] = ['Effect.fn', 'Effect.fnUntraced', 'Effect.fnUntracedEager'];

/**
 * The paths a type reference takes when it names the `Result` type, qualified or imported on its own.
 */
const RESULT_TYPES: readonly string[] = ['Result', 'Result.Result'];

/**
 * The `Result` functions that build or transform a `Result`, so that a function returning their call returns a
 * `Result`.
 */
const RESULT_CONSTRUCTORS: readonly string[] = [
  'Result.all',
  'Result.andThen',
  'Result.fail',
  'Result.filterOrFail',
  'Result.flatMap',
  'Result.flip',
  'Result.fromNullishOr',
  'Result.fromOption',
  'Result.gen',
  'Result.liftPredicate',
  'Result.map',
  'Result.mapBoth',
  'Result.mapError',
  'Result.orElse',
  'Result.succeed',
  'Result.tap',
  'Result.tapError',
  'Result.try',
  'Result.void',
  'Result.zip',
  'Result.zipWith',
];

/**
 * Whether a type annotation is `Result.Result<…>`, or `Result<…>` imported from `effect`.
 */
export const isResultType = (scope: Scope, type: ESTree.TSType): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeReference', ({ typeName }) => {
      return Option.exists(referencePath(scope.typeReferences, typeName), (path) => {
        return Array.contains(RESULT_TYPES, path);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is `Effect.fn` or `Effect.fnUntraced`.
 */
const isEffectConstructor = (scope: Scope, node: ESTree.Node): boolean => {
  return isReferenceTo(scope.references, node, EFFECT_FUNCTIONS);
};

/**
 * Whether a node is `Effect.fn('name')`, the call that takes the span name.
 */
const isNamedEffectConstructor = (scope: Scope, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isEffectConstructor(scope, node.callee);
};

/**
 * Whether an expression is a function built with `Effect.fn` or `Effect.fnUntraced`, with or without a span name.
 */
export const isEffectFunction = (scope: Scope, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isEffectConstructor(scope, callee) || isNamedEffectConstructor(scope, callee);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an expression builds a `Result`: a call of a `Result` constructor, or `Result.void`.
 */
const isResultExpression = (scope: Scope, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isReferenceTo(scope.references, callee, RESULT_CONSTRUCTORS);
    }),
    Match.orElse((node) => {
      return isReferenceTo(scope.references, node, RESULT_CONSTRUCTORS);
    }),
  );
};

/**
 * The expressions a statement or expression returns from the function around it, leaving the functions nested in it
 * out.
 */
const returnedFrom = (scope: Scope, node: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(node).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }): readonly ESTree.Node[] => {
      return Option.toArray(Option.fromNullishOr(argument));
    }),
    Match.when(isRuntimeFunction, Array.empty<ESTree.Node>),
    Match.orElse((other) => {
      return Array.flatMap(childNodes(other, scope.visitorKeys), (child) => {
        return returnedFrom(scope, child);
      });
    }),
  );
};

/**
 * The expressions a function body returns: the arguments of the `return` statements of a block, or an expression body.
 */
const returnedFromBody = (scope: Scope, body: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(body).pipe(
    Match.discriminator('type')('BlockStatement', (block) => {
      return returnedFrom(scope, block);
    }),
    Match.orElse((node): readonly ESTree.Node[] => {
      return Array.of(node);
    }),
  );
};

/**
 * The expressions a function returns.
 */
const returnedExpressions = (scope: Scope, fn: ESTree.Node): readonly ESTree.Node[] => {
  return pipe(
    Option.liftPredicate(fn, isRuntimeFunction),
    Option.flatMapNullishOr(({ body }) => {
      return body;
    }),
    Option.map((body) => {
      return returnedFromBody(scope, body);
    }),
    Option.getOrElse(Array.empty<ESTree.Node>),
  );
};

/**
 * Whether a function returns a `Result`: one of its returns is a call of a `Result` constructor.
 */
export const returnsResult = (scope: Scope, fn: ESTree.Node): boolean => {
  return Array.some(returnedExpressions(scope, fn), (expression) => {
    return isResultExpression(scope, expression);
  });
};

/**
 * The annotated return type of a function expression or declaration.
 */
export const annotatedReturnType = (value: ESTree.Node): Option.Option<ESTree.TSType> => {
  return pipe(
    Option.liftPredicate(value, isRuntimeFunction),
    Option.flatMap(({ returnType }) => {
      return Option.fromNullishOr(returnType?.typeAnnotation);
    }),
  );
};

/**
 * The scope a rule run reads names and types through.
 */
export const createScope = (context: Context): Scope => {
  return {
    context,
    references: packageAndGlobalReferences(context.sourceCode, 'effect'),
    typeReferences: typeReferences(packageReferences(context.sourceCode, 'effect')),
    visitorKeys: context.sourceCode.visitorKeys,
  };
};
