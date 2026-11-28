import { pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The word a loading stand-in written as a component of its own carries.
 */
const SKELETON = 'Skeleton';

/**
 * Bans a loading stand-in written as a component of its own: a variable, function or class named `*Skeleton`. A
 * component shows its own markup while it loads, with stand-in values built by `Placeholder.make` from its schema inside
 * a loading region, so the stand-in cannot drift from the view it stands in for.
 */
export const noSkeletonComponents = defineRule({
  create: (context) => {
    /**
     * Reports a declaration whose name says it is a skeleton.
     */
    const report = (id: ESTree.Node | null) => {
      if (id?.type !== 'Identifier' || !pipe(id.name, String.endsWith(SKELETON))) {
        return;
      }

      context.report({
        data: {
          name: id.name,
        },
        messageId: 'skeletonComponent',
        node: id,
      });
    };

    return {
      ClassDeclaration: (node) => {
        report(node.id);
      },
      FunctionDeclaration: (node) => {
        report(node.id);
      },
      VariableDeclarator: (node) => {
        report(node.id);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow loading stand-ins written as *Skeleton components.',
    },
    messages: {
      skeletonComponent: 'Drop `{{name}}`: render the component itself while it loads, with stand-in values built by `Placeholder.make` from its schema in a loading region.',
    },
    type: 'suggestion',
  },
});
