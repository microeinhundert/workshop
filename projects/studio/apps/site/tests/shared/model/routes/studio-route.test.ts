import { assert, describe, it } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Array, Option } from 'effect';

import { STUDIO_CLIENT_ROUTES } from '#src/app/ui/studio-client-routes.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * How the route table resolves a URL: the route's tag, the URL it prints back and the search keys it could not
 * decode; a URL it does not resolve fails the test.
 */
const resolved = (url: string) => {
  const resolution = StudioRoute.resolve(url);
  const isResolved = Option.isSome(resolution);
  assertTrue(isResolved);

  return {
    invalid: resolution.value.invalid,
    notFound: resolution.value.notFound,
    printed: StudioRoute.print(resolution.value.route),
    tag: resolution.value.route._tag,
  };
};

/**
 * The tag of a Studio page's route.
 */
type StudioRouteTag = (typeof StudioRoute.Type)['_tag'];

describe('Studio route table', () => {
  it.each<{
    readonly tag: StudioRouteTag;
    readonly url: string;
  }>([
    {
      tag: 'Home',
      url: '/',
    },
    {
      tag: 'Home',
      url: '/?filter=favorites',
    },
    {
      tag: 'Library',
      url: '/library',
    },
    {
      tag: 'Library',
      url: '/library?cursor=next&filter=favorites',
    },
    {
      tag: 'Library',
      url: '/library?filter=favorites&image=draft-first',
    },
    {
      tag: 'Library',
      url: '/library?search=red%20coat',
    },
    {
      tag: 'Home',
      url: '/?image=draft-first',
    },
    {
      tag: 'Groups',
      url: '/groups',
    },
    {
      tag: 'Groups',
      url: '/groups?cursor=next',
    },
    {
      tag: 'Group',
      url: '/groups/draft/request',
    },
    {
      tag: 'Result',
      url: '/results/draft/request',
    },
    {
      tag: 'Connection',
      url: '/connect',
    },
    {
      tag: 'Connection',
      url: '/connect?notice=connected',
    },
  ])('resolves $url as the $tag page and prints it back', ({ tag, url }) => {
    const route = resolved(url);

    assert.deepStrictEqual(route, {
      invalid: [],
      notFound: false,
      printed: url,
      tag,
    });
  });

  it('resolves any other path as the not found page', () => {
    const route = resolved('/settings/profile');

    assert.deepStrictEqual([route.tag, route.notFound], ['NotFound', true]);
  });

  it.each([
    {
      url: '/groups?cursor=',
    },
    {
      url: '/library?image=',
    },
    {
      url: '/library?search=%20%20',
    },
  ])('names the search value of $url that does not decode instead of missing the page', ({ url }) => {
    const route = resolved(url);

    assert.isTrue(Array.isReadonlyArrayNonEmpty(route.invalid));
  });

  it('takes over the links of the pages Effect UI renders and leaves the others to a full page load', () => {
    assert.deepStrictEqual(
      Array.map(['/groups?cursor=next', '/', '/library?filter=favorites', '/groups/draft/request', '/results/draft/request', '/no/such/page'], (url) => {
        return Option.isSome(STUDIO_CLIENT_ROUTES.resolve(url));
      }),
      [true, true, true, true, true, false],
    );
  });
});
