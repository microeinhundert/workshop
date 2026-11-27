// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Effect, Schema } from 'effect';

import { Button } from '#src/primitives/button/button.ts';
import { Motion } from '#src/primitives/motion/motion.ts';
import { PageTransition } from '#src/primitives/page-transition/page-transition.ts';
import { renderedView } from '#tests/helpers/rendered-view.ts';

/**
 * What the site under test hears: a press of one of its links, with the path it leads to.
 */
const SiteMessage = UiSchema.TaggedEnum({
  PressedLink: {
    path: Schema.String,
  },
});

/**
 * A site that shows the page of its path under a link to the library and a link to the album, as a root holds its
 * route.
 */
const Site = Html.component({
  message: SiteMessage,
  model: Schema.Struct({
    hasNavigated: Schema.Boolean,
    path: Schema.String,
  }),
  name: 'Site',
}).make({
  init: () => {
    return {
      hasNavigated: false,
      path: '/library',
    };
  },
  update: {
    PressedLink: ($, { path }) => {
      return $.set({
        hasNavigated: true,
        path,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      Button(h, {
        onPress: SiteMessage.PressedLink({
          path: '/library',
        }),
        props: {
          variant: 'text',
        },
      }).children('Library'),
      Button(h, {
        onPress: SiteMessage.PressedLink({
          path: '/album',
        }),
        props: {
          variant: 'text',
        },
      }).children('Album'),
      PageTransition(h, {
        props: {
          isEntering: model.hasNavigated,
          path: model.path,
        },
        view: [h.h1.children(model.path)],
      }),
    );
  },
});

/**
 * The heading of the page at `path`.
 */
const heading = (path: string) => {
  return HtmlLocator.role('heading', {
    name: path,
  });
};

layer(TestHost.layer())('PageTransition', (it) => {
  it.effect('lets each page the person navigates to rise in, but not the page the document was loaded with', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Site, {});

      scene
        .expect(heading('/library'))
        .toExist()
        .click(
          HtmlLocator.role('button', {
            name: 'Album',
          }),
        )
        .expectMount(Motion.EnterPage())
        .expect(heading('/album'))
        .toExist()
        .click(
          HtmlLocator.role('button', {
            name: 'Library',
          }),
        )
        .expectMount(Motion.EnterPage())
        .expect(heading('/library'))
        .toExist();
    });
  });

  it.effect('passes every accessibility check, adding nothing to the page it holds', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.main.children(
          PageTransition(h, {
            props: {
              isEntering: true,
              path: '/library',
            },
            view: [h.h1.children('Library')],
          }),
        );
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
      assert.strictEqual(view.querySelector('main')?.innerHTML, '<div><h1>Library</h1></div>');
    });
  });
});
