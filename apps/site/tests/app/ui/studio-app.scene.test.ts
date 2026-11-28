// @vitest-environment happy-dom
import { HtmlScene } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Motion } from '@studio/ui/primitives/motion/motion.ts';
import { Effect, Layer } from 'effect';

import { StudioAppMessage, StudioAppNoDeps } from '#src/app/ui/studio-app.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The subscription the root hears every navigation through.
 */
const ROUTER = '@effect/ui/Router';

/**
 * The test host, with the Studio RPC client the pages query through.
 */
const appLayer = studioClientLayer.pipe(Layer.provideMerge(TestHost.layer()));

layer(appLayer)('Studio app scenes', (it) => {
  it.effect('lets each page the person navigates to rise in, but not the page the document was loaded with', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(StudioAppNoDeps, {
        route: StudioRoute.Groups(),
      });

      assert.throws(() => {
        scene.expectMount(Motion.EnterPage());
      }, /no rendered mount matches/u);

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

      assert.throws(() => {
        scene.expectMount(Motion.EnterPage());
      }, /no rendered mount matches/u);
    });
  });
});
