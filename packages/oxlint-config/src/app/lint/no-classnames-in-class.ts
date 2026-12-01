import { Array, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isReferenceTo, packageReferences } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * Reports `element.class(Html.classNames(…))`: `.class` of an Effect UI element joins its tokens after the classes the
 * element has already, so the tokens go to `.class` directly, which also leaves `Html` a type-only import.
 */
export const noClassnamesInClass = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, '@effect/ui/html');

    return {
      CallExpression: (node) => {
        if (node.callee.type !== 'MemberExpression' || !isMemberNamed(node.callee, 'class')) {
          return;
        }

        const joinsClassNames = Option.exists(Array.head(node.arguments), (argument) => {
          const joined = unwrapSyntax(argument);

          return joined.type === 'CallExpression' && isReferenceTo(references, joined.callee, ['Html.classNames']);
        });

        if (!joinsClassNames) {
          return;
        }

        context.report({
          messageId: 'classNamesInClass',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the tokens of an element class to go to `.class(...)` directly, not through `Html.classNames`.',
    },
    messages: {
      classNamesInClass: '`.class(...)` already joins tokens after existing classes — pass the tokens to `.class` directly (node_modules/@effect/ui/src/html/Html.ts:952, 1309).',
    },
    type: 'suggestion',
  },
});
