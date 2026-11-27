// @vitest-environment happy-dom
import { Mount, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { renderedView } from '@studio/test-kit/rendered-view.ts';
import { Array, Effect, MutableRef, Schema, Stream } from 'effect';

import { Button } from '#src/primitives/button/button.ts';
import { type AnimateArgs, Motion, type MovingNode } from '#src/primitives/motion/motion.ts';

/**
 * One motion an element was asked to play: its keyframes and whether its last frame holds.
 */
interface Played {
  readonly fill: FillMode | undefined;
  readonly keyframes: PropertyIndexedKeyframes;
}

/**
 * An element that records every motion it is asked to play, each one played out at once, sits where `place` says (which a test moves to stand in for a new layout), and
 * whose viewer asks to reduce motion when `isReduced`.
 */
const recordingElement = (
  options: {
    readonly isReduced: boolean;
  },
  place = MutableRef.make({
    left: 0,
    top: 0,
  }),
) => {
  const played = MutableRef.make<readonly Played[]>([]);

  const node: MovingNode = {
    animate: (keyframes, timing) => {
      MutableRef.update(played, (all) => {
        return Array.append(all, {
          fill: timing.fill,
          keyframes,
        });
      });

      return {
        finished: Promise.resolve(),
      };
    },
    get offsetLeft() {
      return MutableRef.get(place).left;
    },
    get offsetTop() {
      return MutableRef.get(place).top;
    },
    ownerDocument: {
      defaultView: {
        matchMedia: () => {
          return {
            matches: options.isReduced,
          };
        },
      },
    },
  };

  return {
    node,
    played,
  };
};

/**
 * The args a card is first drawn with: rising into place at its first slot.
 */
const ENTERING: AnimateArgs = {
  enter: 'rise',
  isLeaving: false,
  layout: '0',
};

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
      Button(h, {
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

/**
 * The motion of an element rising into place.
 */
const RISE: Played = {
  fill: 'auto',
  keyframes: {
    opacity: [0, 1],
    transform: ['translateY(12px)', 'none'],
  },
};

/**
 * The motion of an element shrinking out, holding its last frame until it is removed.
 */
const SHRINK: Played = {
  fill: 'forwards',
  keyframes: {
    opacity: [1, 0],
    transform: ['none', 'scale(0.94)'],
  },
};

layer(TestHost.layer())('Motion', (it) => {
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

  it.effect('lets an element rise in, follow its layout and shrink out, in that order', () => {
    return Effect.gen(function* () {
      const place = MutableRef.make({
        left: 0,
        top: 0,
      });

      const { node, played } = recordingElement(
        {
          isReduced: false,
        },
        place,
      );

      const moved = Stream.fromIterable([ENTERING, ENTERING]).pipe(
        Stream.tap(() => {
          return Effect.sync(() => {
            MutableRef.set(place, {
              left: 10,
              top: 40,
            });
          });
        }),
        Stream.concat(
          Stream.make({
            ...ENTERING,
            isLeaving: true,
          }),
        ),
      );

      yield* Effect.scoped(Motion.follow(node, ENTERING, moved));

      assert.deepStrictEqual(MutableRef.get(played), [
        RISE,
        {
          fill: 'auto',
          keyframes: {
            transform: ['translate(-10px, -40px)', 'none'],
          },
        },
        SHRINK,
      ]);
    });
  });

  it.effect('leaves an element that was already on the page where it is', () => {
    return Effect.gen(function* () {
      const { node, played } = recordingElement({
        isReduced: false,
      });

      const settled: AnimateArgs = {
        ...ENTERING,
        enter: 'none',
      };

      yield* Effect.scoped(
        Motion.follow(
          node,
          settled,
          Stream.make(settled, {
            ...settled,
            isLeaving: true,
          }),
        ),
      );

      assert.deepStrictEqual(MutableRef.get(played), [SHRINK]);
    });
  });

  it.effect('plays nothing and ends the exit at once when the person asks to reduce motion', () => {
    return Effect.gen(function* () {
      const { node, played } = recordingElement({
        isReduced: true,
      });

      yield* Effect.scoped(
        Motion.follow(
          node,
          ENTERING,
          Stream.make(ENTERING, {
            ...ENTERING,
            isLeaving: true,
          }),
        ),
      );

      assert.deepStrictEqual(MutableRef.get(played), []);
    });
  });

  it.effect('passes every accessibility check, adding nothing to what it moves', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.main.onMount(Motion.EnterPage()).children(h.h1.children('Library'));
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
      assert.strictEqual(view.querySelector('main')?.outerHTML, '<main><h1>Library</h1></main>');
    });
  });
});
