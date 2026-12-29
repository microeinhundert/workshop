import { Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isEffectFnCall } from '../../shared/lib/effect/effect-fn-body.ts';
import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { createScope, isForeignType, isResultType, REQUIRE_NAME, returnsResult, type Scope } from '../../shared/lib/effect/result-functions.ts';
import { annotatedReturnType } from '../../shared/lib/function-signatures.ts';
import { identifierName } from '../../shared/lib/identifier-name.ts';
import { isReferenceTo } from '../../shared/lib/references.ts';

/**
 * Whether an expression is an `Effect.gen(…)` call, or a `.pipe(…)` or
 * `pipe(…)` of one: a constant effect, not a function that builds one.
 */
const isEffectGenValue = (scope: Scope, expression: ESTree.Node): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.match(pipeCall(scope.references, call), {
        onNone: () => {
          return isReferenceTo(scope.references, call.callee, ['Effect.gen']);
        },
        onSome: ({ value }) => {
          return isEffectGenValue(scope, value);
        },
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The problem with the name of a function, as the message id that explains it.
 */
type NameProblem = 'requireOtherType' | 'requireWithoutResult' | 'resultWithoutRequire';

/**
 * The problem with a `require…` name given to a function that does
 * not return a `Result`: `problem` says what it returns instead.
 */
const misnamedRequire = (name: string, problem: NameProblem = 'requireWithoutResult'): Option.Option<NameProblem> => {
  return Option.liftPredicate(problem, () => {
    return REQUIRE_NAME.test(name);
  });
};

/**
 * The problem with the name of a function that returns a `Result`.
 */
const unrequiredResult = (name: string): Option.Option<NameProblem> => {
  return Option.liftPredicate<NameProblem>('resultWithoutRequire', () => {
    return !REQUIRE_NAME.test(name);
  });
};

/**
 * The problem with the name of a function whose return type is annotated: none when
 * the type is imported from another module, which may declare it as a `Result`.
 */
const annotatedProblem = (scope: Scope, name: string, returnType: ESTree.TSType): Option.Option<NameProblem> => {
  if (isResultType(scope, returnType)) {
    return unrequiredResult(name);
  }

  if (isForeignType(scope, returnType)) {
    return Option.none();
  }

  return misnamedRequire(name, 'requireOtherType');
};

/**
 * The problem with the name of a function that has no annotated return
 * type: it returns a `Result` when it returns a `Result` constructor call.
 */
const inferredProblem = (scope: Scope, name: string, value: ESTree.Node): Option.Option<NameProblem> => {
  if (!returnsResult(scope, value)) {
    return Option.none();
  }

  return unrequiredResult(name);
};

/**
 * The problem with the name given to a function: from the `Effect.fn` that builds
 * it, from its annotated return type, or from the `Result` it builds and returns.
 */
const nameProblem = (scope: Scope, name: string, value: ESTree.Node): Option.Option<NameProblem> => {
  if (isEffectFnCall(scope.references, value) || isEffectGenValue(scope, value)) {
    return misnamedRequire(name);
  }

  return Option.match(annotatedReturnType(value), {
    onNone: () => {
      return inferredProblem(scope, name, value);
    },
    onSome: (returnType) => {
      return annotatedProblem(scope, name, returnType);
    },
  });
};

/**
 * The problem with the name of a function that is a member of an object: only a `require…` name that does not fit is
 * one, because the keys of an object are often fixed by what reads it (the handlers of a `match`).
 */
const memberProblem = (scope: Scope, name: string, value: ESTree.Node): Option.Option<NameProblem> => {
  return Option.filter(nameProblem(scope, name, value), (problem) => {
    return problem !== 'resultWithoutRequire';
  });
};

/**
 * What a visitor found: the name a function is bound to, the function, and the node to report.
 */
interface Named {
  readonly name: Option.Option<string>;
  readonly node: ESTree.Node;
  readonly value: Option.Option<ESTree.Node>;
}

/**
 * How a name is judged against the function it is given to.
 */
type ProblemOf = (scope: Scope, name: string, value: ESTree.Node) => Option.Option<NameProblem>;

/**
 * Reports a function whose name does not fit what it returns.
 */
const reportNamed = (scope: Scope, { name, node, value }: Named, problemOf: ProblemOf): void => {
  const problem = Option.flatMap(name, (bound) => {
    return Option.flatMap(value, (fn) => {
      return problemOf(scope, bound, fn);
    });
  });

  Option.match(problem, {
    onNone: Function.constVoid,
    onSome: (messageId) => {
      scope.context.report({
        messageId,
        node,
      });
    },
  });
};

/**
 * Checks a function declaration, named by its identifier.
 */
const checkDeclaration = (scope: Scope, node: ESTree.Function): void => {
  reportNamed(
    scope,
    {
      name: Option.flatMap(Option.fromNullishOr(node.id), identifierName),
      node,
      value: Option.some(node),
    },
    nameProblem,
  );
};

/**
 * A class method or an object member: the key that names it and the function it holds.
 */
interface Member {
  readonly key: ESTree.Node;
  readonly value: ESTree.Node;
}

/**
 * Checks the function a class method or an object member holds, named by its key.
 */
const checkMember = (scope: Scope, { key, value }: Member, problemOf: ProblemOf): void => {
  reportNamed(
    scope,
    {
      name: identifierName(key),
      node: key,
      value: Option.some(value),
    },
    problemOf,
  );
};

/**
 * Checks the function a class field holds, named by its key.
 */
const checkField = (scope: Scope, { key, value }: ESTree.PropertyDefinition): void => {
  Option.match(Option.fromNullishOr(value), {
    onNone: Function.constVoid,
    onSome: (held) => {
      checkMember(
        scope,
        {
          key,
          value: held,
        },
        nameProblem,
      );
    },
  });
};

/**
 * Checks the function a variable is bound to, named by its identifier.
 */
const checkDeclarator = (scope: Scope, { id, init }: ESTree.VariableDeclarator): void => {
  reportNamed(
    scope,
    {
      name: identifierName(id),
      node: id,
      value: Option.fromNullishOr(init),
    },
    nameProblem,
  );
};

/**
 * Keeps `require…` for functions that return a `Result` and for no others. A function bound to a name (a declaration,
 * a `const`, a class method or a class field) is reported when:
 *
 * - it returns a `Result` and is not named `require<What>`: it is annotated `Result.Result<…>` (or
 *   `Result<…>` imported from `effect`, or a type alias of the module that stands for one), or, without
 *   an annotation, one of its returns is a call of a `Result` constructor (`Result.gen`, `Result.fail`,
 *   `Result.map(result, f)`, …; a dual one only in its data-first form, since `Result.map(f)` returns a
 *   function), a `Result` value (`Result.void`) or a call of a `require…` function or method;
 * - it is named `require<What>` and is built with `Effect.fn`, `Effect.fnUntraced` or
 *   `Effect.fnUntracedEager`, is bound to an `Effect.gen(…)` effect or a `.pipe(…)` of one, or is
 *   annotated with a type other than `Result`. A plain `require…` function (not built with `Effect.fn`)
 *   without an annotation is never reported, nor one annotated with a type imported from another
 *   module, whose declaration may be an alias of `Result` that a rule linting one file cannot read.
 *
 * A member of an object is checked only for the second problem, because the keys
 * of an object are often fixed by what reads it (the handlers of a `match`).
 */
export const resultFunctionName = defineRule({
  create: (context) => {
    const scope = createScope(context);

    return {
      FunctionDeclaration: (node) => {
        checkDeclaration(scope, node);
      },
      MethodDefinition: (node) => {
        checkMember(scope, node, nameProblem);
      },
      Property: (node) => {
        checkMember(scope, node, memberProblem);
      },
      PropertyDefinition: (node) => {
        checkField(scope, node);
      },
      VariableDeclarator: (node) => {
        checkDeclarator(scope, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Name a function that returns a `Result` `require…` (found by its annotation or its returned `Result` calls), and report a `require…` function built with `Effect.fn` or annotated with another type.',
    },
    messages: {
      requireOtherType: 'A `require…` function returns a `Result`. This one is annotated with another type: name it for what it does (`load…`, `read…`, `check…`).',
      requireWithoutResult: 'A `require…` function returns a `Result`. This one is an effect (an `Effect.fn` function, an `Effect.gen` value or a pipe of one): name it for what it does (`load…`, `read…`, `check…`).',
      resultWithoutRequire: 'A function that returns a `Result` is named `require<What>`. Rename it.',
    },
    type: 'suggestion',
  },
});
