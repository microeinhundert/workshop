// @vitest-environment happy-dom

import { Mount, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { ButtonControl } from '#src/shared/ui/button/button.ts';
import { Motion } from '#src/shared/ui/motion/motion.ts';
import { ENTERING } from '#tests/helpers/motion-fixtures.ts';

/**
 * What the shelf under test hears: a press of its remove button, and its card's exit having played out.
 */
const ShelfMessage = UiSchema.TaggedEnum({
  CompletedAnimate: {},
  PressedRemove: {},
});

/**
 * A shelf holding one card that rises in, and shrinks out when the remove button is pressed, staying until its exit has
 * played out.
 */
const Shelf = Html.component({
  message: ShelfMessage,
  model: Schema.Struct({
    isLeaving: Schema.Boolean,
    isShown: Schema.Boolean,
  }),
  name: 'Shelf',
}).make({
  init: () => {
    return {
      isLeaving: false,
      isShown: true,
    };
  },
  update: {
    CompletedAnimate: ($) => {
      return $.evolve({
        isShown: false,
      });
    },
    PressedRemove: ($) => {
      return $.evolve({
        isLeaving: true,
      });
    },
  },
  view: (h, model) => {
    const card = h.article
      .attr('aria-label', 'Card')
      .onMount(
        Motion.Animate({
          ...ENTERING,
          isLeaving: model.isLeaving,
        }).pipe(
          Mount.map(() => {
            return ShelfMessage.CompletedAnimate();
          }),
        ),
      )
      .children('A card');

    return h.main.children(
      ButtonControl(h, {
        onPress: ShelfMessage.PressedRemove(),
        props: {
          variant: 'text',
        },
      }).children('Remove'),
      model.isShown ? card : null,
    );
  },
});

/**
 * The card on the shelf.
 */
const CARD = HtmlLocator.role('article', {
  name: 'Card',
});

/**
 * The shelf's remove button.
 */
const REMOVE = HtmlLocator.role('button', {
  name: 'Remove',
});

describe('Motion scene', () => {
  it.effect('keeps a leaving card on the shelf until its exit has played out', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Shelf, {});

      scene
        .expectMount(Motion.Animate(ENTERING))
        .click(REMOVE)
        .expectMount(
          Motion.Animate({
            ...ENTERING,
            isLeaving: true,
          }),
        )
        .expect(CARD)
        .toExist()
        .mounted(Motion.Animate, undefined)
        .expect(CARD)
        .toBeAbsent();
    });
  });
});
