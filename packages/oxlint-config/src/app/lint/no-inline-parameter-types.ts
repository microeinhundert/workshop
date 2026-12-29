import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { parameterBindingName, parameterTypeAnnotation } from '../../shared/lib/function-parameters.ts';
import { type FunctionSignature, functionSignatureVisitor } from '../../shared/lib/function-signatures.ts';

/**
 * Most members an object type written inline in a parameter annotation may have.
 */
const MAX_INLINE_MEMBERS = 2;

/**
 * The types an object type literal's members are annotated with; a
 * method's own parameters and result are a signature of their own.
 */
const memberTypes = (literal: ESTree.TSTypeLiteral): readonly ESTree.TSType[] => {
  return Array.flatMap(literal.members, (member) => {
    return Match.value(member).pipe(
      Match.withReturnType<readonly ESTree.TSType[]>(),
      Match.discriminator('type')('TSPropertySignature', 'TSIndexSignature', ({ typeAnnotation }) => {
        return pipe(
          Option.fromNullishOr(typeAnnotation),
          Option.map(({ typeAnnotation: type }) => {
            return type;
          }),
          Option.toArray,
        );
      }),
      Match.orElse(Function.constant([])),
    );
  });
};

/**
 * The type a tuple element holds: a named member's, an optional or rest element's, or the element itself.
 */
const tupleElementType = (element: ESTree.TSTupleElement): ESTree.TSType => {
  return Match.value(element).pipe(
    Match.withReturnType<ESTree.TSType>(),
    Match.discriminator('type')('TSNamedTupleMember', ({ elementType }) => {
      return tupleElementType(elementType);
    }),
    Match.discriminator('type')('TSOptionalType', 'TSRestType', ({ typeAnnotation }) => {
      return tupleElementType(typeAnnotation);
    }),
    Match.orElse((type) => {
      return type;
    }),
  );
};

/**
 * Object type literals an annotation writes inline, read through parentheses, generic wrappers, unions, intersections,
 * arrays, tuples, `readonly` and `keyof`, and the members of the literals themselves.
 */
const inlineTypeLiterals = (type: ESTree.TSType): readonly ESTree.TSTypeLiteral[] => {
  return Match.value(type).pipe(
    Match.withReturnType<readonly ESTree.TSTypeLiteral[]>(),
    Match.discriminator('type')('TSTypeLiteral', (literal) => {
      return Array.prepend(Array.flatMap(memberTypes(literal), inlineTypeLiterals), literal);
    }),
    Match.discriminator('type')('TSParenthesizedType', 'TSTypeOperator', (wrapper) => {
      return inlineTypeLiterals(wrapper.typeAnnotation);
    }),
    Match.discriminator('type')('TSArrayType', (array) => {
      return inlineTypeLiterals(array.elementType);
    }),
    Match.discriminator('type')('TSTupleType', (tuple) => {
      return Array.flatMap(tuple.elementTypes, (element) => {
        return inlineTypeLiterals(tupleElementType(element));
      });
    }),
    Match.discriminator('type')('TSUnionType', 'TSIntersectionType', (combination) => {
      return Array.flatMap(combination.types, inlineTypeLiterals);
    }),
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return Array.flatMap(reference.typeArguments?.params ?? [], inlineTypeLiterals);
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * Reports each inline object type of the parameter's annotation that has too many members.
 */
const checkParameter = (context: Context, parameter: ESTree.ParamPattern) => {
  const annotation = parameterTypeAnnotation(parameter);

  if (Option.isNone(annotation)) {
    return;
  }

  Array.forEach(inlineTypeLiterals(annotation.value.typeAnnotation), (literal) => {
    if (!Predicate.isTupleOfAtLeast(literal.members, MAX_INLINE_MEMBERS + 1)) {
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

/**
 * Reports each inline object type of the signature's result annotation that has too many members.
 */
const checkResult = (context: Context, signature: FunctionSignature) => {
  const literals = Option.match(Option.fromNullishOr(signature.returnType), {
    onNone: Function.constant([]),
    onSome: ({ typeAnnotation }) => {
      return inlineTypeLiterals(typeAnnotation);
    },
  });

  Array.forEach(literals, (literal) => {
    if (!Predicate.isTupleOfAtLeast(literal.members, MAX_INLINE_MEMBERS + 1)) {
      return;
    }

    context.report({
      data: {
        count: String(literal.members.length),
      },
      messageId: 'inlineResultType',
      node: literal,
    });
  });
};

/**
 * Requires object types of more than two members written in a parameter
 * or result annotation, nested ones included, to be named interfaces.
 */
export const noInlineParameterTypes = defineRule({
  create: (context) => {
    return functionSignatureVisitor((signature) => {
      Array.forEach(signature.params, (parameter) => {
        checkParameter(context, parameter);
      });
      checkResult(context, signature);
    });
  },
  meta: {
    docs: {
      description: 'Disallow inline object types of more than two members in parameter and result annotations; extract them into a named interface.',
    },
    messages: {
      inlineParameterType: 'Parameter `{{parameter}}` declares an inline object type of {{count}} members. Extract it into a named `interface` above the function.',
      inlineResultType: 'The result annotation declares an inline object type of {{count}} members. Extract it into a named `interface` above the function.',
    },
    type: 'suggestion',
  },
});
