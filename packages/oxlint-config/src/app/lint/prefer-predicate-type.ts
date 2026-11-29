import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The parameter a function type takes alone: not a rest, not a `this`, no type parameters around it.
 */
const soleTypedParameter = (node: ESTree.TSFunctionType): Option.Option<ESTree.TSTypeAnnotation> => {
  return pipe(
    Array.head(node.params),
    Option.filter(() => {
      return node.params.length === 1 && Predicate.isNull(node.typeParameters);
    }),
    Option.flatMap((parameter) => {
      return Match.value(parameter).pipe(
        Match.discriminator('type')('Identifier', ({ optional, typeAnnotation }) => {
          return Option.filter(Option.fromNullishOr(typeAnnotation), () => {
            return optional === false;
          });
        }),
        Match.orElse(Function.constant(Option.none())),
      );
    }),
  );
};

/**
 * What a function type with one typed parameter is replaced by, from its return type: `Predicate.Predicate<A>` for a
 * boolean, `Predicate.Refinement<A, B>` for the type predicate `a is B` about that parameter.
 */
const replacement = (context: Context, node: ESTree.TSFunctionType, parameter: ESTree.TSTypeAnnotation): Option.Option<string> => {
  const input = context.sourceCode.getText(parameter.typeAnnotation);

  return Match.value(node.returnType.typeAnnotation).pipe(
    Match.discriminator('type')('TSBooleanKeyword', () => {
      return Option.some(`Predicate.Predicate<${input}>`);
    }),
    Match.discriminator('type')('TSTypePredicate', ({ asserts, parameterName, typeAnnotation }) => {
      return Option.liftPredicate(`Predicate.Refinement<${input}, ${context.sourceCode.getText(typeAnnotation?.typeAnnotation ?? node)}>`, () => {
        const isPlainPredicate = !asserts && Predicate.isNotNull(typeAnnotation);

        return isPlainPredicate && parameterName.type === 'Identifier';
      });
    }),
    Match.orElse(Function.constant(Option.none())),
  );
};

/**
 * Requires `Predicate.Predicate<A>` for a hand-written `(a: A) => boolean` type and `Predicate.Refinement<A, B>` for
 * `(a: A) => a is B`.
 */
export const preferPredicateType = defineRule({
  create: (context) => {
    return {
      TSFunctionType: (node) => {
        const written = Option.flatMap(soleTypedParameter(node), (parameter) => {
          return replacement(context, node, parameter);
        });

        Option.match(written, {
          onNone: Function.constVoid,
          onSome: (type) => {
            context.report({
              data: {
                type,
              },
              messageId: 'usePredicateType',
              node,
            });
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Predicate.Predicate and Predicate.Refinement for hand-written predicate function types.',
    },
    messages: {
      usePredicateType: 'Write this function type as `{{type}}` from `effect`.',
    },
    type: 'suggestion',
  },
});
