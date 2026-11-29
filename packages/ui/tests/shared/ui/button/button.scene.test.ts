// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Button } from '#src/shared/ui/button/button.ts';

/**
 * What the form under test hears: a press of its save button.
 */
const FormMessage = UiSchema.TaggedEnum({
  PressedSave: {},
});

/**
 * A form whose save button counts its presses, and is disabled but focusable while `isSaving`.
 */
const SaveForm = Html.component({
  message: FormMessage,
  model: Schema.Struct({
    presses: Schema.Int,
  }),
  name: 'SaveForm',
  props: Schema.Struct({
    isSaving: Schema.Boolean,
  }),
}).make({
  init: () => {
    return {
      presses: 0,
    };
  },
  update: {
    PressedSave: ($) => {
      return $.evolve({
        presses: (presses) => {
          return presses + 1;
        },
      });
    },
  },
  view: (h, model) => {
    return h.div.children(
      Button(h, {
        onPress: FormMessage.PressedSave(),
        props: {
          disabled: h.props.isSaving,
          focusableWhenDisabled: true,
          variant: 'primary',
        },
      }).children('Save'),
      h.output.children(String(model.presses)),
    );
  },
});

/**
 * The save button, by its role and name.
 */
const SAVE = HtmlLocator.role('button', {
  name: 'Save',
});

describe('Button view scene', () => {
  it.effect('sends its press message when clicked', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SaveForm, {
        isSaving: false,
      });

      scene.click(SAVE).expect(HtmlLocator.role('status')).toHaveText('1');
    });
  });

  it.effect('stays in the tab order while disabled and ignores clicks', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SaveForm, {
        isSaving: true,
      });

      scene
        .expect(SAVE)
        .toHaveAttributes({
          'aria-disabled': 'true',
          disabled: false,
        })
        .click(SAVE)
        .expectIgnored()
        .expect(HtmlLocator.role('status'))
        .toHaveText('0');
    });
  });
});
