import { type ButtonProps, Button as KitButton } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';

import styles from '#src/primitives/icon-button/icon-button.module.css';

/**
 * How an icon button or icon button link looks and is named: the label that names it, since it shows only its icon,
 * its size, and whether it destroys something.
 */
export interface IconButtonLook {
  readonly label: string;
  readonly size?: 'large';
  readonly tone?: 'danger';
}

/**
 * Options of {@link IconButton}: its look, the kit button's disabled state and type, and the message a press sends.
 */
export interface IconButtonOptions<Msg> extends IconButtonLook {
  readonly onPress?: Msg;
  readonly props?: ButtonProps;
}

/**
 * Options of {@link IconButtonLink}: its look and where it leads.
 */
export interface IconButtonLinkOptions extends IconButtonLook {
  readonly href: string;
}

/**
 * The name and classes of an icon button with the given look: its label names it for screen readers and as its
 * tooltip.
 */
const lookAttributes = (look: IconButtonLook) => {
  return {
    'aria-label': look.label,
    class: Html.classNames(styles.button, look.tone === 'danger' && styles.danger, look.size === 'large' && styles.large),
    title: look.label,
  };
};

/**
 * A round lens of glass holding only an icon, on the kit's `Button`: a press sends `onPress`. The caller chains the
 * icon, the class that places it and any further attributes.
 */
export const IconButton = <Msg>(h: Html.H<Msg>, options: IconButtonOptions<Msg>) => {
  return KitButton(h, {
    onPress: options.onPress,
    props: options.props,
  }).attrs(lookAttributes(options));
};

/**
 * A link that looks like an {@link IconButton}; the caller chains the icon, the class that places it and any further
 * link attributes.
 */
export const IconButtonLink = <Msg>(h: Html.H<Msg>, options: IconButtonLinkOptions) => {
  return h.a.attr('href', options.href).attrs(lookAttributes(options));
};
