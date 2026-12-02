// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { RepeatIcon } from '@microeinhundert/studio-icons/shared/ui/repeat.ts';
import { Effect, Schema } from 'effect';

import { IconButton } from '#src/shared/ui/icon-button/icon-button.ts';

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

describe('Icon button view scene', () => {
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
});
