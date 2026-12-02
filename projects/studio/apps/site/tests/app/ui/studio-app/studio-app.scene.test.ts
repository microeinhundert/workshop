// @vitest-environment happy-dom

import { HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Motion } from '@microeinhundert/studio-ui/shared/ui/motion/motion.ts';
import { assertNoMount } from '@microeinhundert/test-kit/features/views/lib/scene-mounts.ts';
import { Effect } from 'effect';

import { StudioAppMessage } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { StudioAppNoDeps } from '#src/app/ui/studio-app/studio-app.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The subscription the root hears every navigation through.
 */
const ROUTER = '@effect/ui/Router';

describe('Studio app scenes', () => {
  it.effect('lets each page the person navigates to rise in, but not the page the document was loaded with', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(StudioAppNoDeps, {
        route: StudioRoute.Groups(),
      });

      assertNoMount(scene, Motion.EnterPage());

      scene
        .subscription(
          ROUTER,
          StudioAppMessage.ChangedRoute({
            route: StudioRoute.Library(),
          }),
        )
        .expectMount(Motion.EnterPage())
        .subscription(
          ROUTER,
          StudioAppMessage.ChangedRoute({
            route: StudioRoute.Groups(),
          }),
        )
        .expectMount(Motion.EnterPage());
    });
  });

  it.effect('updates the page the document was loaded with in place when only its search changes', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(StudioAppNoDeps, {
        route: StudioRoute.Library(),
      });

      scene.subscription(
        ROUTER,
        StudioAppMessage.ChangedRoute({
          route: StudioRoute.Library({
            search: {
              filter: 'favorites',
            },
          }),
        }),
      );

      assertNoMount(scene, Motion.EnterPage());
    });
  });
});
