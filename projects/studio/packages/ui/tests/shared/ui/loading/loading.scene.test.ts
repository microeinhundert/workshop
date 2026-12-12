// @vitest-environment happy-dom

import { Query, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { Duration, Effect, Function, Schema } from 'effect';

import { ButtonControl } from '#src/shared/ui/button/button.ts';
import { LoadingAvatar, LoadingIcon, LoadingImage, LoadingRegion, LoadingText } from '#src/shared/ui/loading/loading.ts';
import { Placeholder } from '#src/shared/ui/placeholder/placeholder.ts';

/**
 * The album's title while it loads, of a typical title's length.
 */
const PLACEHOLDER_TITLE = Placeholder.make(Schema.String, 'An album of typical length');

/**
 * The query that fetches the album's title.
 */
class GetAlbumTitle extends Query.Service<GetAlbumTitle>()('albums/GetAlbumTitle', {
  args: {},
  error: Schema.Never,
  staleTime: Duration.seconds(30),
  success: Schema.String,
}) {}

/**
 * What the album under test hears: a press of its open button.
 */
const AlbumMessage = UiSchema.TaggedEnum({
  PressedOpen: {},
});

/**
 * An album drawn with one view while its title loads and once it has: the title, cover, owner and favorite mark as
 * leaves and an open button inside the region. Its title is a query's result, which the view shows through
 * `Placeholder.of`; the model holds only what the person did.
 */
const Album = Html.component({
  message: AlbumMessage,
  model: Schema.Struct({
    isOpened: Schema.Boolean,
  }),
  name: 'Album',
  queries: {
    title: {
      args: Function.constant({}),
      query: GetAlbumTitle,
    },
  },
}).make({
  init: () => {
    return {
      isOpened: false,
    };
  },
  update: {
    PressedOpen: ($) => {
      return $.evolve({
        isOpened: true,
      });
    },
  },
  view: (h, model) => {
    const title = Placeholder.of(h.queries.title, PLACEHOLDER_TITLE);
    const isPlaceholder = Placeholder.isPlaceholder(title);

    return h.main.children(
      LoadingRegion(h, {
        props: {
          isLoading: isPlaceholder,
          label: 'Loading the album',
        },
        view: [
          h.h1.children(
            LoadingText(h, {
              props: {
                isPlaceholder,
              },
            }).children(title.value),
          ),
          LoadingImage(h, {
            props: {
              alt: 'Cover of the album',
              isPlaceholder,
              src: '/cover.webp',
            },
          }),
          LoadingAvatar(h, {
            props: {
              isPlaceholder,
            },
          }).children('AB'),
          LoadingIcon(h, {
            props: {
              isPlaceholder,
            },
          }).children(StarIcon(h)),
          ButtonControl(h, {
            onPress: AlbumMessage.PressedOpen(),
            props: {
              variant: 'secondary',
            },
          }).children(model.isOpened ? 'Opened' : 'Open'),
        ],
      }),
    );
  },
});

/**
 * The album's open button, by its role and name.
 */
const OPEN = HtmlLocator.role('button', {
  name: 'Open',
});

/**
 * The region's announcement.
 */
const STATUS = HtmlLocator.role('status');

describe('Loading region scene', () => {
  it.effect('keeps the controls in it out of reach while it loads and hands them over once loaded', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Album, {});

      scene
        .expect(OPEN)
        .toBeAbsent()
        .expect(STATUS)
        .toHaveText('Loading the album')
        .loaded('title', 'Summer')
        .expect(STATUS)
        .toHaveText('')
        .click(OPEN)
        .expect(
          HtmlLocator.role('button', {
            name: 'Opened',
          }),
        )
        .toExist();
    });
  });
});
