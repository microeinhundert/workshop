import { Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { typeReferenceName } from '../../shared/lib/type-references.ts';

/**
 * Bans `ReturnType<…>`: a function's result is a type the function declares and annotates, or a parameter states
 * the members it reads, so a reader finds the type by its name instead of by evaluating a function signature.
 */
export const noReturnType = defineRule({
  create: (context) => {
    return {
      TSTypeReference: (node) => {
        if (!Option.contains(typeReferenceName(node), 'ReturnType')) {
          return;
        }

        context.report({
          messageId: 'returnType',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow ReturnType; declare the result type a function returns instead.',
    },
    messages: {
      returnType:
        "Do not derive a type with `ReturnType<…>`. Declare the result as a named interface or type alias and annotate the function with it, reuse the type its library or schema exports, or type the parameter by the members it reads. For a schema or decoder, use `typeof Codec.Type` (or `Encoded`) or the type the schema module exports; for a service member, index the service type, as `ChildProcessSpawner.ChildProcessSpawner['Service']`.",
    },
    type: 'suggestion',
  },
});
