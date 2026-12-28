import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, referencedUrls, searchedUrls, servedText, visibleText } from '@microeinhundert/docs/testing';
import { Array, Effect, String } from 'effect';
import { SITE_BASE } from 'virtual:docs-site';

/**
 * The URL below the sub-site's base path a page of the docs is served at.
 */
const below = (path: string) => {
  return String.concat(SITE_BASE, path);
};

layer(builtSiteLayer)('The workspace-checks site built for GitHub Pages', (it) => {
  it.effect('has a landing page with the demo and links to each main path below the base path', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('');

      assert.include(html, '<title>workspace-checks</title>');
      assert.include(html, 'Your monorepo, held to its own shape.');
      assert.include(visibleText(html), 'npx workspace-checks baseline sync');
      assert.includeMembers([...referencedUrls(html)], Array.map(['docs', 'docs/getting-started', 'docs/built-in-checks', 'docs/command-line', 'docs/configuration', 'docs/baseline', 'docs/extending', 'docs/differences', 'docs/reference/cli'], below));
    });
  });

  it.effect('has the introduction in the docs layout, titled for workspace-checks', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('docs/');

      assert.include(html, '<title>Introduction | workspace-checks</title>');
    });
  });

  it.effect('has the reference pages generated from workspace-checks, each with its sections', () => {
    return Effect.gen(function* () {
      const cli = yield* servedText('docs/reference/cli/');
      const configuration = yield* servedText('docs/reference/configuration/');
      const checks = yield* servedText('docs/reference/checks/');

      assert.include(cli, '<title>Command line | workspace-checks</title>');
      assert.include(cli, 'id="workspace-checks-baseline-sync"');
      assert.include(cli, 'id="exit-codes"');
      assert.include(configuration, '<title>Configuration | workspace-checks</title>');
      assert.include(configuration, 'id="top-level-keys"');
      assert.include(visibleText(configuration), 'consumptionPoints');
      assert.include(checks, '<title>Built-in Checks | workspace-checks</title>');
      assert.include(checks, 'id="broken-link"');
      assert.include(visibleText(checks), 'skillsLock');
    });
  });

  it.effect('has the guides with their examples embedded from the files the type check covers', () => {
    return Effect.gen(function* () {
      const start = yield* servedText('docs/getting-started/');
      const extending = yield* servedText('docs/extending/');

      assert.include(start, 'CHANGELOG.md');
      assert.include(extending, 'TODO_FREE');
      assert.include(extending, 'temporaryRepository');
    });
  });

  it.effect('finds a page when the browser searches the exported index for its words', () => {
    return Effect.gen(function* () {
      const urls = yield* searchedUrls('stale entry');

      assert.include(urls, '/docs/baseline');
    });
  });
});
