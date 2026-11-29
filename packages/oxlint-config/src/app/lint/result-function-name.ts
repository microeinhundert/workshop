import { Function, Match, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { identifierName } from '../../shared/lib/effect-source-scope.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The problem with the name of a function, as the message id that explains it.
 */
type NameProblem = 'requireWithoutResult' | 'resultWithoutRequire';

/**
 * The name of a function that returns a `Result`: `require` and a CapitalCase word.
 */
const REQUIRE_NAME = /^require[A-Z]/u;

/**
 * The `Effect` constructors of a function that returns an effect.
 */
const EFFECT_FUNCTIONS: readonly string[] = ['Effect.fn', 'Effect.fnUntraced', 'Effect.fnUntracedEager'];

/**
 * Whether a type annotation is `Result.Result<…>`.
 */
const isResultType = (type: ESTree.TSType): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeReference', ({ typeName }) => {
      return Match.value(typeName).pipe(
        Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
          return isIdentifierNamed(left, 'Result') && isIdentifierNamed(right, 'Result');
        }),
        Match.orElse(Function.constFalse),
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node is `Effect.fn` or `Effect.fnUntraced`.
 */
const isEffectConstructor = (references: References, node: ESTree.Node): boolean => {
  return isReferenceTo(references, node, EFFECT_FUNCTIONS);
};

/**
 * Whether a node is `Effect.fn('name')`, the call that takes the span name.
 */
const isNamedEffectConstructor = (references: References, node: ESTree.Node): boolean => {
  return node.type === 'CallExpression' && isEffectConstructor(references, node.callee);
};

/**
 * Whether an expression is a function built with `Effect.fn` or `Effect.fnUntraced`, with or without a span name.
 */
const isEffectFunction = (references: References, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isEffectConstructor(references, callee) || isNamedEffectConstructor(references, callee);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The annotated return type of a function expression or declaration.
 */
const annotatedReturnType = (value: ESTree.Node): Option.Option<ESTree.TSType> => {
  return pipe(
    Option.liftPredicate(value, isRuntimeFunction),
    Option.flatMap(({ returnType }) => {
      return Option.fromNullishOr(returnType?.typeAnnotation);
    }),
  );
};

/**
 * The problem with a `require…` name given to a function that does not return a `Result`.
 */
const misnamedRequire = (name: string): Option.Option<NameProblem> => {
  return Option.liftPredicate<NameProblem>('requireWithoutResult', () => {
    return REQUIRE_NAME.test(name);
  });
};

/**
 * The problem with the name of a function whose annotated return type is known.
 */
const annotatedProblem = (name: string, returnType: ESTree.TSType): Option.Option<NameProblem> => {
  if (!isResultType(returnType)) {
    return misnamedRequire(name);
  }

  return Option.liftPredicate<NameProblem>('resultWithoutRequire', () => {
    return !REQUIRE_NAME.test(name);
  });
};

/**
 * The problem with the name given to a function: from the `Effect.fn` that builds it, or from its annotated return
 * type; none for a function whose return type is not annotated.
 */
const nameProblem = (references: References, name: string, value: ESTree.Node): Option.Option<NameProblem> => {
  if (isEffectFunction(references, value)) {
    return misnamedRequire(name);
  }

  return Option.flatMap(annotatedReturnType(value), (returnType) => {
    return annotatedProblem(name, returnType);
  });
};

/**
 * Reports a function whose name does not fit what it returns.
 */
const report = (context: Context, problem: Option.Option<NameProblem>, node: ESTree.Node): void => {
  Option.match(problem, {
    onNone: Function.constVoid,
    onSome: (messageId) => {
      context.report({
        messageId,
        node,
      });
    },
  });
};

/**
 * Keeps `require…` for functions that return a `Result` and for no others: a function whose annotated return type is
 * `Result.Result<…>` is named `require<What>`, and a `require<What>` function returns a `Result`, never an effect (a
 * function built with `Effect.fn` or `Effect.fnUntraced`, or one annotated with another type). A function without an
 * annotated return type is checked only when `Effect.fn` builds it.
 */
export const resultFunctionName = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      FunctionDeclaration: (node) => {
        report(
          context,
          Option.flatMap(Option.fromNullishOr(node.id), ({ name }) => {
            return nameProblem(references, name, node);
          }),
          node,
        );
      },
      VariableDeclarator: ({ id, init }) => {
        report(
          context,
          Option.flatMap(Option.fromNullishOr(init), (value) => {
            return Option.flatMap(identifierName(id), (name) => {
              return nameProblem(references, name, value);
            });
          }),
          id,
        );
      },
    };
  },
  meta: {
    docs: {
      description: 'Name a function that returns a `Result` `require…`, and return a `Result` from every `require…` function.',
    },
    messages: {
      requireWithoutResult: 'A `require…` function returns a `Result`. This one returns an effect or another type: name it for what it does (`load…`, `read…`, `check…`).',
      resultWithoutRequire: 'A function that returns a `Result` is named `require<What>`. Rename it.',
    },
    type: 'suggestion',
  },
});
