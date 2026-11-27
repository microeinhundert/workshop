import type { View } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { Effect, Schema } from 'effect';

/**
 * A view of a stateless primitive, drawn with the host's view helper; the host sends no messages.
 */
type PrimitiveView = (h: Html.H<never>) => View.Content<never>;

/**
 * A component that holds nothing and renders one primitive's view, so a stateless view function renders as a page does.
 */
const viewHost = (view: PrimitiveView) => {
  return Html.component({
    message: Schema.Never,
    model: Schema.Struct({}),
    name: 'ViewHost',
  }).make({
    init: () => {
      return {};
    },
    update: ($) => {
      return $.model;
    },
    view: (h) => {
      return view(h);
    },
  });
};

/**
 * Renders a primitive's view on the server and hydrates it in a fresh document, failing when hydration does not adopt
 * the server's markup; succeeds with the element that holds the hydrated view.
 */
export const renderedView = Effect.fn('renderedView')(function* (view: PrimitiveView) {
  const { container } = yield* ssr(viewHost(view), {});

  return container;
});
