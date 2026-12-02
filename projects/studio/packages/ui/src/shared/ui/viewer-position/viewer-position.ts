import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/viewer-position/viewer-position.module.css';

/**
 * Options of {@link ViewerPosition}: where the viewer is among what it shows, such as "2 of 4", as its `props`.
 */
export interface ViewerPositionOptions {
  readonly props: string;
}

/**
 * The position of a full-screen viewer in the top right corner, over the picture: the words `props` in the muted
 * colour, in figures of one width, opposite the close control and the title.
 */
export const ViewerPosition = <Msg>(h: Html.H<Msg>, options: ViewerPositionOptions) => {
  return h.span.class(styles.position).children(options.props);
};
