// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { RepeatIcon } from '@studio/icons/views/repeat.ts';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { renderedView } from '@studio/test-kit/rendered-view.ts';
import { Effect, Schema } from 'effect';

import { IconButton, IconButtonLink } from '#src/primitives/icon-button/icon-button.ts';

/**
 * What the toolbar under test hears: a press of its refresh button.
 */
const ToolbarMessage = UiSchema.TaggedEnum({
  PressedRefresh: {},
});

/**
 * A toolbar whose one icon button reports that it was pressed.
 */
const Toolbar = Html.component({
  message: ToolbarMessage,
  model: Schema.Struct({
    isRefreshing: Schema.Boolean,
  }),
  name: 'Toolbar',
}).make({
  init: () => {
    return {
      isRefreshing: false,
    };
  },
  update: {
    PressedRefresh: ($) => {
      return $.set({
        isRefreshing: true,
      });
    },
  },
  view: (h, model) => {
    return h.div.children(
      IconButton(h, {
        onPress: ToolbarMessage.PressedRefresh(),
        props: {
          label: 'Refresh status',
        },
      }).children(RepeatIcon(h)),
      h.output.children(model.isRefreshing ? 'Refreshing' : 'Idle'),
    );
  },
});

layer(TestHost.layer())('Icon button view', (it) => {
  it.effect('is named by its label and sends its press message when clicked', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Toolbar, {});

      scene
        .click(
          HtmlLocator.role('button', {
            name: 'Refresh status',
          }),
        )
        .expect(HtmlLocator.role('status'))
        .toHaveText('Refreshing');
    });
  });

  it.effect('shows its label as its tooltip and draws its size and tone', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return IconButton(h, {
          props: {
            label: 'Delete',
            size: 'large',
            tone: 'danger',
          },
        }).class('placed');
      });

      const button = view.querySelector('button');

      assert.strictEqual(button?.getAttribute('title'), 'Delete');
      assert.match(button?.className ?? '', /^button_\w+ danger_\w+ large_\w+ placed$/u);
    });
  });

  it.effect('names a link by its label and keeps its destination', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return IconButtonLink(h, {
          props: {
            href: '/groups',
            label: 'Back',
          },
        });
      });

      const link = view.querySelector('a');

      assert.strictEqual(link?.getAttribute('aria-label'), 'Back');
      assert.strictEqual(link?.getAttribute('href'), '/groups');
    });
  });

  it.effect('passes every accessibility check as a button and as a link', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.children(
          IconButton(h, {
            props: {
              label: 'Refresh status',
            },
          }),
          IconButtonLink(h, {
            props: {
              href: '/groups',
              label: 'Back',
            },
          }),
        );
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
