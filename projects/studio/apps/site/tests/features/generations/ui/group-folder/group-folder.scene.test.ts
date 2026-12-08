// @vitest-environment happy-dom

import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Motion } from '@microeinhundert/studio-ui/shared/ui/motion/motion.ts';
import { Effect, Function, Option, Schema } from 'effect';

import { GroupFolder } from '#src/features/generations/ui/group-folder/group-folder.ts';
import { COVERED } from '#tests/helpers/group-folder-fixtures.ts';

/**
 * A component that draws the covered folder second in its listing, entering as its props say.
 */
const FolderHost = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: 'FolderHost',
  props: Schema.Struct({
    enter: Schema.Literals(['none', 'rise']),
  }),
}).make({
  init: Function.constant({}),
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    return h.main.children(
      GroupFolder(h, {
        props: {
          card: COVERED,
          enter: h.props.enter,
          index: 1,
          isPlaceholder: false,
          zone: Option.none(),
        },
      }),
    );
  },
});

describe('Group folder scene', () => {
  it.effect('enters as asked and glides by its place in the listing', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(FolderHost, {
        enter: 'rise',
      });

      scene.expectMount(
        Motion.Animate({
          enter: 'rise',
          isLeaving: false,
          layout: '1',
        }),
      );
    });
  });
});
