import { Router } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { StudioAppMessage } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { StudioAppNoDeps } from '#src/app/ui/studio-app/studio-app.ts';
import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { StudioRoute } from '#src/routes/studio-route.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * The patch of the search of `route` that names `image` in place of the image it names, if any.
 */
const patchedImage = (route: typeof StudioRoute.Type, image: string | undefined) => {
  return Router.PatchSearch.make({
    history: 'replace',
    patch: {
      image,
    },
    route,
    scroll: false,
  });
};

describe('Studio app story', () => {
  it.effect('names the image the library asks for in its address, keeping the rest of its search, and none once asked', () => {
    return Effect.gen(function* () {
      const resolution = yield* StudioRoute.resolve('/library?filter=favorites').pipe(Option.getOrUndefined, Effect.fromNullishOr);
      const { route } = resolution;

      const story = yield* Story.make(StudioAppNoDeps, {
        route,
      });

      story
        .send(
          StudioAppMessage.RequestedImageLibraryPage({
            image: ImageKeySchema.make('draft-first'),
          }),
        )
        .resolve(patchedImage(route, ImageKeySchema.make('draft-first')), 'navigated')
        .send(
          StudioAppMessage.RequestedImageLibraryPage({
            image: undefined,
          }),
        )
        .resolve(patchedImage(route, undefined), 'navigated');
    });
  });
  it.effect('names the image the group asks for in its address, and leaves for the groups once asked', () => {
    return Effect.gen(function* () {
      const resolution = yield* StudioRoute.resolve('/groups/draft/group').pipe(Option.getOrUndefined, Effect.fromNullishOr);
      const { route } = resolution;

      const story = yield* Story.make(StudioAppNoDeps, {
        route,
      });

      story
        .send(
          StudioAppMessage.RequestedImageGroupPage({
            image: ImageKeySchema.make('draft-first'),
          }),
        )
        .resolve(patchedImage(route, ImageKeySchema.make('draft-first')), 'navigated')
        .send(StudioAppMessage.RequestedGroupsGroupPage())
        .resolve(
          Router.Push.make({
            route: StudioRoute.Groups(),
          }),
          'navigated',
        );
    });
  });

  it.effect('leaves a result for the library once asked', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Result({
          params: generationRef('draft', 'result'),
        }),
      });

      story.send(StudioAppMessage.RequestedLibraryResultPage()).resolve(
        Router.Push.make({
          route: StudioRoute.Library(),
        }),
        'navigated',
      );
    });
  });

  it.effect('holds the failure of a group it cannot find until the route changes', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Group({
          params: generationRef('draft', 'missing'),
          search: {},
        }),
      });

      story.send(
        StudioAppMessage.FailedLookupGroupPage({
          failure: 'NotFoundError',
        }),
      );
      assert.deepStrictEqual(story.model.failedLookup, Option.some('NotFoundError'));

      story.send(
        StudioAppMessage.ChangedRoute({
          route: StudioRoute.Groups(),
        }),
      );
      assert.deepStrictEqual(story.model.failedLookup, Option.none());
    });
  });

  it.effect('holds the failure of a result it cannot load until the route changes', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Result({
          params: generationRef('draft', 'unfinished'),
        }),
      });

      story.send(
        StudioAppMessage.FailedLookupResultPage({
          failure: 'GenerationNotReadyError',
        }),
      );
      assert.deepStrictEqual(story.model.failedLookup, Option.some('GenerationNotReadyError'));

      story.send(
        StudioAppMessage.ChangedRoute({
          route: StudioRoute.Library(),
        }),
      );
      assert.deepStrictEqual(story.model.failedLookup, Option.none());
    });
  });
});
