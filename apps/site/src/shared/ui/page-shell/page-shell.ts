import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/page-frame/page-frame.module.css';

/**
 * Every Studio page: the main landmark, which the skip link jumps to, with the page's floating `heading` and its
 * `content`, which runs edge to edge beneath the head and the dock. A page reports its queries' loading and failure in
 * its content (`Loading.Region` and its alert), and the toasts of its commands through the shell's `StudioToasts`.
 */
export const PageShell = <Msg, const Heading extends View.Children<Msg> = readonly [], const Content extends View.Children<Msg> = readonly []>(
  h: Html.H<Msg>,
  options: {
    readonly content: Content;
    readonly heading?: Heading;
  },
) => {
  return h.main
    .attr('id', 'main')
    .class(styles.page)
    .children(...(options.heading ?? []), ...options.content);
};
