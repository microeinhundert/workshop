import { Router } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { StudioAppMessage } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { StudioAppNoDeps } from '#src/app/ui/studio-app/studio-app.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

describe('Studio app story', () => {
  it.effect('leaves a group for the groups once asked', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Group({
          params: generationRef('draft', 'group'),
          search: {},
        }),
      });

      story.send(StudioAppMessage.RequestedGroupsGroupPage()).resolve(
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
