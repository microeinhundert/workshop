import { Array, Function, Match, Option, pipe } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

import { childNodes, type VisitorKeys } from './child-nodes.ts';
import { identifierName } from './effect-source-scope.ts';
import { isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, packageReferences, referencePath, type References, typeReferences } from './references.ts';
import { isImportBinding } from './scope.ts';
import { createTypeAliasEnvironment, resolvedTypeMatches, type TypeAliasEnvironment } from './type-alias-resolution.ts';

/**
 * What a rule run reads names and types through: the references to the `effect` package for values and for types, the
 * type aliases of the module, and the visitor keys that walk a function body.
 */
export interface Scope {
  readonly context: Context;
  readonly references: References;
  readonly typeAliases: TypeAliasEnvironment;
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
 * The exports of `effect`'s `Result` module that are a `Result` themselves, so that a function returning one returns a
 * `Result`.
 */
const RESULT_VALUES: readonly string[] = ['Result.Do', 'Result.failVoid', 'Result.succeedNone', 'Result.void'];

/**
 * The functions of `effect`'s `Result` module that produce a `Result`, so that a function returning a call of one
 * returns a `Result`. With {@link RESULT_VALUES} it is the list of `Result.ts` in the installed `effect`, less the
 * guards, getters and matchers.
 */
const RESULT_CONSTRUCTORS: readonly string[] = [
  'Result.all',
  'Result.andThen',
  'Result.bind',
  'Result.bindTo',
  'Result.fail',
  'Result.filterOrFail',
  'Result.flatMap',
  'Result.flip',
  'Result.fromNullishOr',
  'Result.fromOption',
  'Result.gen',
  'Result.let',
  'Result.liftPredicate',
  'Result.map',
  'Result.mapBoth',
  'Result.mapError',
  'Result.orElse',
  'Result.succeed',
  'Result.succeedSome',
  'Result.tap',
  'Result.transposeMapOption',
  'Result.transposeOption',
  'Result.try',
];

/**
 * The dual `Result` constructors with the number of arguments of their data-first form. A call with fewer arguments is
 * the data-last form, which returns a function that takes the `Result`, not a `Result`: `Result.map(f)`.
 */
const DATA_FIRST_ARITIES: readonly (readonly [string, number])[] = [
  ['Result.andThen', 2],
  ['Result.bind', 3],
  ['Result.bindTo', 2],
  ['Result.filterOrFail', 3],
  ['Result.flatMap', 2],
  ['Result.fromNullishOr', 2],
  ['Result.fromOption', 2],
  ['Result.let', 3],
  ['Result.liftPredicate', 3],
  ['Result.map', 2],
  ['Result.mapBoth', 2],
  ['Result.mapError', 2],
  ['Result.orElse', 2],
  ['Result.tap', 2],
  ['Result.transposeMapOption', 2],
];

/**
 * Whether a type annotation is `Result.Result<…>`, or `Result<…>` imported from `effect`, written out or through a type
 * alias of the module (`type DeployResult = Result.Result<Deploy, Refused>`).
 */
export const isResultType = (scope: Scope, type: ESTree.TSType): boolean => {
  return resolvedTypeMatches(type, scope.typeAliases, (resolved) => {
    return Match.value(resolved).pipe(
      Match.discriminator('type')('TSTypeReference', ({ typeName }) => {
        return isReferenceTo(scope.typeReferences, typeName, RESULT_TYPES);
      }),
      Match.orElse(Function.constFalse),
    );
  });
};

/**
 * The identifier a type name starts with: the name itself, or the leftmost name of a qualified one (`Models` of
 * `Models.Deploy.Result`); none for `this`.
 */
const leftmostName = (typeName: ESTree.TSTypeName): Option.Option<ESTree.IdentifierReference> => {
  return Match.value(typeName).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier);
    }),
    Match.discriminator('type')('TSQualifiedName', ({ left }) => {
      return leftmostName(left);
    }),
    Match.orElse(Option.none<ESTree.IdentifierReference>),
  );
};

