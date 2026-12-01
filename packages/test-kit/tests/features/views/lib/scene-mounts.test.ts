// @vitest-environment happy-dom

import { Component, Mount } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { assert, chai, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import { assertNoMount } from '#src/features/views/lib/scene-mounts.ts';

/**
 * A mount that does nothing, for the marks below to issue.
 */
const Mark = Mount.make('Mark', {}, (_node: HTMLElement) => {
  return Effect.succeed(Component.noop);
});

/**
 * A list of its `initialItems`, each issuing a {@link Mark}.
 */
const Marks = Html.component({
  message: Schema.Never,
  model: Schema.Array(Schema.String),
  name: 'Marks',
  props: Schema.Struct({
    initialItems: Schema.Array(Schema.String),
  }),
}).make({
  init: ($) => {
    return $.set($.props.initialItems);
  },
  update: ($) => {
    return $.model;
  },
  view: (h, items) => {
    return h.ul.children(
      ...Array.map(items, (item) => {
        return h.li.onMount(Mark()).children(item);
      }),
    );
  },
});

describe('Absent scene mounts', () => {
  it('passes when no mount of the scene is the one asked for', () => {
    const scene = HtmlScene.start(Marks, {
      initialItems: [],
    });

    assertNoMount(scene, Mark());
  });

  it('fails when the scene renders the mount', () => {
    const scene = HtmlScene.start(Marks, {
      initialItems: ['First'],
    });

    assert.throws(
      () => {
        assertNoMount(scene, Mark());
      },
      chai.AssertionError,
      /to throw an error$/u,
    );
  });

  it('fails when several of the scene mounts match, which is no proof that none does', () => {
    const scene = HtmlScene.start(Marks, {
      initialItems: ['First', 'Second'],
    });

    assert.throws(
      () => {
        assertNoMount(scene, Mark());
      },
      chai.AssertionError,
      /but got 'HtmlScene\.expectMount: 2 rendered/u,
    );
  });
});
