// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { SelectControl } from '#src/shared/ui/select/select.ts';

/**
 * What the page under test hears: its select asked to open or close, or a choice was picked, by its value.
 */
const PageMessage = UiSchema.TaggedEnum({
  OpenedSelect: {},
  PickedChoice: {
    value: Schema.String,
  },
  RequestedCloseSelect: {},
});

/**
 * The page's state: whether the select's popup is open, and the value it holds.
 */
const PageModel = Schema.Struct({
  isOpen: Schema.Boolean,
  value: Schema.String,
});

/**
 * A page whose select starts on the choice with no value, keeps what it asks for and shows the value in an output.
 */
const Page = Html.component({
  message: PageMessage,
  model: PageModel,
  name: 'SelectPage',
}).make({
  init: Function.constant({
    isOpen: false,
    value: '',
  }),
  update: {
    OpenedSelect: ($) => {
      return $.evolve({
        isOpen: true,
      });
    },
    PickedChoice: ($, { value }) => {
      return $.evolve({
        isOpen: false,
        value,
      });
    },
    RequestedCloseSelect: ($) => {
      return $.evolve({
        isOpen: false,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      SelectControl(h, {
        icon: h.span.children('i'),
        onClose: PageMessage.RequestedCloseSelect(),
        onOpen: PageMessage.OpenedSelect(),
        onPick: (value) => {
          return PageMessage.PickedChoice({
            value,
          });
        },
        props: {
          items: [
            {
              label: 'Any size',
              value: '',
            },
            {
              label: 'At least 2 MP',
              value: '2',
            },
            {
              label: 'At least 6 MP',
              value: '6',
            },
          ],
          label: 'Original size',
          name: 'minMegapixels',
          open: model.isOpen,
          value: model.value,
        },
      }),
      h.output.children(`[${model.value}]`),
    );
  },
});

/**
 * The select's trigger, named by the label of the select.
 */
const TRIGGER = HtmlLocator.role('combobox', {
  name: 'Original size',
});

/**
 * The choice of a label in the open popup.
 */
const choiceOf = (name: string) => {
  return HtmlLocator.role('option', {
    name,
  });
};

layer(TestHost.layer())('Select play', (it) => {
  it.effect('names the trigger by its label and shows the choice that is chosen, even the one with no value', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.expect(TRIGGER).toHaveText('Any size');
      yield* play.expect(TRIGGER).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it.effect('submits the chosen value as a form value under its name', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.click(TRIGGER);
      yield* play.click(choiceOf('At least 6 MP'));

      yield* play.expect(Locator.attr('name', 'minMegapixels')).toHaveAttribute('type', 'hidden');
      yield* play.expect(Locator.attr('name', 'minMegapixels')).toHaveValue('6');
    });
  });

  it.effect('opens its popup of choices on the arrow key, which marks the chosen choice', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.keydown(TRIGGER, 'ArrowDown');

      yield* play.expect(TRIGGER).toHaveAttribute('aria-expanded', 'true');
      yield* play.expect(choiceOf('At least 6 MP')).toHaveAttribute('aria-selected', 'false');
      yield* play.expect(choiceOf('Any size')).toHaveAttribute('aria-selected', 'true');
    });
  });

  it.effect('picks the choice that is pressed, and closes', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.click(TRIGGER);
      yield* play.click(choiceOf('At least 6 MP'));

      yield* play.expect(Locator.tag('output')).toHaveText('[6]');
      yield* play.expect(TRIGGER).toHaveText('At least 6 MP');
      yield* play.expect(TRIGGER).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it.effect('picks the empty choice as an empty value', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.click(TRIGGER);
      yield* play.click(choiceOf('At least 2 MP'));
      yield* play.click(TRIGGER);
      yield* play.click(choiceOf('Any size'));

      yield* play.expect(Locator.tag('output')).toHaveText('[]');
      yield* play.expect(TRIGGER).toHaveText('Any size');
    });
  });

  it.effect('closes on Escape without picking', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.keydown(TRIGGER, 'ArrowDown');
      yield* play.keydown(choiceOf('Any size'), 'Escape');

      yield* play.expect(TRIGGER).toHaveAttribute('aria-expanded', 'false');
      yield* play.expect(Locator.tag('output')).toHaveText('[]');
    });
  });

  it.effect('picks the highlighted choice with Enter after the arrow keys moved it', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Page, {});

      yield* play.keydown(TRIGGER, 'ArrowDown');
      yield* play.keydown(choiceOf('Any size'), 'ArrowDown');
      yield* play.keydown(choiceOf('At least 2 MP'), 'Enter');

      yield* play.expect(Locator.tag('output')).toHaveText('[2]');
    });
  });
});
