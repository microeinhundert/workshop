// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { HtmlServer } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { assert, describe, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect, Option, Schema } from 'effect';

import { RenderedStateSchema } from '#src/app/ui/rendered-state.ts';
import { StudioAppModel } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { StudioApp } from '#src/app/ui/studio-app/studio-app.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { requestedGroup, submitted } from '#tests/helpers/application-scenarios.ts';
import { studioAppAt } from '#tests/helpers/studio-app-at.ts';

/**
 * Decodes the state a server render ships, as the client entry reads it from its state script.
 */
const decodeShippedState = Schema.decodeUnknownEffect(Schema.fromJsonString(RenderedStateSchema));

describe('Studio app', () => {
  layer(studioAppAt('/groups'), {
    buildPerTest: true,
  })('on a ported page', (it) => {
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
        assert.strictEqual(stack?.previousElementSibling?.firstElementChild?.tagName, 'MAIN');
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

        const model = yield* Schema.encodeEffect(Schema.toCodecJson(StudioAppModel))({
          failedLookup: Option.none(),
          failedUndo: Option.none(),
          isEntering: false,
          route: StudioRoute.Groups(),
        });

        assert.deepStrictEqual(state['/StudioApp'], model);
      });
    });
  });

  layer(studioAppAt('/library?image=draft-gone'), {
    buildPerTest: true,
  })('on a deep link to an image the library no longer lists', (it) => {
    it.effect('server-renders the listing without issuing a command, leaving the correction of its address to the browser', () => {
      return Effect.gen(function* () {
        yield* submitted;

        const page = yield* ssr(StudioApp, Router.props(StudioRoute));

        assert.match(page.html, /1 image/u);
        assert.include(page.adopted, '/StudioApp/ToastProvider[]/LibraryPage[/library]');
      });
    });
  });

  layer(studioAppAt('/library?filter=favorites'), {
    buildPerTest: true,
  })('on the library', (it) => {
    it.effect('server-renders the library page of the filter its URL names, keyed by its path alone', () => {
      return Effect.gen(function* () {
        const page = yield* ssr(StudioApp, Router.props(StudioRoute));

        assert.include(page.adopted, '/StudioApp/ToastProvider[]/LibraryPage[/library]');
        assert.strictEqual(page.head.title, 'Favorites · FLUX Person Compose Studio');
      });
    });
  });

  layer(studioAppAt('/no/such/page'), {
    buildPerTest: true,
  })('on a page Effect UI does not render', (it) => {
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
});
