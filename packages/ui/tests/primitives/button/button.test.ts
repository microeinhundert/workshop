// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { renderedView } from '@studio/test-kit/rendered-view.ts';
import { Effect, Schema } from 'effect';

import { Button, ButtonLink } from '#src/primitives/button/button.ts';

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

layer(TestHost.layer())('Button view', (it) => {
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

  it.effect('draws its variant, filling its row when wide, and keeps the class that places it', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Button(h, {
          props: {
            isWide: true,
            variant: 'danger',
          },
        })
          .class('placed')
          .children('Delete');
      });

      assert.match(view.querySelector('button')?.className ?? '', /^button_\w+ danger_\w+ wide_\w+ placed$/u);
      assert.strictEqual(view.querySelector('button')?.getAttribute('type'), 'button');
    });
  });

  it.effect('draws a text button as an underlined label', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Button(h, {
          props: {
            variant: 'text',
          },
        }).children('Cancel');
      });

      assert.match(view.querySelector('button')?.className ?? '', /^text_\w+$/u);
    });
  });

  it.effect('leads a button link to its destination', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ButtonLink(h, {
          props: {
            href: '/groups',
            variant: 'secondary',
          },
        }).children('Groups');
      });

      assert.strictEqual(view.querySelector('a')?.getAttribute('href'), '/groups');
      assert.match(view.querySelector('a')?.className ?? '', /^button_\w+ secondary_\w+$/u);
    });
  });

  it.effect('passes every accessibility check as a button and as a link', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.children(
          Button(h, {
            props: {
              variant: 'primary',
            },
          }).children('Save'),
          ButtonLink(h, {
            props: {
              href: '/groups',
              variant: 'secondary',
            },
          }).children('Groups'),
        );
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
