import type { View } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlScene, ssr } from '@effect/ui/html/testing';
import { Effect, Function, Schema } from 'effect';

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
 * Renders a stateless view on the server and hydrates it in a fresh document, failing with its cause when the view throws (``ssr` alone renders such a view as an empty section) and when hydration does not adopt
 * the server's markup; succeeds with the element that holds the hydrated view.
 */
export const renderedView = Effect.fn('renderedView')(function* (view: StatelessView) {
  const host = viewHost(view);
  yield* Effect.sync(() => {
    return HtmlScene.start(host, {});
  });

  const { container } = yield* ssr(host, {});

  return container;
});
