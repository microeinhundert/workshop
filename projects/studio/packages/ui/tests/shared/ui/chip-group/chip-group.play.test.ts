// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { ChipGroup } from '#src/shared/ui/chip-group/chip-group.ts';

/**
 * What the page under test hears: a chip picked, by its value.
 */
const PageMessage = UiSchema.TaggedEnum({
  PickedChip: {
    value: Schema.String,
  },
});

/**
 * A page whose chip group starts with the `b` chip chosen, names its choice in an output and keeps what it is sent.
 */
const Page = Html.component({
  message: PageMessage,
  model: Schema.String,
  name: 'ChipPage',
}).make({
  init: Function.constant('b'),
  update: {
    PickedChip: ($, { value }) => {
      return $.set(value);
    },
  },
  view: (h, chosen) => {
    return h.main.children(
      ChipGroup(h, {
        onPick: (value) => {
          return PageMessage.PickedChip({
            value,
          });
        },
        props: {
          items: [
            {
              label: 'Alpha',
              value: 'a',
            },
            {
              label: 'Beta',
              value: 'b',
            },
          ],
          label: 'Letters',
          name: 'letter',
          value: chosen,
        },
      }),
      h.output.children(chosen),
    );
  },
});

/**
 * The chip of a label.
 */
const chipOf = (name: string) => {
  return HtmlLocator.role('radio', {
    name,
  });
};

/**
 * The tick inside the chip of a label.
 */
const tickOf = (name: string) => {
  return Locator.inside(chipOf(name), Locator.tag('svg'));
};

layer(TestHost.layer())('Chip group play', (it) => {
  it.effect('names the group and marks the chosen chip', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play
        .expect(
          HtmlLocator.role('radiogroup', {
            name: 'Letters',
          }),
        )
        .toExist();
      yield* play.expect(chipOf('Beta')).toHaveAttribute('aria-checked', 'true');
      yield* play.expect(chipOf('Alpha')).toHaveAttribute('aria-checked', 'false');
    });
  });

  it.effect('shows the tick on the chosen chip only, and moves it with the choice', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.expect(tickOf('Beta')).toExist();
      yield* play.expect(tickOf('Alpha')).toBeAbsent();

      yield* play.click(chipOf('Alpha'));

      yield* play.expect(tickOf('Alpha')).toExist();
      yield* play.expect(tickOf('Beta')).toBeAbsent();
    });
  });

  it.effect('submits the chosen chip as a form value of its name', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.expect(Locator.tag('input')).toHaveAttributes({
        name: 'letter',
        type: 'hidden',
        value: 'b',
      });
    });
  });

  it.effect('chooses the chip that is clicked', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.click(chipOf('Alpha'));

      yield* play.expect(Locator.tag('output')).toHaveText('a');
    });
  });

  it.effect('moves the choice to the next chip on an arrow key, holding one tab stop', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.expect(chipOf('Alpha')).toHaveAttribute('tabindex', '-1');
      yield* play.keydown(chipOf('Beta'), 'ArrowLeft');

      yield* play.expect(Locator.tag('output')).toHaveText('a');
    });
  });
});
