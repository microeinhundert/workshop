import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { parameterBindingName, parameterTypeAnnotation } from '../shared/function-parameters.ts';
import { functionSignatureVisitor } from '../shared/function-signatures.ts';

/**
 * Most members an object type written inline in a parameter annotation may have.
 */
const MAX_INLINE_MEMBERS = 2;

/**
 * Object type literals an annotation writes inline, read through parentheses, generic wrappers, unions and intersections.
 */
const inlineTypeLiterals = (type: ESTree.TSType): ReadonlyArray<ESTree.TSTypeLiteral> => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeLiteral', (literal) => {
      return [literal];
    }),
    Match.discriminator('type')('TSParenthesizedType', (parenthesized) => {
      return inlineTypeLiterals(parenthesized.typeAnnotation);
    }),
    Match.discriminator('type')('TSUnionType', (union) => {
      return Array.flatMap(union.types, inlineTypeLiterals);
    }),
    Match.discriminator('type')('TSIntersectionType', (intersection) => {
      return Array.flatMap(intersection.types, inlineTypeLiterals);
    }),
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return Array.flatMap(reference.typeArguments?.params ?? [], inlineTypeLiterals);
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * Requires parameter object types of more than two members to be named interfaces.
 */
export const noInlineParameterTypes = defineRule({
  create: (context) => {
    /**
     * Reports each inline object type of the parameter's annotation that has too many members.
     */
    const checkParameter = (parameter: ESTree.ParamPattern) => {
      const annotation = parameterTypeAnnotation(parameter);

      if (Option.isNone(annotation)) {
        return;
      }

      Array.forEach(inlineTypeLiterals(annotation.value.typeAnnotation), (literal) => {
        if (literal.members.length <= MAX_INLINE_MEMBERS) {
          return;
        }

        context.report({
          data: {
            count: String(literal.members.length),
            parameter: parameterBindingName(parameter, context.sourceCode),
          },
          messageId: 'inlineParameterType',
          node: literal,
        });
      });
    };

    return functionSignatureVisitor((signature) => {
      Array.forEach(signature.params, checkParameter);
    });
  },
  meta: {
    docs: {
      description: 'Disallow inline object types of more than two members in parameter annotations; extract them into a named interface.',
    },
    messages: {
      inlineParameterType: 'Parameter `{{parameter}}` declares an inline object type of {{count}} members. Extract it into a named `interface` above the function.',
    },
    type: 'suggestion',
  },
});
