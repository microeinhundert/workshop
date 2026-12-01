import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { kitDocPage, kitDocsOrder, kitDocsPages } from '#src/shared/model/kit-docs-pages.ts';

/**
 * A doc of the kit as `packages/harness-kit/docs/` holds one.
 */
const HOOKS_DOC = {
  name: 'hooks.md',
  text: '# Hook calls\n\nPart of the [`@microeinhundert/harness-kit` documentation](../README.md).\n\n## A section\n\nSee [Projects](project.md#a-policy-runs) and [the bin](bin.md); "run {install}" and `<event>`.\n',
};

describe('kitDocsPages', () => {
  describe('kitDocPage', () => {
    it.effect("takes the doc's first heading as the title and rewrites its links for the site", () => {
      return Effect.gen(function* () {
        const page = yield* kitDocPage(HOOKS_DOC);

        assert.strictEqual(page.file, 'how-it-works/hooks.mdx');
        assert.include(page.text, 'title: "Hook calls"');
        assert.notInclude(page.text, '# Hook calls');
        assert.include(page.text, '[`@microeinhundert/harness-kit` documentation](https://github.com/microeinhundert/flux-person-compose-studio/blob/main/packages/harness-kit/README.md)');
        assert.include(page.text, '[Projects](/docs/how-it-works/project#a-policy-runs) and [the bin](/docs/how-it-works/bin)');
        assert.include(page.text, '"run \\{install\\}" and `<event>`');
      });
    });

    it.effect('fails on a doc without a title', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(
          kitDocPage({
            name: 'untitled.md',
            text: 'No heading.\n',
          }),
        );

        assert.strictEqual(failure._tag, 'KitDocUntitled');
        assert.include(failure.message, 'packages/harness-kit/docs/untitled.md');
      });
    });
  });

  describe('kitDocsOrder', () => {
    it('orders the docs as the README lists them, then any other by name', () => {
      const readme = '- [Bin](docs/bin.md): [a](docs/bin.md#a)\n- [Hooks](docs/hooks.md)\n- [Gone](docs/gone.md)';

      assert.deepStrictEqual(kitDocsOrder(readme, ['zeta.md', 'hooks.md', 'alpha.md', 'bin.md']), ['bin.md', 'hooks.md', 'alpha.md', 'zeta.md']);
    });
  });

  describe('the sidebar', () => {
    it.effect('lists the pages in the sidebar in that order', () => {
      return Effect.gen(function* () {
        const pages = yield* kitDocsPages('- [Hooks](docs/hooks.md)', [HOOKS_DOC]);

        assert.deepStrictEqual(
          Array.map(pages, (page) => {
            return page.file;
          }),
          ['how-it-works/hooks.mdx', 'how-it-works/meta.json'],
        );
      });
    });
  });
});
