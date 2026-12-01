import { Array } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { isReferenceTo, packageReferences } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The paths of `classNames` of Effect UI: as a member of `Html` (`@effect/ui/html`) and as an export of the `Html`
 * module itself (`@effect/ui/html/Html`).
 */
const CLASS_NAMES = ['Html.classNames', 'classNames'];

/**
 * Reports `element.class(Html.classNames(…))`: `.class` of an Effect UI element joins its tokens after the classes the
 * element has already, so the tokens go to `.class` directly, which also leaves `Html` a type-only import.
 */
export const noClassnamesInClass = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, '@effect/ui/html', '@effect/ui/html/Html');

    return {
      CallExpression: (node) => {
        if (node.callee.type !== 'MemberExpression' || !isMemberNamed(node.callee, 'class')) {
          return;
        }

        const joinsClassNames = Array.some(node.arguments, (argument) => {
          const joined = unwrapSyntax(argument);

          return joined.type === 'CallExpression' && isReferenceTo(references, joined.callee, CLASS_NAMES);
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
      classNamesInClass: '`Element.class` joins its tokens after the classes the element has already: pass the tokens to `.class(...)` directly, not the string `Html.classNames` joins.',
    },
    type: 'suggestion',
  },
});
