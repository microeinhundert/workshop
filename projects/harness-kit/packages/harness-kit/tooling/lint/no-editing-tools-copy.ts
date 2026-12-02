import { staticString } from '@microeinhundert/oxlint-config/rule-kit/static-name.ts';
import { Array, Option, pipe } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

/**
 * The Claude Code tools that edit one file, as harness-kit's `EDITING_TOOLS` lists them.
 */
const EDITING_TOOL_NAMES = ['Edit', 'MultiEdit', 'NotebookEdit', 'Write'];

/**
 * How many different editing tools an array literal names before it reads as a copy of the list.
 */
const COPY_SIZE = 2;

/**
 * Forbids an array literal that names two or more different editing tools (`'Edit'`, `'MultiEdit'`, `'NotebookEdit'`,
 * `'Write'`) as strings: a copy of harness-kit's `EDITING_TOOLS` (`src/features/protection/model/editing-tools.ts`),
 * which leaves whatever reads it blind to a tool added to the one list. The list itself is exempted in harness-kit's
 * configuration.
 */
export const noEditingToolsCopy = defineRule({
  create: (context) => {
    return {
      ArrayExpression: (node) => {
        const named = pipe(
          node.elements,
          Array.map((element) => {
            return pipe(
              Option.fromNullishOr(element),
              Option.flatMap(staticString),
              Option.filter((name) => {
                return Array.contains(EDITING_TOOL_NAMES, name);
              }),
            );
          }),
          Array.getSomes,
          Array.dedupe,
        );

        if (named.length < COPY_SIZE) {
          return;
        }

        context.report({
          messageId: 'editingToolsCopy',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Forbid a literal list of the editing tools; read harness-kit's `EDITING_TOOLS`.",
    },
    messages: {
      editingToolsCopy: "Read harness-kit's `EDITING_TOOLS` (`src/features/protection/model/editing-tools.ts`), not a literal list of the editing tools: a copy misses a tool added to the one list.",
    },
    type: 'problem',
  },
});
