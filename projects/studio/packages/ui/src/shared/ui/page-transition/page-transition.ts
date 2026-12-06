import type { Html } from '@effect/ui/html';

import { Motion } from '#src/shared/ui/motion/motion.ts';

/**
 * Props of {@link PageTransition}: the path of the page it holds, which keys it, so a new path draws a fresh page and a
 * change to the search alone keeps it, and whether that page is entering.
 */
export interface PageTransitionProps {
  /**
   * Whether the page is entering. The page root decides it and keeps it in its own model: false for the page the
   * document was loaded with, and true from the first change of route its `Router.subscription` reports that leads to
   * another path, so every page shown after that rises in; a page that starts entering only on a later render would
   * rise in where it stands.
   */
  readonly isEntering: boolean;
  readonly path: string;
}

/**
 * Options of {@link PageTransition}.
 */
export interface PageTransitionOptions {
  /**
   * The props of the transition.
   */
  readonly props: PageTransitionProps;
}

/**
 * The page a route shows, keyed by its path, whose parts rise into place once it is committed when it enters
 * (`Motion.EnterPage`: every child of the page's main landmark but its head, which swaps in place), and which is simply
 * there under reduced motion or on the page the document was loaded with. It returns the page's builder, and the
 * caller chains the page, so a skip link and a dock outside it stay put. It moves the page with element animations
 * rather than a view transition: Safari drops `backdrop-filter` from elements a view transition captures, and the
 * Studio's glass leans on it (commit 270ef6d took view transitions off the Site's page changes for this). Effect UI's
 * browser Router moves focus and announces the page once the navigation has settled, so it does neither itself.
 */
export const PageTransition = <Msg>(h: Html.H<Msg>, options: PageTransitionOptions) => {
  const page = h.div.key(options.props.path);

  if (!options.props.isEntering) {
    return page;
  }

  return page.onMount(Motion.EnterPage());
};