/**
 * Whether the name of a type reference is imported from another module than `effect`, itself or, for a qualified name,
 * the namespace it starts with (`import type * as Models from './models.ts'` then `Models.DeployResult`).
 */
const isForeignName = (scope: Scope, typeName: ESTree.TSTypeName): boolean => {
  return Option.exists(leftmostName(typeName), (identifier) => {
    return isImportBinding(scope.context.sourceCode, identifier) && Option.isNone(referencePath(scope.typeReferences, identifier));
  });
};

/**
 * Whether a type annotation names, written out or through a type alias of the module, a type imported from another
 * module than `effect`: an alias declared there may be a `Result`, which a rule linting one file cannot see.
 */
export const isForeignType = (scope: Scope, type: ESTree.TSType): boolean => {
  return resolvedTypeMatches(type, scope.typeAliases, (resolved) => {
    return Match.value(resolved).pipe(
      Match.discriminator('type')('TSTypeReference', ({ typeName }) => {
        return isForeignName(scope, typeName);
      }),
      Match.orElse(Function.constFalse),
    );
  });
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
 * The name of a function that returns a `Result`: `require` and a CapitalCase word.
 */
export const REQUIRE_NAME = /^require[A-Z]/u;

/**
 * Whether a node is an identifier named `require…`.
 */
const isRequireName = (node: ESTree.Node): boolean => {
  return Option.exists(identifierName(node), (name) => {
    return REQUIRE_NAME.test(name);
  });
};

/**
 * Whether a callee is a function or a method named `require…`: `requireAttachedReference(…)` or
 * `composition.requireAttachedReference(…)`.
 */
const isRequireCallee = (callee: ESTree.Node): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', isRequireName),
    Match.discriminator('type')('MemberExpression', ({ computed, property }) => {
      return !computed && isRequireName(property);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a call of a `Result` constructor is the data-last form of a dual one, which returns a function.
 */
const isDataLastCall = (scope: Scope, { arguments: args, callee }: ESTree.CallExpression): boolean => {
  return Array.some(DATA_FIRST_ARITIES, ([name, arity]) => {
    return args.length < arity && isReferenceTo(scope.references, callee, [name]);
  });
};

/**
 * Whether a call is of a `Result` constructor, and of a dual one only in its data-first form.
 */
const isConstructorCall = (scope: Scope, call: ESTree.CallExpression): boolean => {
  return isReferenceTo(scope.references, call.callee, RESULT_CONSTRUCTORS) && !isDataLastCall(scope, call);
};

/**
 * Whether an expression builds a `Result`: a call of a `Result` constructor (in its data-first form when it is dual), a
 * `Result` value such as `Result.void`, or a call of a `require…` function or method, which returns a `Result` itself.
 * A bare reference to a constructor (`return Result.map`) is a function, not a `Result`.
 */
const isResultExpression = (scope: Scope, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return isConstructorCall(scope, call) || isRequireCallee(call.callee);
    }),
    Match.orElse((node) => {
      return isReferenceTo(scope.references, node, RESULT_VALUES);
    }),
  );
};

/**
 * The expressions a statement or expression returns from the function around it, leaving the functions nested in it
 * out.
 */
const returnedFrom = (scope: Pick<Scope, 'visitorKeys'>, node: ESTree.Node): readonly ESTree.Node[] => {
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
const returnedFromBody = (scope: Pick<Scope, 'visitorKeys'>, body: ESTree.Node): readonly ESTree.Node[] => {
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
 * The expressions a function returns, leaving the functions nested in it out; none for a node that is not a function.
 */
export const returnedExpressions = (scope: Pick<Scope, 'visitorKeys'>, fn: ESTree.Node): readonly ESTree.Node[] => {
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
 * Whether a function returns a `Result`: one of its returns is a call of a `Result` constructor or of a `require…`
 * function.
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
    Option.flatMapNullishOr(({ returnType }) => {
      return returnType?.typeAnnotation;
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
    typeAliases: createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys),
    typeReferences: typeReferences(packageReferences(context.sourceCode, 'effect')),
    visitorKeys: context.sourceCode.visitorKeys,
  };
};
