import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { Array } from 'effect';

import styles from '#src/shared/ui/page-state/page-state.module.css';

/**
 * How many faded tiles the backdrop of a page state shows, three rows of three.
 */
const GHOST_TILES = 9;

/**
 * The faded grid of empty tiles behind a page state, the outline of what will fill the page.
 */
const PageStateGhosts = <Msg>(h: Html.H<Msg>) => {
  return h.span
    .attr('aria-hidden', 'true')
    .class(styles.ghosts)
    .children(
      Array.makeBy(GHOST_TILES, (index) => {
        return h.span.key(`${index}`).class(styles.ghost);
      }),
    );
};

/**
 * Props of {@link PageState}: its title and the text under it, whether it stands below other content of the page (a
 * form or tools), where it needs no room for the page's heading and centres itself in the space that is left, and
 * whether it is the page's failure, whose text is announced as an alert.
 */
export interface PageStateProps {
  readonly isBelowContent?: boolean;
  readonly isFailure?: boolean;
  readonly text: string;
  readonly title: string;
}

/**
 * Options of {@link PageState}.
 */
export interface PageStateOptions<Msg, Icon extends View.Children<Msg>, Action extends View.Children<Msg> = readonly []> {
  /**
   * The action of the state.
   */
  readonly action?: Action;
  /**
   * The icon of the state.
   */
  readonly icon: Icon;
  /**
   * The props of {@link PageState}.
   */
  readonly props: PageStateProps;
}

/**
 * The state a page shows in place of its listing, the one view of an empty listing and of a failed query: the `icon` in
 * a glowing glass lens over a faded grid of empty tiles, the title, the text and the `action` onward, if there is one,
 * centred between the page's header and the dock, inside the inset its caller keeps the page's content in. A failure
 * announces its text as an alert.
 */
export const PageState = <Msg, const Icon extends View.Children<Msg>, const Action extends View.Children<Msg> = readonly []>(h: Html.H<Msg>, options: PageStateOptions<Msg, Icon, Action>) => {
  const { isBelowContent, isFailure, text, title } = options.props;

  return h.section
    .attr('id', isFailure === true ? 'failure-state' : 'empty-state')
    .class(styles.state, isBelowContent === true && styles.below)
    .children(
      h.div.class(styles.art).children(PageStateGhosts(h), h.span.attr('aria-hidden', 'true').class(styles.lens).children(options.icon)),
      h.h2.class(styles.title).children(title),
      h.p
        .attr('role', isFailure === true ? 'alert' : undefined)
        .class(styles.text)
        .children(text),
      options.action ?? [],
    );
};
