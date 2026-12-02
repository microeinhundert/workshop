import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, htmlText, referencedUrls, searchedUrls, servedText } from '@microeinhundert/docs/tests/helpers/served-site.ts';
import { builtSiteSuite } from '@microeinhundert/docs/tests/suites/built-site-suite.ts';
import { Array, Effect, String } from 'effect';
import { SITE_BASE } from 'virtual:docs-site';

builtSiteSuite();

/**
 * The URL below the sub-site's base path a page of the docs is served at.
 */
const below = (path: string) => {
  return String.concat(SITE_BASE, path);
};

layer(builtSiteLayer)('The harness-kit site built for GitHub Pages', (it) => {
  it.effect('has a landing page with the demo, the two ways through the docs and links to each main path below the base path', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('');

      assert.include(html, '<title>harness-kit</title>');
      assert.include(htmlText(html), 'is refused: `delete` is on the deny list of the kubectl command table.');
      assert.include(html, '>Set it up</h2>');
      assert.include(html, '>Learn how it works</h2>');
      assert.includeMembers(
        [...referencedUrls(html)],
        Array.map(
          [
            'docs',
            'docs/getting-started/installation',
            'docs/getting-started/quick-start',
            'docs/getting-started/how-a-hook-call-is-decided',
            'docs/recipes',
            'docs/concepts/policies-and-decisions',
            'docs/policies',
            'docs/guides/migrating',
            'docs/adapters/github',
            'docs/reference/cli',
          ],
          below,
        ),
      );
    });
  });

  it.effect('has the introduction in the docs layout, titled for harness-kit', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('docs/');

      assert.include(html, '<title>Introduction | harness-kit</title>');
      assert.include(html, 'Where to start');
    });
  });

  it.effect('serves the pages a sample of the docs reference, below the base path', () => {
    return Effect.gen(function* () {
      const pages = yield* Effect.forEach(['docs/getting-started/quick-start/', 'docs/policies/protection/', 'docs/guides/external-adapter/', 'docs/internals/configuration/'], servedText, {
        concurrency: 1,
      });

      assert.lengthOf(pages, 4);
    });
  });

  it.effect('has the reference pages generated from harness-kit, linked from the sidebar, each with its sections', () => {
    return Effect.gen(function* () {
      const cli = yield* servedText('docs/reference/cli/');
      const policies = yield* servedText('docs/reference/policies/');
      const protocol = yield* servedText('docs/reference/protocol/');
      const configuration = yield* servedText('docs/reference/configuration/');
      const presets = yield* servedText('docs/reference/presets/');

      assert.include(cli, '<title>Command line | harness-kit</title>');
      assert.include(cli, 'id="harness-kit-settings-sync"');
      assert.include(cli, `href="${below('docs/reference/protocol')}"`);
      assert.include(policies, 'id="self-protection"');
      assert.include(protocol, 'id="tracker-get_issue"');
      assert.include(configuration, 'id="hookbin"');
      assert.include(presets, 'id="kubectl"');
    });
  });

  it.effect("renders the kit's own docs as Internals, each pointing a reader at its page in the guide, with their links between each other resolved below the base path", () => {
    return Effect.gen(function* () {
      const hooks = yield* servedText('docs/internals/hooks/');
      const configuration = yield* servedText('docs/internals/configuration/');

      assert.include(hooks, '<title>Hook calls and Policies | harness-kit</title>');
      assert.include(hooks, 'id="a-hook-fails-closed"');
      assert.include(hooks, `href="${below('docs/getting-started/how-a-hook-call-is-decided')}"`);
      assert.include(configuration, `href="${below('docs/internals/project#a-policy-runs-where-its-stack-is-and-the-kit-resolves-the-repositorys-project')}"`);
    });
  });

  it.effect('has the pages with their examples embedded from the files the type check covers', () => {
    return Effect.gen(function* () {
      const quickStart = yield* servedText('docs/getting-started/quick-start/');
      const custom = yield* servedText('docs/guides/custom-policy/');
      const external = yield* servedText('docs/guides/external-adapter/');
      const testing = yield* servedText('docs/guides/testing/');
      const migrating = yield* servedText('docs/guides/migrating/');

      assert.include(quickStart, 'GIT_CONVENTIONS');
      assert.include(custom, 'no-env-files');
      assert.include(external, 'A forced push rewrites history others build on.');
      assert.include(external, 'Rotate the staging certificates');
      assert.include(testing, 'refuses a write of a .env file');
      assert.include(migrating, 'verifier-commands');
    });
  });

  it.effect("embeds in the Policy pages the option tables generated from the kit's options Schemas", () => {
    return Effect.gen(function* () {
      const commands = yield* servedText('docs/policies/commands/');
      const protection = yield* servedText('docs/policies/protection/');

      assert.include(commands, 'Refuses the tool run without words');
      assert.include(protection, 'core.hooksPath');
      assert.include(protection, 'HUSKY');
    });
  });

  it.effect('finds a page when the browser searches the exported index for its words', () => {
    return Effect.gen(function* () {
      const urls = yield* searchedUrls('fails closed');

      // A result links through React Router, which puts the base path in front of the route.
      assert.include(urls, '/docs/getting-started/how-a-hook-call-is-decided#a-hook-fails-closed');
    });
  });
});
