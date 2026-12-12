import { Function, Match, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The function constructors of `Effect`, by their qualified names.
 */
const FN_CONSTRUCTORS = ['Effect.fn', 'Effect.fnUntraced'];

/**
 * Whether an expression is a function built by `Effect.fn`: `Effect.fnUntraced(function* …)`,
 * `Effect.fn(function* …)` or `Effect.fn('name')(function* …)`.
 */
const isEffectFn = (references: References, node: ESTree.Expression): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      if (isReferenceTo(references, callee, FN_CONSTRUCTORS)) {
        return true;
      }

      return callee.type === 'CallExpression' && isReferenceTo(references, callee.callee, FN_CONSTRUCTORS);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a declarator's annotation is a function type written out, `(folder: string) => Effect.Effect<…>`.
 */
const hasFunctionTypeAnnotation = ({ id }: ESTree.VariableDeclarator): boolean => {
  return id.type === 'Identifier' && id.typeAnnotation?.typeAnnotation.type === 'TSFunctionType';
};

/**
 * Rejects a variable annotated with a function type whose initializer is `Effect.fn` or `Effect.fnUntraced`: the
 * annotation repeats the parameters without their inline types, and the generator's parameters then take theirs from
 * it. A recursive function needs its type stated, which Effect's documentation does on the generator, with
 * `Effect.fn.Return<A, E, R>` as its return type (`function* (folder: string): Effect.fn.Return<A, E, R> { … }`).
 */
export const noEffectFnTypeAnnotation = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      VariableDeclarator: (node) => {
        if (Predicate.isNullish(node.init) || !hasFunctionTypeAnnotation(node) || !isEffectFn(references, node.init)) {
          return;
        }

        context.report({
          messageId: 'functionTypeAnnotation',
          node: node.id,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a function-type annotation on a variable initialised with `Effect.fn` or `Effect.fnUntraced`; state the type with `Effect.fn.Return<A, E, R>` on the generator.',
    },
    messages: {
      functionTypeAnnotation: 'Drop this function type and state the type on the generator: `Effect.fnUntraced(function* (folder: string): Effect.fn.Return<A, E, R> { … })`, with the parameters typed inline.',
    },
    type: 'suggestion',
  },
});
