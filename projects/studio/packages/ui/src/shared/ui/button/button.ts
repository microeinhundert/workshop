import { Button, type ButtonProps } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { Match } from 'effect';

import styles from '#src/shared/ui/button/button.module.css';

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
 * Props of {@link ButtonControl}: its look and the kit button's disabled state and type.
 */
export interface ButtonControlProps extends ButtonLook, ButtonProps {}

/**
 * Props of {@link ButtonLink}: its look and where it leads.
 */
export interface ButtonLinkProps extends ButtonLook {
  readonly href: string;
}

/**
 * The class tokens of a button with the given look, for `.class(...)`.
 */
const buttonClass = (look: ButtonLook) => {
  return Match.value(look.variant).pipe(
    Match.when('text', () => {
      return [styles.text];
    }),
    Match.whenOr('danger', 'primary', 'secondary', (variant) => {
      return [styles.button, styles[variant], look.isWide === true && styles.wide];
    }),
    Match.exhaustive,
  );
};

/**
 * Options of {@link ButtonControl}.
 */
export interface ButtonControlOptions<Msg> {
  /**
   * The message a press sends.
   */
  readonly onPress?: Msg;
  /**
   * The props of the button.
   */
  readonly props: ButtonControlProps;
}

/**
 * A button of the Studio design system on the kit's `Button`: a press sends `onPress`, and a disabled button may stay
 * focusable. The caller chains its label, the class that places it and any further attributes.
 */
export const ButtonControl = <Msg>(h: Html.H<Msg>, options: ButtonControlOptions<Msg>) => {
  return Button(h, {
    onPress: options.onPress,
    props: options.props,
  }).class(...buttonClass(options.props));
};

/**
 * Options of {@link ButtonLink}.
 */
export interface ButtonLinkOptions {
  /**
   * The props of the link.
   */
  readonly props: ButtonLinkProps;
}

/**
 * A link that looks like a {@link ButtonControl}; the caller chains its label, the class that places it and any further
 * link attributes.
 */
export const ButtonLink = <Msg>(h: Html.H<Msg>, options: ButtonLinkOptions) => {
  return h.a.attr('href', options.props.href).class(...buttonClass(options.props));
};
