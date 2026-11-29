import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { parameterBindingName, parameterTypeAnnotation } from '../../shared/lib/function-parameters.ts';
import { type FunctionSignature, functionSignatureVisitor } from '../../shared/lib/function-signatures.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { createTypeAliasEnvironment, keywordMatcher, resolvedTypeMatches } from '../../shared/lib/type-alias-resolution.ts';

/**
 * Matches `unknown`, alone, parenthesized, in a union, through a local alias or inside a transparent wrapper.
 */
const UNKNOWN_TYPE = keywordMatcher('TSUnknownKeyword');

/**
 * Whether a signature's return type is a type predicate about the named parameter.
 */
const isTypePredicateSubject = (signature: FunctionSignature, parameterName: string): boolean => {
  const predicate = signature.returnType?.typeAnnotation;

  return predicate?.type === 'TSTypePredicate' && isIdentifierNamed(predicate.parameterName, parameterName);
};

/**
 * Disallows unknown inputs except explicitly named error-cause enrichment.
 */
export const noUnknownParameters = defineRule({
  create: (context) => {
    const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);

    /**
     * Reports a parameter annotated with `unknown` unless it is a `cause` or the subject of the signature's type predicate.
     */
    const checkParameter = (signature: FunctionSignature, parameter: ESTree.ParamPattern) => {
      const annotation = parameterTypeAnnotation(parameter);

      if (Option.isNone(annotation) || !resolvedTypeMatches(annotation.value.typeAnnotation, environment, UNKNOWN_TYPE)) {
        return;
      }

      const name = parameterBindingName(parameter, context.sourceCode);

      if (name === 'cause' || isTypePredicateSubject(signature, name)) {
        return;
      }

      context.report({
        data: {
          parameter: name,
        },
        messageId: 'unknownParameter',
        node: annotation.value.typeAnnotation,
      });
    };

    return functionSignatureVisitor((signature) => {
      Array.forEach(signature.params, (parameter) => {
        checkParameter(signature, parameter);
      });
    });
  },
  meta: {
    docs: {
      description: 'Disallow explicitly unknown function parameters except `cause` and type-predicate subjects; decode unknown input at its I/O boundary instead.',
    },
    messages: {
      unknownParameter: 'Parameter `{{parameter}}` leaves input unparsed. Accept a named domain type; run the expected schema or parser at the I/O boundary before calling this function.',
    },
    type: 'problem',
  },
});
