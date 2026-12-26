import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, htmlText, referencedUrls, searchedUrls, servedText } from '@microeinhundert/docs/testing';
import { Array, Effect, pipe, String } from 'effect';
import { SITE_BASE, SITE_URL } from 'virtual:docs-site';

/**
 * The URL below the sub-site's base path a page of the docs is served at.
 */
const below = (path: string) => {
  return String.concat(SITE_BASE, path);
};

/**
 * The text a page shows, without the tags that say where a long word may break.
 */
const shownText = (html: string) => {
  return pipe(htmlText(html), String.replaceAll(/<[^>]*>/gu, ''));
};

layer(builtSiteLayer)('The Perihelion site built for GitHub Pages', (it) => {
  it.effect('has a landing page with the demo’s requests and links to each main path below the base path', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('');

      assert.include(html, '<title>Perihelion</title>');
      assert.include(shownText(html), 'npm run unreal:game --workspace=@microeinhundert/perihelion-stage');
      assert.include(html, 'SetTransport');
      assert.include(html, 'SetFixtures');
      assert.includeMembers(
        [...referencedUrls(html)],
        Array.map(['docs', 'docs/getting-started', 'docs/lights/heads', 'docs/lights/lasers', 'docs/lights/transport-and-views', 'docs/remote-control/requests', 'docs/clients/client', 'docs/reference/set-transport'], below),
      );
    });
  });

  it.effect('has a page for every function with its request and the fields generated from the client’s schemas', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('docs/reference/set-fixtures/');

      assert.include(html, '<title>SetFixtures | Perihelion</title>');
      assert.include(html, 'id="request"');
      assert.include(html, 'id="values-of-group"');
      assert.include(html, '-270 to 270');
    });
  });

  it.effect('has a guide to pictures of your own in the sidebar, and a heading of its own for each set of values named Kind', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('docs/');
      const reference = yield* servedText('docs/reference/set-screens/');

      assert.includeMembers([...referencedUrls(html)], Array.map(['docs/visuals/pictures'], below));
      assert.include(reference, 'id="values-of-effectskind"');
      assert.include(reference, 'id="values-of-crossingkind"');
      assert.include(reference, 'id="values-of-generator"');
    });
  });

  it.effect('finds the page on strobing when the browser searches the exported index for it', () => {
    return Effect.gen(function* () {
      const urls = yield* searchedUrls('strobe');

      assert.include(urls, '/docs/lights/heads');
    });
  });

  it.effect('serves a sitemap with the guides and the reference and, for coding agents, llms.txt and the Markdown of a guide', () => {
    return Effect.gen(function* () {
      const sitemap = yield* servedText('sitemap.xml');
      const index = yield* servedText('llms.txt');
      const markdown = yield* servedText('markdown/docs/lights/lasers.md');

      assert.include(sitemap, `<loc>${SITE_URL}docs/troubleshooting</loc>`);
      assert.include(sitemap, `<loc>${SITE_URL}docs/reference/set-lasers</loc>`);
      assert.include(index, `(${SITE_URL}markdown/docs/lights/lasers.md)`);
      assert.match(markdown, /^# Program the lasers\n/u);
      assert.include(markdown, '"Beams": { "Values": [5] }');
    });
  });
});
