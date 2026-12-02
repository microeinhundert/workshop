// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Filter, Function, Option, pipe, Predicate, Result, String } from 'effect';

import type { StudioAppModel } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { StudioApp } from '#src/app/ui/studio-app/studio-app.ts';
import type { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { studioAppAt } from '#tests/helpers/studio-app-at.ts';

/**
 * Moves the app's Router to the page of the given group, opened on the given image, if any.
 */
const openGroup = Effect.fnUntraced(function* (group: typeof GenerationRefSchema.Type, image?: ImageKey) {
  const { push } = yield* Router.Router;

  yield* push(
    StudioRoute.Group({
      params: group,
      search: Option.match(Option.fromUndefinedOr(image), {
        onNone: Function.constant({}),
        onSome: (key) => {
          return {
            image: key,
          };
        },
      }),
    }),
  );
});

/**
 * What the server rendered of a group page: whether the browser adopts it, the failure the root holds, the queries the
 * browser fetched, the props shipped in the state, the group's summary and the document title.
 */
interface ServerRenderedGroup {
  readonly adopted: boolean;
  readonly failedLookup: (typeof StudioAppModel.Type)['failedLookup'] | undefined;
  readonly fetched: readonly string[];
  readonly props: unknown;
  readonly summary: null | string | undefined;
  readonly title: string | undefined;
}

layer(studioAppAt('/groups'), {
  buildPerTest: true,
})('Studio app server-rendering a group', (it) => {
  it.effect('server-renders the saved group without its props in the state, and the browser fetches only its progress and its composition details', () => {
    return Effect.gen(function* () {
      const ref = yield* requestedGroup(2);

      yield* openGroup(ref);

      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      assert.deepStrictEqual<ServerRenderedGroup>(
        {
          adopted: Array.some(page.adopted, String.startsWith('/StudioApp/ToastProvider[]/GroupPage[')),
          failedLookup: page.model?.failedLookup,
          fetched: Array.map(page.root.fetches(), ({ query }) => {
            return query;
          }),
          props: page.state['~props'],
          summary: page.container.querySelector('#group-summary')?.textContent,
          title: page.head.title,
        },
        {
          adopted: true,
          failedLookup: Option.none(),
          fetched: ['@microeinhundert/studio-site/features/generations/client/progress-queries/GroupProgress', '@microeinhundert/studio-site/features/results/client/result-queries/ResultInfo'],
          props: undefined,
          summary: '2 images · 2 ready · 2k resolution',
          title: 'Group · FLUX Person Compose Studio',
        },
      );
    });
  });

  it.effect('prefetches the status of a group the groups page leads to, which its page then reads without fetching it again', () => {
    return Effect.gen(function* () {
      const ref = yield* requestedGroup(2);
      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      yield* openGroup(ref);
      yield* TestHost.settle;

      assert.deepStrictEqual(
        Array.filterMap(page.root.fetches(), (fetch) => {
          return pipe(
            fetch,
            Filter.fromPredicate(({ query }) => {
              return query === '@microeinhundert/studio-site/features/generations/client/group-queries/GroupStatus';
            }),
            Result.map(({ trigger }) => {
              return trigger;
            }),
          );
        }),
        ['prefetch'],
      );
    });
  });

  it.effect('holds the failure of a group it cannot find, which the server answers with its status', () => {
    return Effect.gen(function* () {
      yield* openGroup(generationRef('draft', 'missing'));

      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      assert.deepStrictEqual(
        {
          alert: Predicate.isNotNull(page.container.querySelector('main [role="alert"]')),
          failedLookup: page.model?.failedLookup,
        },
        {
          alert: true,
          failedLookup: Option.some('NotFoundError'),
        },
      );
    });
  });
});
