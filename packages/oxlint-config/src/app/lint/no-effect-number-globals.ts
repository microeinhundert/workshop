import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageReferences } from '../../shared/lib/references.ts';

/**
 * The statics of the global `Number` that Effect's `Number` module lacks: the module exports functions over numbers, and
 * its own `Number` member is the constructor.
 */
const GLOBAL_STATICS = ['EPSILON', 'MAX_SAFE_INTEGER', 'MAX_VALUE', 'MIN_SAFE_INTEGER', 'MIN_VALUE', 'NEGATIVE_INFINITY', 'NaN', 'POSITIVE_INFINITY', 'isFinite', 'isInteger', 'isNaN', 'isSafeInteger', 'parseFloat', 'parseInt'];

/**
 * Rejects a static of the global `Number` read through `import { Number } from 'effect'`, which shadows the global and does
 * not have the static, so `Number.POSITIVE_INFINITY` fails to type-check.
 */
export const noEffectNumberGlobals = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      MemberExpression: (node) => {
        const member = Array.findFirst(GLOBAL_STATICS, (name) => {
          return isReferenceTo(references, node, [`Number.${name}`]);
        });

        if (Option.isNone(member)) {
          return;
        }

        context.report({
          data: {
            member: member.value,
          },
          messageId: 'effectNumberGlobal',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Disallow reading a static of the global Number (`Number.POSITIVE_INFINITY`) through Effect's Number module, which shadows it.",
    },
    messages: {
      effectNumberGlobal:
        "Effect's `Number` module shadows the global `Number` and has no `{{member}}`. Write `Infinity` or `-Infinity` for the infinities, or import the module under another name (`import { Number as Num } from 'effect'`) to read the global `Number.{{member}}` beside it.",
    },
    type: 'problem',
  },
});
