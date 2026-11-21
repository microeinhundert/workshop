import { Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { parameterBindingName, parameterTypeAnnotation } from '../shared/function-parameters.ts';
import { functionSignatureVisitor } from '../shared/function-signatures.ts';
import { createTypeAliasEnvironment, keywordMatcher, resolvedTypeMatches } from '../shared/type-alias-resolution.ts';

/**
 * Matches `object`, alone, parenthesized or in a union.
 */
const OBJECT_TYPE = keywordMatcher('TSObjectKeyword');

/**
 * Bans the broad object type on function inputs, including local aliases to object.
 */
export const noObjectParameters = defineRule({
  create: (context) => {
    const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);

    /**
     * Reports a parameter whose annotation resolves to `object`.
     */
    const checkParameter = (parameter: ESTree.ParamPattern) => {
      const annotation = Option.filter(parameterTypeAnnotation(parameter), ({ typeAnnotation }) => {
        return resolvedTypeMatches(typeAnnotation, environment, OBJECT_TYPE);
      });

      if (Option.isNone(annotation)) {
        return;
      }

      context.report({
        data: {
          parameter: parameterBindingName(parameter, context.sourceCode),
        },
        messageId: 'objectParameter',
        node: annotation.value.typeAnnotation,
      });
    };

    return functionSignatureVisitor((signature) => {
      for (const parameter of signature.params) {
        checkParameter(parameter);
      }
    });
  },
  meta: {
    docs: {
      description: 'Disallow object function parameters; inputs must use an owner-provided type and be parsed at their boundary.',
    },
    messages: {
      objectParameter: 'Parameter `{{parameter}}` uses the broad `object` type. Accept a named owner type; parse external input at its boundary before calling this function.',
    },
    type: 'problem',
  },
});
