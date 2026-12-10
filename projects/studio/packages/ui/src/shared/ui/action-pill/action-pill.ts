import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/action-pill/action-pill.module.css';

/**
 * Options of {@link ActionPill}.
 */
export interface ActionPillOptions<Msg, Controls extends View.Children<Msg>> {
  /**
   * The controls the pill holds.
   */
  readonly view: Controls;
}

/**
 * The floating glass pill centred along the bottom of a full-screen viewer, which holds its round controls
 * ({@link ActionPillButton}).
 */
export const ActionPill = <Msg, const Controls extends View.Children<Msg>>(h: Html.H<Msg>, options: ActionPillOptions<Msg, Controls>) => {
  return h.div.class(styles.pill).children(options.view);
};

/**
 * Props of {@link ActionPillButton}: the name that names it, since it shows only its icon, and its tone: `danger` for
 * what destroys something.
 */
export interface ActionPillButtonProps {
  readonly label: string;
  readonly tone?: 'danger';
}

/**
 * Options of {@link ActionPillButton}.
 */
export interface ActionPillButtonOptions {
  /**
   * The props of the button.
   */
  readonly props: ActionPillButtonProps;
}

/**
 * One round control of an {@link ActionPill}: a button named `label` that shows only its icon, which turns to the
 * favorite's colour and fills its icon while it is `aria-pressed`. The caller chains the icon, its press and any
 * further attributes.
 */
export const ActionPillButton = <Msg>(h: Html.H<Msg>, options: ActionPillButtonOptions) => {
  const { label, tone } = options.props;

  return h.button
    .attrs({
      'aria-label': label,
      type: 'button',
    })
    .class(styles.button, tone === 'danger' && styles.danger);
};

/**
 * Options of {@link ActionPillLink}: the props of the link.
 */
export interface ActionPillLinkOptions {
  /**
   * The props of the link.
   */
  readonly props: ActionPillButtonProps & {
    readonly href: string;
  };
}

/**
 * One round control of an {@link ActionPill} that leads somewhere or downloads a file: a link named `label` that
 * looks as {@link ActionPillButton} does. The caller chains the icon and any further attributes.
 */
export const ActionPillLink = <Msg>(h: Html.H<Msg>, options: ActionPillLinkOptions) => {
  const { href, label, tone } = options.props;

  return h.a
    .attrs({
      'aria-label': label,
      href,
    })
    .class(styles.button, tone === 'danger' && styles.danger);
};
