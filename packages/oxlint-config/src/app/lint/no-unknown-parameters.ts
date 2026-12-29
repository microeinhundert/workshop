import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isCatchHandler } from '../../shared/lib/effect/catch-handlers.ts';
import { parameterBindingName, parameterTypeAnnotation } from '../../shared/lib/function-parameters.ts';
import { type FunctionSignature, functionSignatureVisitor } from '../../shared/lib/function-signatures.ts';
import { isIdentifierNamed } from '../../shared/lib/identifier-name.ts';
import { packageAndGlobalReferences } from '../../shared/lib/references.ts';
import { createTypeAliasEnvironment, matchesResolvedType, UNKNOWN_TYPE } from '../../shared/lib/type-alias-resolution.ts';

/**
 * Whether a signature's return type is a type predicate about the named parameter.
 */
const isTypePredicateSubject = (signature: FunctionSignature, parameterName: string): boolean => {
  const predicate = signature.returnType?.typeAnnotation;

  return predicate?.type === 'TSTypePredicate' && isIdentifierNamed(predicate.parameterName, parameterName);
};

/**
 * Disallows unknown inputs except explicitly named error-cause enrichment and the handler of the `catch`
 * option of `Effect.try` and `Effect.tryPromise`, which turns the `unknown` those calls hand it into a domain
 * failure, and the callback of a promise's `.catch(…)`, whose `unknown` parameter
 * `typescript/use-unknown-in-catch-callback-variable` requires (and `unicorn/catch-error-name` names `error`).
 */
export const noUnknownParameters = defineRule({
  create: (context) => {
    const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    /**
     * Reports a parameter annotated with `unknown` unless it is a
     * `cause` or the subject of the signature's type predicate.
     */
    const checkParameter = (signature: FunctionSignature, parameter: ESTree.ParamPattern) => {
      const annotation = parameterTypeAnnotation(parameter);

      if (Option.isNone(annotation) || !matchesResolvedType(annotation.value.typeAnnotation, environment, UNKNOWN_TYPE)) {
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
      if (isCatchHandler(references, signature)) {
        return;
      }

      Array.forEach(signature.params, (parameter) => {
        checkParameter(signature, parameter);
      });
    });
  },
  meta: {
    docs: {
      description: 'Disallow explicitly unknown function parameters except `cause`, type-predicate subjects and the handler of an Effect.try or Effect.tryPromise catch option, a promise catch callback; decode unknown input at its I/O boundary instead.',
    },
    messages: {
      unknownParameter:
        'Parameter `{{parameter}}` leaves input unparsed. Accept a named domain type; run the expected schema or parser at the I/O boundary before calling this function. A value already parsed as JSON but not yet decoded is typed `Schema.Json` and decoded with a module-scope decoder.',
    },
    type: 'problem',
  },
});
