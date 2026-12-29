import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Path } from 'effect';

import { remarkGlossaryLinks } from '#src/app/vite/glossary-links-plugin.ts';
import type { MarkdownNode } from '#src/shared/model/glossary-links.ts';

/**
 * A page that uses the term Policy twice, the second time below a heading.
 */
const page = (): MarkdownNode => {
  const paragraph = {
    type: 'paragraph',
  };

  const use = {
    type: 'text',
    value: 'A Policy.',
  };

  return {
    children: [
      {
        ...paragraph,
        children: [use],
      },
      {
        children: [
          {
            type: 'text',
            value: 'Decision',
          },
        ],
        type: 'heading',
      },
      {
        ...paragraph,
        children: [use],
      },
    ],
    type: 'root',
  };
};

/**
 * Whether each block of a page holds a link.
 */
const linkedBlocks = (tree: MarkdownNode) => {
  return Array.map(tree.children ?? [], (block) => {
    return Array.some(block.children ?? [], (node) => {
      return node.type === 'link';
    });
  });
};

/**
 * The blocks of the page the plugin links as the given file of the docs app of the project `atlas`.
 */
const linkedIn = Effect.fnUntraced(function* (file: string) {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'projects/atlas/GLOSSARY.md': '## Language\n\n**Policy**:\nOne guardrail.\n',
  });

  const tree = yield* Effect.promise(() => {
    return remarkGlossaryLinks()(page(), {
      path: path.join(root, 'projects/atlas/apps/docs', file),
    });
  });

  return linkedBlocks(tree);
});

layer(NodeServices.layer)('The glossary links plugin', (it) => {
  it.effect('links the first use of a term on a page of the project whose glossary defines it', () => {
    return Effect.gen(function* () {
      const linked = yield* linkedIn('content/docs/(guides)/concepts.mdx');

      assert.deepStrictEqual(linked, [true, false, false]);
    });
  });

  it.effect('links the first use in every entry of the Glossary page', () => {
    return Effect.gen(function* () {
      const linked = yield* linkedIn('content/docs/(guides)/glossary.mdx');

      assert.deepStrictEqual(linked, [true, false, true]);
    });
  });

  it.effect('leaves a file outside a docs content folder alone', () => {
    return Effect.gen(function* () {
      const linked = yield* linkedIn('README.md');

      assert.deepStrictEqual(linked, [false, false, false]);
    });
  });
});
