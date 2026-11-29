import { Array, HashSet, Option, Predicate } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { type FunctionSignature, functionSignatureVisitor } from '../../shared/lib/function-signatures.ts';
import { createTypeAliasEnvironment, keywordMatcher, type ResolvedTypeMatcher, resolvedTypeMatches } from '../../shared/lib/type-alias-resolution.ts';

/**
 * Promise types whose settled value counts as the returned value.
 */
const PROMISE_TYPES = HashSet.make('Promise', 'PromiseLike');

/**
 * Matches `unknown`, alone, parenthesized or in a union.
 */
const UNKNOWN_TYPE = keywordMatcher('TSUnknownKeyword');

/**
 * Matches `unknown` and promises of `unknown`.
 */
const UNKNOWN_RESULT: ResolvedTypeMatcher = (type, matches) => {
  if (UNKNOWN_TYPE(type, matches)) {
    return true;
  }

  if (type.type !== 'TSTypeReference' || type.typeName.type !== 'Identifier' || !HashSet.has(PROMISE_TYPES, type.typeName.name)) {
    return false;
  }

  return Option.exists(Array.head(type.typeArguments?.params ?? []), matches);
};

/**
 * Bans function contracts that return unknown instead of a parsed domain type.
 */
export const noUnknownReturns = defineRule({
  create: (context) => {
    const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);

    /**
     * Reports a return type annotation that resolves to `unknown` or a promise of it.
     */
    const checkReturnType = ({ returnType }: FunctionSignature) => {
      if (Predicate.isNullish(returnType) || !resolvedTypeMatches(returnType.typeAnnotation, environment, UNKNOWN_RESULT)) {
        return;
      }

      context.report({
        messageId: 'unknownReturn',
        node: returnType.typeAnnotation,
      });
    };

    return functionSignatureVisitor(checkReturnType);
  },
  meta: {
    docs: {
      description: 'Disallow functions whose explicit return contract is unknown or Promise<unknown>.',
    },
    messages: {
      unknownReturn: 'This function exposes `unknown` to its caller. Parse the value at its boundary and return a named domain type.',
    },
    type: 'problem',
  },
});
