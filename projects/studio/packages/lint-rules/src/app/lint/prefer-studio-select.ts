import { chainTag } from '@microeinhundert/oxlint-config/rule-kit/builder-chain-tag.ts';
import { Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * Whether a member is the builder's `select` tag, on whatever identifier the view names its builder (`h.select`,
 * `html.select`), judged as the sibling rules judge a chain's tag. A call of the member itself (`input.select()`, the
 * method of an input element) is no tag: a builder's tag is never called.
 */
const isBuilderSelect = (member: ESTree.MemberExpression): boolean => {
  const { parent } = member;

  if (parent.type === 'CallExpression' && parent.callee === member) {
    return false;
  }

  return member.object.type === 'Identifier' && Option.contains(chainTag(member), 'select');
};

/**
 * Reports an `h.select`. The Studio's `SelectControl` of `@microeinhundert/studio-ui` is the list of choices of every
 * screen: it draws a labelled trigger and a glass popup on Effect UI kit's `Select`, with the Studio's icon, states and
 * motion, which a native `<select>` cannot be styled to.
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
      description: 'Require a list of choices to be drawn through the `SelectControl` of `@microeinhundert/studio-ui`, not a native `<select>`.',
    },
    messages: {
      nativeSelect: "Draw the list of choices through `SelectControl` of `@microeinhundert/studio-ui` (`@microeinhundert/studio-ui/shared/ui/select/select.ts`), which builds on Effect UI kit's `Select` and the field's look, not a native `<select>`.",
    },
    type: 'suggestion',
  },
});
