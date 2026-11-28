// @vitest-environment happy-dom
import { Router } from '@effect/ui';
import { HtmlServer } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { Story, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Effect, Layer, Option, Schema } from 'effect';

import { RenderedStateSchema } from '#src/app/ui/rendered-state.ts';
import { StudioApp, StudioAppMessage } from '#src/app/ui/studio-app.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { requestedGroup, submitted } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The Studio app at the given URL, answering its queries through the in-process Studio RPC client.
 */
const appAt = (url: string) => {
  return Layer.mergeAll(
    Router.memory({
      routes: StudioRoute,
      url,
    }),
    studioClientLayer,
  ).pipe(Layer.provideMerge(TestHost.layer()));
};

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

/**
 * Decodes the state a server render ships, as the client entry reads it from its state script.
 */
const decodeShippedState = Schema.decodeUnknownEffect(Schema.fromJsonString(RenderedStateSchema));

layer(appAt('/groups'), {
  buildPerTest: true,
})('Studio app on a ported page', (it) => {
  it.effect('server-renders the groups and hydrates them without fetching again', () => {
    return Effect.gen(function* () {
      yield* requestedGroup(2);

      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      assert.match(page.html, /1 group.*2 images/su);
      assert.include(page.adopted, '/StudioApp/ToastProvider[]/GroupsPage[/groups]');
      assert.lengthOf(page.root.fetches(), 0);
      assert.strictEqual(page.head.title, 'Groups · FLUX Person Compose Studio');
    });
  });

  it.effect('opens with the skip link to the page and ends with the dock on the groups', () => {
    return Effect.gen(function* () {
      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      const shell = page.container.firstElementChild;

      assert.strictEqual(shell?.firstElementChild?.getAttribute('href'), '#main');
      assert.strictEqual(shell?.lastElementChild?.getAttribute('aria-label'), 'Studio');
      assert.strictEqual(page.container.querySelector('nav a[aria-current="page"]')?.getAttribute('href'), '/groups');
    });
  });

  it.effect('holds the stack of toasts between the page and the dock', () => {
    return Effect.gen(function* () {
      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      const stack = page.container.querySelector('[aria-label="Notifications"]');

      assert.strictEqual(stack?.parentElement, page.container.firstElementChild);
      assert.strictEqual(stack?.previousElementSibling?.tagName, 'MAIN');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      yield* requestedGroup(2);

      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      const violations = yield* accessibilityViolations(page.container);

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('ships a state the client entry decodes', () => {
    return Effect.gen(function* () {
      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      const state = yield* decodeShippedState(HtmlServer.serializeState(page.state));
      const route = yield* Schema.encodeEffect(StudioRoute)(StudioRoute.Groups());

      assert.deepStrictEqual(state['/StudioApp'], {
        route,
      });
    });
  });
});

layer(appAt('/library?image=draft-gone'), {
  buildPerTest: true,
})('Studio app on a deep link to an image the library no longer lists', (it) => {
  it.effect('server-renders the listing without issuing a command, leaving the correction of its address to the browser', () => {
    return Effect.gen(function* () {
      yield* submitted;

      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      assert.match(page.html, /1 image/u);
      assert.include(page.adopted, '/StudioApp/ToastProvider[]/LibraryPage[/library]');
    });
  });
});

layer(appAt('/library?filter=favorites'), {
  buildPerTest: true,
})('Studio app on the library', (it) => {
  it.effect('server-renders the library page of the filter its URL names, keyed by its path alone', () => {
    return Effect.gen(function* () {
      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      assert.include(page.adopted, '/StudioApp/ToastProvider[]/LibraryPage[/library]');
      assert.strictEqual(page.head.title, 'Favorites · FLUX Person Compose Studio');
    });
  });

  it.effect('names the image the library asks for in its address, keeping the rest of its search, and none once asked', () => {
    return Effect.gen(function* () {
      const resolution = yield* Effect.fromNullishOr(Option.getOrUndefined(StudioRoute.resolve('/library?filter=favorites')));
      const { route } = resolution;

      const story = yield* Story.make(StudioApp, {
        route,
      });

      story
        .send(
          StudioAppMessage.RequestedImage({
            image: ImageKeySchema.make('draft-first'),
          }),
        )
        .resolve(patchedImage(route, ImageKeySchema.make('draft-first')), 'navigated')
        .send(
          StudioAppMessage.RequestedImage({
            image: undefined,
          }),
        )
        .resolve(patchedImage(route, undefined), 'navigated');
    });
  });
});

layer(appAt('/groups/draft/group'), {
  buildPerTest: true,
})('Studio app on a group', (it) => {
  it.effect('names the image the group asks for in its address, and leaves for the groups once asked', () => {
    return Effect.gen(function* () {
      const resolution = yield* Effect.fromNullishOr(Option.getOrUndefined(StudioRoute.resolve('/groups/draft/group')));
      const { route } = resolution;

      const story = yield* Story.make(StudioApp, {
        route,
      });

      story
        .send(
          StudioAppMessage.RequestedImage({
            image: ImageKeySchema.make('draft-first'),
          }),
        )
        .resolve(patchedImage(route, ImageKeySchema.make('draft-first')), 'navigated')
        .send(StudioAppMessage.RequestedGroups())
        .resolve(
          Router.Push.make({
            route: StudioRoute.Groups(),
          }),
          'navigated',
        );
    });
  });
});

layer(appAt('/results/draft/request'), {
  buildPerTest: true,
})('Studio app on a page Effect UI does not render', (it) => {
  it.effect('renders only the main landmark', () => {
    return Effect.gen(function* () {
      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      assert.match(page.html, /<main id="main"><\/main>/u);
    });
  });

  it.effect('marks the library on the dock', () => {
    return Effect.gen(function* () {
      const page = yield* ssr(StudioApp, Router.props(StudioRoute));

      assert.strictEqual(page.container.querySelector('nav a[aria-current="page"]')?.getAttribute('href'), '/library');
    });
  });
});
