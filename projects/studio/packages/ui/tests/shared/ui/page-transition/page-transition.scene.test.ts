// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { ButtonControl } from '#src/shared/ui/button/button.ts';
import { Motion } from '#src/shared/ui/motion/motion.ts';
import { PageTransition } from '#src/shared/ui/page-transition/page-transition.ts';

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
      ButtonControl(h, {
        onPress: SiteMessage.PressedLink({
          path: '/library',
        }),
        props: {
          variant: 'text',
        },
      }).children('Library'),
      ButtonControl(h, {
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
      }).children(h.h1.children(model.path)),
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

describe('PageTransition scene', () => {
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
});
