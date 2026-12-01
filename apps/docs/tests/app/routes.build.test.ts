import { NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, pipe, String } from 'effect';
import { HttpClient, HttpRouter, HttpServer, HttpStaticServer } from 'effect/http';
import { staticClient } from 'fumadocs-core/search/client/orama-static';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { SITE_BASE } from '#src/shared/model/docs-site.ts';

/**
 * A URL the built HTML references below the base path, in an attribute or a module import: a page, a script, a
 * stylesheet.
 */
const SITE_URL = /"(?<url>\/flux-person-compose-studio\/[^"#]*)"/gu;

/**
 * The site the build laid out for GitHub Pages, served as Pages serves it: files only, below the base path.
 */
const builtSiteLayer = HttpRouter.serve(
  HttpStaticServer.layer({
    prefix: pipe(SITE_BASE, String.slice(0, -1)),
    root: 'dist/pages',
  }),
  {
    disableListenLog: true,
    disableLogger: true,
  },
).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

/**
 * The status the built site answers a path with.
 */
const servedStatus = Effect.fn('servedStatus')(function* (path: string) {
  const response = yield* HttpClient.get(path);

  return response.status;
});

/**
 * The text of the file the built site serves at a path below the base path, failing the test unless it is there.
 */
const servedText = Effect.fn('servedText')(function* (path: string) {
  const url = String.concat(SITE_BASE, path);
  const response = yield* HttpClient.get(url);

  assert.strictEqual(response.status, 200, url);

  return yield* response.text;
});

/**
 * The URLs below the base path a page's HTML references.
 */
const referencedUrls = (html: string): readonly string[] => {
  return pipe(
    html,
    String.matchAll(SITE_URL),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.url));
    }),
    Array.dedupe,
  );
};

/**
 * HTML with the entities React writes in text, an apostrophe, a quote and an ampersand, read back as characters.
 */
const htmlText = (html: string) => {
  return pipe(html, String.replaceAll('&#x27;', "'"), String.replaceAll('&quot;', '"'), String.replaceAll('&amp;', '&'));
};

/**
 * The URLs of the results the browser's search finds for a query in the index the build exported.
 */
const searchedUrls = Effect.fn('searchedUrls')(function* (query: string) {
  const client = yield* HttpServer.addressFormattedWith((origin) => {
    return Effect.succeed(
      staticClient({
        from: pipe(origin, String.concat(SITE_BASE), String.concat('api/search')),
      }),
    );
  });

  const results = yield* Effect.promise(() => {
    return Promise.resolve(client.search(query));
  });

  return Array.map(results, (result) => {
    return result.url;
  });
});

layer(builtSiteLayer)('The site built for GitHub Pages', (it) => {
  it.effect('has a landing page that links into the docs and each of its main paths below the base path', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('');

      assert.include(html, '<title>harness-kit</title>');
      assert.includeMembers(
        [...referencedUrls(html)],
        [
          '/flux-person-compose-studio/docs',
          '/flux-person-compose-studio/docs/getting-started/installation',
          '/flux-person-compose-studio/docs/getting-started/quick-start',
          '/flux-person-compose-studio/docs/concepts/policies-and-decisions',
          '/flux-person-compose-studio/docs/policies',
          '/flux-person-compose-studio/docs/guides/migrating',
          '/flux-person-compose-studio/docs/integrations/github',
          '/flux-person-compose-studio/docs/reference/cli',
        ],
      );
    });
  });

  it.effect('has the introduction in the docs layout, with the search button and a sidebar that links every page', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('docs/');
      const linked = referencedUrls(html);

      const unlinked = Array.filter(docsSource.getPages(), (page) => {
        return !Array.contains(linked, pipe(SITE_BASE, String.slice(0, -1), String.concat(page.url)));
      });

      assert.include(html, '<title>Introduction | harness-kit</title>');
      assert.include(html, 'Where to start');
      assert.include(html, 'aria-label="Open Search"');
      assert.deepStrictEqual(
        Array.map(unlinked, (page) => {
          return page.url;
        }),
        [],
      );
    });
  });

  it.effect('renders every page of the sidebar with its title', () => {
    return Effect.gen(function* () {
      const pages = docsSource.getPages();

      const untitled = yield* Effect.filter(
        pages,
        Effect.fnUntraced(function* (page) {
          const html = yield* servedText(`${pipe(page.url, String.slice(1))}/`);

          return !pipe(htmlText(html), String.includes(`<title>${page.data.title} | harness-kit</title>`));
        }),
        {
          concurrency: 4,
        },
      );

      assert.isAbove(pages.length, 40);
      assert.deepStrictEqual(
        Array.map(untitled, (page) => {
          return page.url;
        }),
        [],
      );
    });
  });

  it.effect('serves every page, script and stylesheet the pages reference below the base path', () => {
    return Effect.gen(function* () {
      const pages = yield* Effect.forEach(['', 'docs/', 'docs/getting-started/quick-start/', 'docs/policies/protection/', 'docs/guides/external-adapter/', 'docs/internals/configuration/'], servedText, {
        concurrency: 1,
      });

      const urls = Array.dedupe(Array.flatMap(pages, referencedUrls));

      const statuses = yield* Effect.forEach(urls, servedStatus, {
        concurrency: 'unbounded',
      });

      assert.isAbove(urls.length, 40);
      assert.deepStrictEqual(statuses, Array.replicate(200, urls.length));
    });
  });

  it.effect('has the data a navigation in the browser loads for the introduction', () => {
    return Effect.gen(function* () {
      const data = yield* servedText('docs.data');

      assert.include(data, 'index.mdx');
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
      assert.include(cli, 'href="/flux-person-compose-studio/docs/reference/protocol"');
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
      assert.include(hooks, 'href="/flux-person-compose-studio/docs/getting-started/how-a-hook-call-is-decided"');
      assert.include(configuration, 'href="/flux-person-compose-studio/docs/internals/project#a-policy-runs-where-its-stack-is-and-the-kit-resolves-the-repositorys-project"');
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

  it.effect('answers a path with no page with the page that routes it in the browser', () => {
    return Effect.gen(function* () {
      const html = yield* servedText('404.html');

      assert.include(html, '/flux-person-compose-studio/assets/entry.client-');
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
