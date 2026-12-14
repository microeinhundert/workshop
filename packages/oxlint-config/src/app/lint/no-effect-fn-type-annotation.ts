import { Function, Match, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isEffectFnCall } from '../../shared/lib/effect-fn-body.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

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
        if (Predicate.isNullish(node.init) || !hasFunctionTypeAnnotation(node) || !isEffectFnCall(references, node.init)) {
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
