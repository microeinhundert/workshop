import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { kitDocPage, kitDocsOrder, kitDocsPages } from '#src/shared/model/kit-docs-pages.ts';

/**
 * A doc of the kit as `projects/harness-kit/packages/harness-kit/docs/` holds one.
 */
const HOOKS_DOC = {
  name: 'hooks.md',
  text: '# Hook calls\n\nPart of the [`@microeinhundert/harness-kit` documentation](../README.md).\n\n## A section\n\nSee [Projects](project.md#a-policy-runs), [the bin](bin.md) and [the README](../README.md); "run {install}" and `<event>`.\n',
};

describe('kitDocsPages', () => {
  describe('kitDocPage', () => {
    it.effect("takes the doc's first heading as the title and rewrites its links for the site", () => {
      return Effect.gen(function* () {
        const page = yield* kitDocPage(HOOKS_DOC);

        assert.strictEqual(page.file, 'internals/hooks.mdx');
        assert.include(page.text, 'title: "Hook calls"');
        assert.notInclude(page.text, '# Hook calls');
        assert.include(page.text, '[the README](https://github.com/microeinhundert/flux-person-compose-studio/blob/main/packages/harness-kit/README.md)');
        assert.include(page.text, '[Projects](/docs/internals/project#a-policy-runs), [the bin](/docs/internals/bin)');
        assert.include(page.text, '"run \\{install\\}" and `<event>`');
      });
    });

    it.effect("opens with who the page is for, in place of the doc's own opening line, and the page of the guide a reader using the kit reads instead", () => {
      return Effect.gen(function* () {
        const hooks = yield* kitDocPage(HOOKS_DOC);

        const bin = yield* kitDocPage({
          name: 'bin.md',
          text: '# The bin\n\nHow it is built.\n',
        });

        assert.include(
          hooks.text,
          "---\n\n> This page is part of Internals, the [kit's own documentation](https://github.com/microeinhundert/flux-person-compose-studio/blob/main/packages/harness-kit/README.md): it records how harness-kit implements this part",
        );
        assert.notInclude(hooks.text, 'Part of the');
        assert.include(hooks.text, 'To use it, read [its page in the guide](/docs/getting-started/how-a-hook-call-is-decided).');
        assert.include(bin.text, '> This page is part of Internals');
        assert.notInclude(bin.text, 'To use it');
      });
    });

    it.effect('points a link to the glossary at it on GitHub, and a diagram at its file in the kit, for the build to bundle', () => {
      return Effect.gen(function* () {
        const page = yield* kitDocPage({
          name: 'gates.md',
          text: '# Gates\n\nA [gate](../../../projects/harness-kit/GLOSSARY.md#language) runs.\n\n![A gate run](diagrams/gate-run.svg)\n',
        });

        assert.include(page.text, '[gate](https://github.com/microeinhundert/flux-person-compose-studio/blob/main/projects/harness-kit/GLOSSARY.md#language)');
        assert.include(page.text, '![A gate run](../../../../../packages/harness-kit/docs/diagrams/gate-run.svg)');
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
        assert.include(failure.message, 'projects/harness-kit/packages/harness-kit/docs/untitled.md');
      });
    });

    it.effect('fails on a pipe inside a code span of a table row, which ends the cell on GitHub and the site, and names its line', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(
          kitDocPage({
            name: 'gates.md',
            text: '# Gates\n\n| Command | Runs |\n| --- | --- |\n| `lint` | the linter |\n| `fmt | lint` | both |\n',
          }),
        );

        assert.strictEqual(failure._tag, 'KitDocTablePipe');
        assert.include(failure.message, 'projects/harness-kit/packages/harness-kit/docs/gates.md:6');
        assert.include(failure.message, '\\|');
      });
    });

    it.effect('keeps an escaped pipe in a table, and a pipe in a code block or in a code span outside a table', () => {
      return Effect.gen(function* () {
        const page = yield* kitDocPage({
          name: 'gates.md',
          text: '# Gates\n\n| Command | Runs |\n| --- | --- |\n| `fmt \\| lint` | both |\n\nRun `fmt | lint`.\n\n```sh\n| `a | b` |\n```\n',
        });

        assert.include(page.text, '| `fmt \\| lint` | both |');
        assert.include(page.text, 'Run `fmt | lint`.');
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
          ['internals/hooks.mdx', 'internals/meta.json'],
        );
      });
    });
  });
});
