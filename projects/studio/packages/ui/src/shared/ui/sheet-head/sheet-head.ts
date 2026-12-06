import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/sheet-head/sheet-head.module.css';

/**
 * Options of {@link SheetHead}.
 */
export interface SheetHeadOptions<Msg, Subtitle extends View.Children<Msg>> {
  /**
   * The words of the title.
   */
  readonly props: string;
  /**
   * The subtitle under the title.
   */
  readonly view: Subtitle;
}

/**
 * The head of a sheet's details: their title over a subtitle that states the subject at a glance.
 */
export const SheetHead = <Msg, const Subtitle extends View.Children<Msg>>(h: Html.H<Msg>, options: SheetHeadOptions<Msg, Subtitle>) => {
  return h.header.class(styles.head).children(h.h2.class(styles.title).children(options.props), h.p.class(styles.subtitle).children(options.view));
};
