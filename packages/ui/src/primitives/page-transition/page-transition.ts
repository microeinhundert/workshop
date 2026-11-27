import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import { Motion } from '#src/primitives/motion/motion.ts';

/**
 * Props of {@link PageTransition}: the path of the page it holds, which keys it, so a new path draws a fresh page and a
 * change to the search alone keeps it, and whether that page is entering. The page root decides `isEntering` and keeps
 * it in its own model: false for the page the document was loaded with, and true from the first change of route its
 * `Router.subscription` reports, so every page shown after that rises in.
 */
export interface PageTransitionProps {
  readonly isEntering: boolean;
  readonly path: string;
}

/**
 * The page a route shows, keyed by its path, which rises into place when it enters, as the Remix kit's `enterPage`
 * lets a newly shown page, and is simply there under reduced motion or on the page the document was loaded with. It
 * holds the parts of the page that change, so a top bar and a dock outside it stay put. It moves the page with element
 * animations rather than a view transition: Safari drops `backdrop-filter` from elements a view transition captures, and
 * the Studio's glass leans on it (commit 270ef6d took view transitions off the Site's page changes for this). Effect
 * UI's browser Router moves focus and announces the page once the navigation has settled, so it does neither itself.
 */
export const PageTransition = <Msg, Content extends View.Children<Msg>>(
  h: Html.H<Msg>,
  options: {
    readonly props: PageTransitionProps;
    readonly view: Content;
  },
) => {
  const page = h.div.key(options.props.path).children(options.view);

  if (!options.props.isEntering) {
    return page;
  }

  return page.onMount(Motion.EnterPage());
};
