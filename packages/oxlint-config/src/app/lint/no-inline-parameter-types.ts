import { Array, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { parameterBindingName, parameterTypeAnnotation } from '../../shared/lib/function-parameters.ts';
import { type FunctionSignature, functionSignatureVisitor } from '../../shared/lib/function-signatures.ts';
import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { isViewFunction } from '../../shared/lib/view-functions.ts';

/**
 * Most members an object type written inline in a parameter annotation may have.
 */
const MAX_INLINE_MEMBERS = 2;

/**
 * Most members an object type written inline in a parameter annotation of a component definition may have: none, since
 * its options are always a named interface.
 */
const MAX_COMPONENT_INLINE_MEMBERS = 0;

/**
 * Whether a signature defines a component: a function that takes the builders first and returns views.
 */
const isComponentDefinition = (signature: FunctionSignature): boolean => {
  return isRuntimeFunction(signature) && isViewFunction(signature);
};

/**
 * Object type literals an annotation writes inline, read through parentheses, generic wrappers, unions and intersections.
 */
const inlineTypeLiterals = (type: ESTree.TSType): readonly ESTree.TSTypeLiteral[] => {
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
 * Requires parameter object types of more than two members to be named interfaces, and those of a component definition
 * of any number of members.
 */
export const noInlineParameterTypes = defineRule({
  create: (context) => {
    /**
     * Reports each inline object type of the parameter's annotation that has too many members.
     */
    const checkParameter = (parameter: ESTree.ParamPattern, isComponent: boolean) => {
      const annotation = parameterTypeAnnotation(parameter);

      if (Option.isNone(annotation)) {
        return;
      }

      Array.forEach(inlineTypeLiterals(annotation.value.typeAnnotation), (literal) => {
        if (!Predicate.isTupleOfAtLeast(literal.members, (isComponent ? MAX_COMPONENT_INLINE_MEMBERS : MAX_INLINE_MEMBERS) + 1)) {
          return;
        }

        context.report({
          data: {
            count: String(literal.members.length),
            parameter: parameterBindingName(parameter, context.sourceCode),
          },
          messageId: isComponent ? 'inlineComponentOptions' : 'inlineParameterType',
          node: literal,
        });
      });
    };

    return functionSignatureVisitor((signature) => {
      const isComponent = isComponentDefinition(signature);

      Array.forEach(signature.params, (parameter) => {
        checkParameter(parameter, isComponent);
      });
    });
  },
  meta: {
    docs: {
      description: 'Disallow inline object types of more than two members in parameter annotations, and of any members in a component definition; extract them into a named interface.',
    },
    messages: {
      inlineComponentOptions: 'Parameter `{{parameter}}` of a component declares an inline object type of {{count}} members. Component options are always declared as a named `interface` above the component, such as `CardOptions`.',
      inlineParameterType: 'Parameter `{{parameter}}` declares an inline object type of {{count}} members. Extract it into a named `interface` above the function.',
    },
    type: 'suggestion',
  },
});
