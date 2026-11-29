import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { generationPath } from '#tests/helpers/addresses.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Route matching', () => {
  it.effect.each([
    {
      path: '/Library',
      reason: 'another letter case',
    },
    {
      path: '//library',
      reason: 'a repeated slash',
    },
    {
      path: '/rpc//',
      reason: 'two trailing slashes',
    },
    {
      path: '/assets',
      reason: 'a wildcard route without its wildcard',
    },
  ])('answers a path with $reason with the plain-text 404', ({ path }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get(path);

      const text = yield* responseText(response);
      assert.deepStrictEqual([response.status, text, response.headers.get('cache-control')], [404, 'Not found', 'no-store']);
    });
  });

  it.effect.each([
    {
      location: '/library',
      path: '/library/',
    },
    {
      location: '/library?filter=favorites',
      path: '/library/?filter=favorites',
    },
    {
      location: '/groups/a/b',
      path: '/groups/a/b/',
    },
    {
      location: '/connect',
      path: '/connect/',
    },
  ])('redirects the page $path permanently to $location', ({ location, path }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get(path);

      assert.deepStrictEqual([response.status, response.headers.get('location')], [308, location]);
    });
  });

  it.effect('answers the root once, without a trailing-slash twin of its own', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const root = yield* fixture.get('/');
      const doubled = yield* fixture.get('//');

      assert.deepStrictEqual([root.status, doubled.status], [200, 404]);
    });
  });

  it.effect('answers a page whose id holds a dot with the plain-text 404 of its catch-all route', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/results/a.b/c');

      const text = yield* responseText(response);
      assert.deepStrictEqual([response.status, text], [404, 'Not found']);
    });
  });

  it.effect('answers a reference image number of zero as an invalid address', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/image/a/b/references/0');

      assert.strictEqual(response.status, 400);
    });
  });

  it.effect.each([
    {
      path: '/download/a.b/c',
      reason: 'a dot in a variable',
    },
    {
      path: '/download/a%2Fb/c',
      reason: 'an encoded slash in a variable',
    },
    {
      path: '/download/a/b/references/1.5',
      reason: 'a dot in the last variable',
    },
  ])('answers a path with $reason as an invalid address, since a variable holds any segment and the ids are validated by their schemas', ({ path }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get(path);

      assert.strictEqual(response.status, 400);
    });
  });

  it.effect.each([
    {
      method: 'POST',
      path: '/assets',
    },
    {
      method: 'POST',
      path: '/assets/',
    },
  ])('answers $method $path, which the router serves with GET, with the 405 that lists GET and HEAD', ({ method, path }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.request(path, {
        body: {},
        method,
      });

      assert.deepStrictEqual([response.status, response.headers.get('allow')], [405, 'GET, HEAD']);
    });
  });

  it.effect('matches a path whose query string names other things', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/library?x=1');

      assert.strictEqual(response.status, 200);
    });
  });

  it.effect('answers the RPC route with and without a trailing slash', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const plain = yield* fixture.request('/rpc', {
        body: {},
      });

      const slash = yield* fixture.request('/rpc/', {
        body: {},
      });

      assert.deepStrictEqual([plain.status, slash.status], [200, 200]);
    });
  });

  it.effect.each([
    {
      allow: 'GET, HEAD',
      method: 'POST',
      path: '/library',
    },
    {
      allow: 'GET, HEAD',
      method: 'PUT',
      path: '/connect',
    },
    {
      allow: 'GET, HEAD',
      method: 'DELETE',
      path: '/assets/hydrate.js',
    },
    {
      allow: 'GET, HEAD',
      method: 'OPTIONS',
      path: '/assets/studio-abc.css',
    },
    {
      allow: 'POST',
      method: 'GET',
      path: '/rpc',
    },
    {
      allow: 'POST',
      method: 'GET',
      path: '/rpc/',
    },
    {
      allow: 'POST',
      method: 'GET',
      path: '/actions/disconnect',
    },
    {
      allow: 'GET, HEAD, POST',
      method: 'PUT',
      path: '/actions/connection',
    },
    {
      allow: 'POST',
      method: 'GET',
      path: '/admin/migrate',
    },
    {
      allow: 'GET, HEAD',
      method: 'POST',
      path: '/results/draft/request',
    },
  ])('answers $method $path with a 405 that allows $allow', ({ allow, method, path }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.request(path, {
        method,
      });

      const text = yield* responseText(response);
      assert.deepStrictEqual([response.status, response.headers.get('allow'), text], [405, allow, `Method Not Allowed: ${method}`]);
    });
  });

  it.effect('answers HEAD for a page with the headers of its GET and no body', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const response = yield* fixture.request(generationPath('results', ref), {
        method: 'HEAD',
      });

      const text = yield* responseText(response);
      assert.deepStrictEqual([response.status, response.headers.get('content-type'), text], [200, 'text/html; charset=UTF-8', '']);
    });
  });

  it.effect('serves a wildcard route with the rest of the path', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/assets/nested/missing.js');

      assert.strictEqual(response.status, 404);
    });
  });
});
