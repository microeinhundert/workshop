// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Function, Option, Schema } from 'effect';

import { StudioAppUndoFailure } from '#src/app/ui/studio-app/studio-app-notice.ts';

/**
 * The messages of the component that holds the notice: none.
 */
const HolderMessage = UiSchema.TaggedEnum({
  Ignored: {},
});

/**
 * The reason an undo failed that the holder shows.
 */
const holding = (failure: Option.Option<string>) => {
  return Html.component({
    message: HolderMessage,
    model: Schema.Null,
    name: 'UndoFailureHolder',
  }).make({
    init: Function.constNull,
    update: {
      Ignored: ($) => {
        return $.model;
      },
    },
    view: (h) => {
      return h.div.children(
        StudioAppUndoFailure(h, {
          props: failure,
        }),
      );
    },
  });
};

describe('Studio app undo failure notice', () => {
  it.effect('says why a rejection could not be taken back as an alert', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(holding(Option.some('Studio could not take the rejection back')), {});

      scene.expect(Locator.attr('role', 'alert')).toExist().expect(Locator.text('Studio could not take the rejection back')).toExist();
    });
  });

  it.effect('says nothing while no undo failed', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(holding(Option.none()), {});

      scene.expect(Locator.attr('role', 'alert')).toBeAbsent();
    });
  });
});
