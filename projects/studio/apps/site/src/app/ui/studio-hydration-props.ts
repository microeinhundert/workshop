import { type Renderer, Router } from '@effect/ui';
import { HtmlHydrate } from '@effect/ui/html';
import { Predicate } from 'effect';

import { StudioApp } from '#src/app/ui/studio-app/studio-app.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The props the Studio root hydrates with: those the server shipped (`~props`), which only a page answering a rejected
 * form carries, decoded with `HtmlHydrate.decodeProps`, else the props of the URL from the Router, the same the server
 * rendered with at that URL.
 */
export const studioHydrationProps = (state: Renderer.State) => {
  if (Predicate.isUndefined(state['~props'])) {
    return Router.props(StudioRoute);
  }

  return HtmlHydrate.decodeProps(StudioApp, state);
};
