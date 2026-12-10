import { Button, type ButtonProps } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/icon-button/icon-button.module.css';

/**
 * How an icon button or icon button link looks and is named: the label that names it, since it shows only its icon,
 * whether it is quiet (a bare, muted icon on the glass behind it), its size, and its tone: `danger` for what destroys
 * something, `warning` for what needs attention.
 */
export interface IconButtonLook {
  readonly label: string;
  readonly quiet?: boolean;
  readonly size?: 'large';
  readonly tone?: 'danger' | 'warning';
}

/**
 * Props of {@link IconButton}: its look and the kit button's disabled state and type.
 */
export interface IconButtonProps extends ButtonProps, IconButtonLook {}

/**
 * Props of {@link IconButtonLink}: its look and where it leads.
 */
export interface IconButtonLinkProps extends IconButtonLook {
  readonly href: string;
}

/**
 * The name and classes of an icon button with the given look: its label names it for screen readers and as its
 * tooltip.
 */
const lookAttributes = (look: IconButtonLook) => {
  return {
    'aria-label': look.label,
    class: Html.classNames(styles.button, look.quiet === true && styles.quiet, look.tone === 'danger' && styles.danger, look.tone === 'warning' && styles.warning, look.size === 'large' && styles.large),
    title: look.label,
  };
};

/**
 * Options of {@link IconButton}.
 */
export interface IconButtonOptions<Msg> {
  /**
   * The message a press sends.
   */
  readonly onPress?: Msg;
  /**
   * The props of the button.
   */
  readonly props: IconButtonProps;
}

/**
 * A round lens of glass holding only an icon, on the kit's `Button`: a press sends `onPress`. The caller chains the
 * icon, the class that places it and any further attributes.
 */
export const IconButton = <Msg>(h: Html.H<Msg>, options: IconButtonOptions<Msg>) => {
  return Button(h, {
    onPress: options.onPress,
    props: options.props,
  }).attrs(lookAttributes(options.props));
};

/**
 * Options of {@link IconButtonLink}.
 */
export interface IconButtonLinkOptions {
  /**
   * The props of the link.
   */
  readonly props: IconButtonLinkProps;
}

/**
 * A link that looks like an {@link IconButton}; the caller chains the icon, the class that places it and any further
 * link attributes.
 */
export const IconButtonLink = <Msg>(h: Html.H<Msg>, options: IconButtonLinkOptions) => {
  return h.a.attr('href', options.props.href).attrs(lookAttributes(options.props));
};
