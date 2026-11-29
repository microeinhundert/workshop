import { assert, describe, it } from '@effect/vitest';

import { get, post } from '#src/shared/routes/route-pattern.ts';

describe('Route patterns', () => {
  it.each([
    {
      expected: '/library',
      route: get('/library'),
    },
    {
      expected: '/rpc',
      route: post('/rpc(/)'),
    },
  ])('prints a pattern without parameters as its path', ({ expected, route }) => {
    assert.strictEqual(route.href(), expected);
  });

  it('prints variables from the values of the parameters', () => {
    const route = get('/download/:draftId/:requestId/references/:imageNumber');

    const href = route.href({
      draftId: 'draft',
      imageNumber: 3,
      requestId: 'request',
    });

    assert.strictEqual(href, '/download/draft/request/references/3');
  });

  it('ignores the keys a pattern does not name', () => {
    const route = get('/results/:draftId/:requestId');

    const href = route.href({
      draftId: 'draft',
      imageNumber: 3,
      requestId: 'request',
    });

    assert.strictEqual(href, '/results/draft/request');
  });

  it.each([
    {
      expected: '/results/a%20b/c%2Fd',
      other: 'c/d',
      value: 'a b',
    },
    {
      expected: '/results/a%2Eb/%2E%2E',
      other: '..',
      value: 'a.b',
    },
  ])('percent-encodes everything a variable may not hold, dots included', ({ expected, other, value }) => {
    const route = get('/results/:draftId/:requestId');

    const href = route.href({
      draftId: value,
      requestId: other,
    });

    assert.strictEqual(href, expected);
  });

  it.each([
    {
      expected: '/assets/studio-abc.css',
      file: 'studio-abc.css',
    },
    {
      expected: '/assets/nested/a%20b.js',
      file: 'nested/a b.js',
    },
    {
      expected: '/assets/%2E%2E/x.js',
      file: '../x.js',
    },
  ])('prints a wildcard from its path, segment by segment', ({ expected, file }) => {
    const route = get('/assets/*file');

    assert.strictEqual(
      route.href({
        file,
      }),
      expected,
    );
  });

  it.each([
    {
      expected: '/library?cursor=c1&filter=favorites',
      searchParams: {
        cursor: 'c1',
        filter: 'favorites',
      },
    },
    {
      expected: '/library?filter=all',
      searchParams: {
        cursor: undefined,
        filter: 'all',
        notice: null,
      },
    },
    {
      expected: '/library?tag=a&tag=2',
      searchParams: {
        tag: ['a', undefined, 2],
      },
    },
    {
      expected: '/library',
      searchParams: {},
    },
  ])('prints the query parameters that are present: $expected', ({ expected, searchParams }) => {
    const route = get('/library');

    assert.strictEqual(
      route.href(null, {
        searchParams,
      }),
      expected,
    );
  });

  it('registers a pattern under the paths a router matches variables, wildcards and optional slashes with', () => {
    assert.deepStrictEqual(get('/download/:draftId/:requestId').paths, ['/download/:draftId([^./]+)/:requestId([^./]+)']);
    assert.deepStrictEqual(get('/assets/*file').paths, ['/assets/*']);
    assert.deepStrictEqual(post('/rpc(/)').paths, ['/rpc', '/rpc/']);
    assert.deepStrictEqual(get('/').paths, ['/']);
  });

  it('keeps the method and the pattern of the route', () => {
    const route = post('/actions/connection');

    assert.deepStrictEqual([route.method, route.source], ['POST', '/actions/connection']);
  });
});
