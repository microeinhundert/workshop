import { Array, Function, Match, Option, Result } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { isKnownEvidenceExpression } from './expression-evidence.ts';
import { localFunctionForCall, stableConstInitializer, variableTypeAnnotation } from './local-definitions.ts';
import { resolveVariable } from './scope.ts';
import type { TypeEnvironment } from './type-environment.ts';
import { unwrapTypedExpression } from './typed-wrappers.ts';
import { classifyUnsafeDictionaryValue } from './unsafe-dictionary.ts';

/**
 * Source and type environment of the file whose call arguments are inspected.
 */
interface EvidenceContext {
  readonly environment: TypeEnvironment;
  readonly sourceCode: SourceCode;
}

/**
 * Whether a binding was already followed on the way to the current expression.
 */
const isVisited = (visited: readonly Variable[], variable: Variable): boolean => {
  return Array.some(visited, (candidate) => {
    return candidate === variable;
  });
};

/**
 * Whether an expression has a syntactically established value, directly or through a chain of stable `const` bindings.
 */
export const hasKnownEvidence = (sourceCode: SourceCode, expression: ESTree.Expression, visited: readonly Variable[] = []): boolean => {
  if (isKnownEvidenceExpression(expression)) {
    return true;
  }

  return Match.value(unwrapTypedExpression(expression)).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(resolveVariable(sourceCode, identifier), (variable) => {
        if (isVisited(visited, variable)) {
          return false;
        }

        return Option.exists(stableConstInitializer(variable), (initializer) => {
          return hasKnownEvidence(sourceCode, initializer, [...visited, variable]);
        });
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a type tells more than an unsafe escape hatch would.
 */
const hasInformativeType = (type: ESTree.TSType, environment: TypeEnvironment): boolean => {
  return Option.isNone(classifyUnsafeDictionaryValue(type, environment));
};

/**
 * A stable `const` initializer to inspect next, with the bindings followed to reach it.
 */
interface NextInitializer {
  readonly expression: ESTree.Expression;
  readonly visited: readonly Variable[];
}

/**
 * Where a binding passed as an argument leads: its stable `const` initializer, or, failing that, whether it settles as known.
 * An informative annotation settles as known; an unresolved, revisited or reassignable binding settles as unknown.
 */
const bindingEvidenceStep = (evidence: EvidenceContext, identifier: ESTree.IdentifierReference, visited: readonly Variable[]): Result.Result<NextInitializer, boolean> => {
  const variable = Option.filter(resolveVariable(evidence.sourceCode, identifier), (candidate) => {
    return !isVisited(visited, candidate);
  });

  if (Option.isNone(variable)) {
    return Result.fail(false);
  }

  const annotation = variableTypeAnnotation(evidence.sourceCode, variable.value);

  if (Option.isSome(annotation)) {
    return Result.fail(hasInformativeType(annotation.value.typeAnnotation, evidence.environment));
  }

  const next = Option.map(stableConstInitializer(variable.value), (expression) => {
    return {
      expression,
      visited: [...visited, variable.value],
    };
  });

  return Result.fromOption(next, Function.constFalse);
};

/**
 * Whether a call's local callee declares an informative return type.
 */
const hasInformativeReturnType = (evidence: EvidenceContext, call: ESTree.CallExpression): boolean => {
  const returnType = Option.flatMap(localFunctionForCall(evidence.sourceCode, call.callee), (owner) => {
    return Option.fromNullishOr(owner.returnType);
  });

  return Option.exists(returnType, (annotation) => {
    return hasInformativeType(annotation.typeAnnotation, evidence.environment);
  });
};

/**
 * Whether an argument already carries type evidence: an informative assertion, return type or annotation, or a known value.
 */
export const hasKnownCallArgumentEvidence = (evidence: EvidenceContext, expression: ESTree.Expression, visited: readonly Variable[] = []): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('ParenthesizedExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', (wrapper) => {
      return hasKnownCallArgumentEvidence(evidence, wrapper.expression, visited);
    }),
    Match.discriminator('type')('TSAsExpression', 'TSTypeAssertion', (assertion) => {
      return hasInformativeType(assertion.typeAnnotation, evidence.environment);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return hasInformativeReturnType(evidence, call);
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Result.match(bindingEvidenceStep(evidence, identifier, visited), {
        onFailure: Function.identity,
        onSuccess: (next) => {
          return hasKnownCallArgumentEvidence(evidence, next.expression, next.visited);
        },
      });
    }),
    Match.orElse((other) => {
      return isKnownEvidenceExpression(other);
    }),
  );
};
