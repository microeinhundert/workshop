import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, referencedUrls, searchedUrls, servedText } from '@microeinhundert/docs/tests/helpers/served-site.ts';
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

layer(builtSiteLayer)('The release-kit site built for GitHub Pages', (it) => {
  it.effect('has a landing page with the demo and links to each main path below the base path', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('');

      assert.include(html, '<title>release-kit</title>');
      assert.include(html, 'Releases you declare, not script.');
      assert.include(html, 'tag @acme/widgets@1.4.0');
      assert.includeMembers(
        [...referencedUrls(html)],
        Array.map(['docs', 'docs/getting-started/installation', 'docs/getting-started/first-release', 'docs/concepts/projects-targets-and-lanes', 'docs/concepts/approval', 'docs/operate/approve-and-reject', 'docs/reference/cli'], below),
      );
    });
  });

  it.effect('has the introduction in the docs layout, titled for release-kit', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('docs/');

      assert.include(html, '<title>Introduction | release-kit</title>');
    });
  });

  it.effect('has the reference pages generated from release-kit, each with its sections', () => {
    return Effect.gen(function* () {
      const cli = yield* servedText('docs/reference/cli/');
      const configuration = yield* servedText('docs/reference/configuration/');

      assert.include(cli, '<title>Command line | release-kit</title>');
      assert.include(cli, 'id="release-kit-approve"');
      assert.include(cli, 'id="release-kit-job-publish"');
      assert.include(configuration, '<title>Configuration | release-kit</title>');
      assert.include(configuration, 'id="top-level-keys"');
      assert.include(configuration, 'outputDirectory');
    });
  });

  it.effect('has the guides with their examples embedded from the files the type check covers', () => {
    return Effect.gen(function* () {
      const first = yield* servedText('docs/getting-started/first-release/');
      const npm = yield* servedText('docs/targets/npm/');
      const check = yield* servedText('docs/operate/pull-request-check/');

      assert.include(first, './.github/workflows/release-kit.yml');
      assert.include(first, '@acme/widgets');
      assert.include(npm, 'WIDGETS_NPM_TOKEN');
      assert.include(check, 'BASE_SHA');
    });
  });

  it.effect('finds a page when the browser searches the exported index for its words', () => {
    return Effect.gen(function* () {
      const urls = yield* searchedUrls('roll back');

      assert.include(urls, '/docs/operate/deploy-and-roll-back');
    });
  });
});
