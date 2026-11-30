import type { View } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlScene, ssr } from '@effect/ui/html/testing';
import { Effect, Function, Schema } from 'effect';

import { type SendingView, submissionHost } from '#src/features/views/lib/submission-host.ts';

/**
 * A stateless Effect UI view, such as a primitive's or a presentational component's, drawn with the host's view helper;
 * the host sends no messages.
 */
type StatelessView = (h: Html.H<never>) => View.Content<never>;

/**
 * A component that holds nothing and renders one stateless view, so a view function renders as a page does.
 */
const viewHost = (view: StatelessView) => {
  return Html.component({
    message: Schema.Never,
    model: Schema.Struct({}),
    name: 'ViewHost',
  }).make({
    init: Function.constant({}),
    update: ($) => {
      return $.model;
    },
    view: (h) => {
      return view(h);
    },
  });
};

/**
 * Renders a stateless view on the server and hydrates it in a fresh document, succeeding with the element that holds
 * the hydrated view. It fails with its cause when the view throws, which `ssr` alone shows only as a fallback section,
 * and when hydration does not adopt the server's markup. The throw is read by starting a scene with `HtmlScene.start`,
 * not `HtmlScene.make`: the end check of `make` fails the test on a mount nothing acknowledged, and a view with
 * mounts, such as one with an animation, would fail it.
 */
export const renderedView = Effect.fn('renderedView')(function* (view: StatelessView) {
  const host = viewHost(view);
  yield* Effect.sync(() => {
    return HtmlScene.start(host, {});
  });

  const { container } = yield* ssr(host, {});

  return container;
});

/**
 * Renders a view that sends messages (a form's `onSubmit`, an input's `onEnter`) the way {@link renderedView} renders a
 * stateless one, drawn with the message the host makes for each named submission (`submissionHost`). The element it
 * succeeds with holds the hydrated view and the output `sent` that lists the messages the host was sent.
 */
export const renderedSendingView = Effect.fn('renderedSendingView')(function* (view: SendingView) {
  const host = submissionHost(view);
  yield* Effect.sync(() => {
    return HtmlScene.start(host, {});
  });

  const { container } = yield* ssr(host, {});

  return container;
});
