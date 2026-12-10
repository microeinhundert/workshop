import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/viewer-title/viewer-title.module.css';

/**
 * Options of {@link ViewerTitle}.
 */
export interface ViewerTitleOptions<Msg, Words extends View.Children<Msg>> {
  /**
   * The words of the title, which the caller sets in a `<strong>`, and a link under them if the caller has one.
   */
  readonly view: Words;
}

/**
 * The title of a full-screen viewer, in a header over the picture at the top: centred on a wide screen, and on a phone
 * beside the close control. It is never an action itself; the caller sets its words in a `<strong>`, may add a link
 * under them, or leaves them out.
 */
export const ViewerTitle = <Msg, const Words extends View.Children<Msg>>(h: Html.H<Msg>, options: ViewerTitleOptions<Msg, Words>) => {
  return h.header.class(styles.title).children(options.view);
};
