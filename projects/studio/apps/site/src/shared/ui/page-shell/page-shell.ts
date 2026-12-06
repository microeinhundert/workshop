import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/page-shell/page-shell.module.css';

/**
 * Options of {@link PageShell}.
 */
export interface PageShellOptions<Msg, Heading extends View.Children<Msg> = readonly [], Content extends View.Children<Msg> = readonly []> {
  /**
   * The content of the page.
   */
  readonly content: Content;
  /**
   * The heading of the page.
   */
  readonly heading?: Heading;
}

/**
 * Every Studio page: the main landmark, which the skip link jumps to, with the page's floating `heading` and its
 * `content`, which runs edge to edge beneath the head and the dock. A page reports its queries' loading and failure in
 * its content (`LoadingRegion` and its alert), and the toasts of its commands through the shell's `StudioToasts`.
 */
export const PageShell = <Msg, const Heading extends View.Children<Msg> = readonly [], const Content extends View.Children<Msg> = readonly []>(h: Html.H<Msg>, options: PageShellOptions<Msg, Heading, Content>) => {
  return h.main
    .attr('id', 'main')
    .class(styles.page)
    .children(options.heading ?? [], options.content);
};
