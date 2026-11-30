import type { View } from '@effect/ui';
import { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/badge/badge.module.css';

/**
 * How a badge sits on its ground: a tint of the field with a hairline edge on a surface of the page (`field`), or the
 * dense glass tint on a photograph (`glass`).
 */
export type BadgeTone = 'field' | 'glass';

/**
 * Props of {@link Badge}: its words and the ground it sits on.
 */
export interface BadgeProps {
  readonly label: string;
  readonly tone: BadgeTone;
}

/**
 * Options of {@link Badge}: the glyph in front of its words (`icon`) and its `props`.
 */
export interface BadgeOptions<Msg> {
  readonly icon: View.Content<Msg>;
  readonly props: BadgeProps;
}

/**
 * A badge, the Studio's one look for a short fact that is not a control (a snapshot's source, its licence): a compact,
 * set-height well with a glyph and a short name, whose name is trimmed to the cap height so the glyph and the letters sit
 * on its centre line. It is a plain span that takes no press; the caller chains the class that places it.
 */
export const Badge = <Msg>(h: Html.H<Msg>, options: BadgeOptions<Msg>) => {
  const { label, tone } = options.props;

  return h.span.class(Html.classNames(styles.badge, styles[tone])).children(h.span.attr('aria-hidden', 'true').class(styles.icon).children(options.icon), h.span.class(styles.label).children(label));
};
