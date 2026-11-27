import { type ButtonProps, Button as KitButton } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { Match } from 'effect';

import styles from '#src/primitives/button/button.module.css';

/**
 * How a button looks: a filled primary, outlined secondary or destructive danger button, or an underlined text button.
 */
export type ButtonVariant = 'danger' | 'primary' | 'secondary' | 'text';

/**
 * How a button or button link looks: its variant, and whether it fills its row with the label and icon at either end.
 */
export interface ButtonLook {
  readonly isWide?: boolean;
  readonly variant: ButtonVariant;
}

/**
 * Options of {@link Button}: its look, the kit button's disabled state and type, and the message a press sends.
 */
export interface ButtonOptions<Msg> extends ButtonLook {
  readonly onPress?: Msg;
  readonly props?: ButtonProps;
}

/**
 * Options of {@link ButtonLink}: its look and where it leads.
 */
export interface ButtonLinkOptions extends ButtonLook {
  readonly href: string;
}

/**
 * The classes of a button with the given look.
 */
const buttonClass = (look: ButtonLook) => {
  return Match.value(look.variant).pipe(
    Match.when('text', () => {
      return styles.text;
    }),
    Match.orElse((variant) => {
      return Html.classNames(styles.button, styles[variant], look.isWide === true && styles.wide);
    }),
  );
};

/**
 * A button of the Studio design system on the kit's `Button`: a press sends `onPress`, and a disabled button may stay
 * focusable. The caller chains its label, the class that places it and any further attributes.
 */
export const Button = <Msg>(h: Html.H<Msg>, options: ButtonOptions<Msg>) => {
  return KitButton(h, {
    onPress: options.onPress,
    props: options.props,
  }).class(buttonClass(options));
};

/**
 * A link that looks like a {@link Button}; the caller chains its label, the class that places it and any further link
 * attributes.
 */
export const ButtonLink = <Msg>(h: Html.H<Msg>, options: ButtonLinkOptions) => {
  return h.a.attr('href', options.href).class(buttonClass(options));
};
