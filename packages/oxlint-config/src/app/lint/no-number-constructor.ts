import { Predicate } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { globalReferences, isReferenceTo } from '../../shared/lib/references.ts';

/**
 * The global `Number` function, however a reference reaches it (`Number`, `globalThis.Number`, a `const` alias).
 */
const NUMBER_FUNCTION = ['Number'];

/**
 * Bans parsing text with the global `Number(…)` call. It turns an empty or blank text into `0` and any other text that is
 * no number into `NaN`, so a caller that forgets the check works with a wrong number; `Number.parse` of `effect` returns
 * an `Option` that is none for empty, blank and non-numeric text. A literal that is no string (`Number(true)`,
 * `Number(10n)`) parses nothing and stays.
 */
export const noNumberConstructor = defineRule({
  create: (context) => {
    const references = globalReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, NUMBER_FUNCTION)) {
          return;
        }

        if (!Predicate.isTupleOf(node.arguments, 1)) {
          return;
        }

        const argument = node.arguments[0];

        if (argument.type === 'SpreadElement' || (argument.type === 'Literal' && !Predicate.isString(argument.value))) {
          return;
        }

        context.report({
          messageId: 'numberConstructor',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow parsing text with the global Number(…) call; use Number.parse of effect, which returns an Option.',
    },
    messages: {
      numberConstructor: 'Replace `Number(text)` with `Number.parse(text)` of `effect`, which returns an `Option`: none for empty, blank and non-numeric text, where `Number` returns `0` or `NaN`. Fall back with `Option.getOrElse`.',
    },
    type: 'problem',
  },
});
