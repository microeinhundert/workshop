import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';

/**
 * The name the Effect UI HTML builder goes by. `element.select` (a method of an input) cannot be told apart from the
 * builder by syntax, so only this name is judged.
 */
const BUILDER_NAME = 'h';

/**
 * Whether a member reads the builder identifier: `h.<anything>`.
 */
const isBuilderMember = (member: ESTree.MemberExpression): boolean => {
  return member.object.type === 'Identifier' && member.object.name === BUILDER_NAME;
};

/**
 * Whether a member is the builder's `select` tag: `h.select`.
 */
const isBuilderSelect = (member: ESTree.MemberExpression): boolean => {
  return isBuilderMember(member) && isMemberNamed(member, 'select');
};

/**
 * Reports an `h.select`. The Studio's `Select` of `@studio/ui` is the list of choices of every screen: it draws a
 * labelled trigger and a glass popup on Effect UI kit's `Select`, with the Studio's icon, states and motion, which a
 * native `<select>` cannot be styled to.
 */
export const preferStudioSelect = defineRule({
  create: (context) => {
    return {
      MemberExpression: (node) => {
        if (isBuilderSelect(node)) {
          context.report({
            messageId: 'nativeSelect',
            node: node.property,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a list of choices to be drawn through the `Select` of `@studio/ui`, not a native `<select>`.',
    },
    messages: {
      nativeSelect: "Draw the list of choices through `Select` of `@studio/ui` (`@studio/ui/shared/ui/select/select.ts`), which builds on Effect UI kit's `Select` and the field's look, not a native `<select>`.",
    },
    type: 'suggestion',
  },
});
