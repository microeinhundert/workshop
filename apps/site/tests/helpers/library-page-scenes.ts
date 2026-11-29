import { Component, type Mount } from '@effect/ui';
import { HtmlScene } from '@effect/ui/html/testing';
import { Motion } from '@studio/ui/primitives/motion/motion.ts';
import { Array, Effect, Function, Option } from 'effect';

import { ListFavorites, ListImages } from '#src/features/generations/client/listing-queries.ts';
import type { LibraryQuery } from '#src/features/generations/model/library-query.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import type { LibraryPageProps } from '#src/pages/library/library-page/library-page-messages.ts';
import { LibraryPageNoDeps } from '#src/pages/library/library-page/library-page.ts';
import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import type { OperationError } from '#src/shared/model/studio-failures.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * A page of one ready image.
 */
export const ONE_IMAGE: ListingPage = {
  generations: [imageCard('first')],
  nextCursor: Option.none(),
};

/**
 * The page of {@link ONE_IMAGE} once a newer image joined it.
 */
export const TWO_IMAGES: ListingPage = {
  generations: [imageCard('newer'), imageCard('first')],
  nextCursor: Option.none(),
};

/**
 * A page that lists no image.
 */
export const NO_IMAGES: ListingPage = {
  generations: [],
  nextCursor: Option.none(),
};

/**
 * The page's props for the newest images of the given filter.
 */
export const newest = (filter?: LibraryFilter): typeof LibraryPageProps.Type => {
  return {
    query: Option.match(Option.fromUndefinedOr(filter), {
      onNone: Function.constant<LibraryQuery>({}),
      onSome: (shown) => {
        return {
          filter: shown,
        };
      },
    }),
  };
};

/**
 * The library page with both listings answered by the given fetch, each page marked with the listing it came from.
 */
export const libraryPageAnswering = (fetch: Effect.Effect<ListingPage, OperationError>) => {
  return LibraryPageNoDeps.pipe(Component.provide([ListImages.toLayer(fetch.pipe(Function.constant, Effect.succeed)), ListFavorites.toLayer(fetch.pipe(Function.constant, Effect.succeed))]));
};

/**
 * The motion of a tile entering as `enter` says at `index` of the listing.
 */
export const placedTile = (enter: 'none' | 'rise', index: number) => {
  return Motion.Animate({
    enter,
    isLeaving: false,
    layout: String(index),
  });
};

/**
 * The scene with the motion of the first `count` tiles of its stand-in acknowledged, which draw at once and leave as
 * the loaded page replaces them.
 */
export const withStandInTiles = <
  Steps extends {
    readonly expectMount: (mount: Mount.Any) => Steps;
  },
>(
  scene: Steps,
  count: number,
) => {
  return Array.reduce(Array.range(0, count - 1), scene, (steps, index) => {
    return steps.expectMount(placedTile('none', index));
  });
};

/**
 * A scene of the library page for the newest images of the given filter, its address naming the given image if any,
 * with the motion of its 24 stand-in tiles acknowledged.
 */
export const libraryScene = (filter?: LibraryFilter, image?: string) => {
  const props = Option.match(Option.fromUndefinedOr(image), {
    onNone: () => {
      return newest(filter);
    },
    onSome: (named) => {
      return {
        ...newest(filter),
        image: ImageKeySchema.make(named),
      };
    },
  });

  return Effect.map(HtmlScene.make(LibraryPageNoDeps, props), (scene) => {
    return withStandInTiles(scene, 24);
  });
};
