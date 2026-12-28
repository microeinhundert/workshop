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

layer(builtSiteLayer)('The harness-kit site built for GitHub Pages', (it) => {
  it.effect('has a landing page with the demo and links to each main path below the base path', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('');

      assert.include(html, '<title>harness-kit</title>');
      assert.include(visibleText(html), 'carries 20250230120000, which is no UTC time in the form %Y%m%d%H%M%S.');
      assert.includeMembers(
        [...referencedUrls(html)],
        Array.map(
          [
            'docs',
            'docs/getting-started/installation',
            'docs/getting-started/quick-start',
            'docs/concepts/how-a-hook-call-is-decided',
            'docs/recipes',
            'docs/concepts/policies-and-decisions',
            'docs/policies',
            'docs/extend/custom-policy',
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
    });
  });

  it.effect('serves the pages a sample of the docs reference, below the base path', () => {
    return Effect.gen(function* () {
      const pages = yield* Effect.forEach(['docs/getting-started/quick-start/', 'docs/policies/permissions/', 'docs/extend/external-adapter/', 'docs/reference/configuration/'], servedText, {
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
      const newFile = yield* servedText('docs/reference/policies/new-file/');

      assert.include(policies, `href="${below('docs/reference/policies/new-file')}"`);
      assert.include(newFile, '<title>new-file | harness-kit</title>');
      assert.include(newFile, 'id="options"');
      assert.include(newFile, `href="${below('docs/policies/new-files')}"`);
      assert.include(protocol, 'id="tracker-get_issue"');
      assert.include(configuration, 'id="hookbin"');
      assert.include(presets, 'id="git_safety"');
    });
  });

  it.effect('has the pages with their examples embedded from the files the type check covers', () => {
    return Effect.gen(function* () {
      const quickStart = yield* servedText('docs/getting-started/quick-start/');
      const custom = yield* servedText('docs/extend/custom-policy/');
      const external = yield* servedText('docs/extend/external-adapter/');
      const testing = yield* servedText('docs/operate/testing/');
      const migrating = yield* servedText('docs/operate/migrating/');

      assert.include(quickStart, 'GIT_SAFETY');
      assert.include(custom, 'no-env-files');
      assert.include(external, 'A forced push rewrites history others build on.');
      assert.include(external, 'Rotate the staging certificates');
      assert.include(testing, 'refuses a write of a .env file');
      assert.include(migrating, 'docs-reminder');
    });
  });

  it.effect("shows the option tables generated from the kit's options Schemas in the API reference, never in a guide", () => {
    return Effect.gen(function* () {
      const guide = yield* servedText('docs/policies/new-files/');
      const newFile = yield* servedText('docs/reference/policies/new-file/');

      assert.include(newFile, 'The step that clears a refusal');
      assert.include(visibleText(newFile), 'timestampWithinMinutes');
      assert.notInclude(guide, 'The step that clears a refusal');
      assert.include(guide, `href="${below('docs/reference/policies/new-file')}"`);
    });
  });

  it.effect('finds a page when the browser searches the exported index for its words', () => {
    return Effect.gen(function* () {
      const urls = yield* searchedUrls('settings sync');

      // A result links through React Router, which puts the base path in front of the route.
      assert.include(urls, '/docs/reference/cli#harness-kit-settings-sync');
    });
  });
});
