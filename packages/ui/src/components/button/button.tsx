import { Match, Struct } from 'effect';
import type { Handle, Props, RemixNode } from 'remix/component';

import { classNames } from '#src/lib/class-names.ts';

import styles from '#src/primitives/button/button.module.css';

/**
 * How a button looks: a filled primary, outlined secondary or destructive danger button, or an underlined text button.
 */
type ButtonVariant = 'danger' | 'primary' | 'secondary' | 'text';

/**
 * What every button takes besides its element's attributes: its look, whether it fills its row with the label and
 * icon at either end, and the class that places it.
 */
interface ButtonLook {
  readonly class?: string;
  readonly variant: ButtonVariant;
  readonly wide?: boolean;
}

/**
 * Props of {@link ButtonLink}: its look, target and label, plus the link attributes Studio pages use.
 */
interface ButtonLinkProps extends ButtonLook {
  readonly children?: RemixNode;
  readonly 'data-rmx-prefetch'?: 'intent';
  readonly download?: boolean;
  readonly href: string;
  readonly id?: string;
  readonly rel?: string;
  readonly target?: string;
}

/**
 * The classes of a button with the given look.
 */
const buttonClass = (look: ButtonLook) => {
  return Match.value(look.variant).pipe(
    Match.when('text', () => {
      return classNames(styles.text, look.class);
    }),
    Match.orElse((variant) => {
      return classNames(
        styles.button,
        styles[variant],
        {
          [styles.wide]: look.wide,
        },
        look.class,
      );
    }),
  );
};

/**
 * A button of the Studio design system; every other prop is passed to the `<button>` element.
 */
export const Button = (handle: Handle<ButtonLook & Omit<Props<'button'>, 'class'>>) => {
  return () => {
    const attributes = Struct.omit(handle.props, ['class', 'variant', 'wide']);

    return <button {...attributes} class={buttonClass(Struct.pick(handle.props, ['class', 'variant', 'wide']))} />;
  };
};

/**
 * A link that looks like a button of the Studio design system; every other prop is passed to the `<a>` element.
 */
export const ButtonLink = (handle: Handle<ButtonLinkProps>) => {
  return () => {
    const { children } = handle.props;
    const attributes = Struct.omit(handle.props, ['children', 'class', 'variant', 'wide']);

    return (
      <a {...attributes} class={buttonClass(Struct.pick(handle.props, ['class', 'variant', 'wide']))}>
        {children}
      </a>
    );
  };
};
