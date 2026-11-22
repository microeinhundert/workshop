import { Match } from 'effect';
import type { Handle, Props, RemixNode } from 'remix/component';

import { classNames } from '#src/lib/class-names.ts';

import styles from '#src/components/button/button.module.css';

/**
 * How a button looks: a filled primary, outlined secondary or destructive danger button, or an underlined text button.
 */
type ButtonVariant = 'danger' | 'primary' | 'secondary' | 'text';

/**
 * What every button takes besides its element's attributes: its look, whether it fills its row with the label and
 * icon at either end, and the class that places it.
 */
interface ButtonLook {
  readonly class?: string | undefined;
  readonly variant: ButtonVariant;
  readonly wide?: boolean | undefined;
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
    const { class: placement, variant, wide, ...attributes } = handle.props;

    return (
      <button
        {...attributes}
        class={buttonClass({
          class: placement,
          variant,
          wide,
        })}
      />
    );
  };
};

/**
 * A link that looks like a button of the Studio design system; every other prop is passed to the `<a>` element.
 */
export const ButtonLink = (handle: Handle<ButtonLinkProps>) => {
  return () => {
    const { children, class: placement, variant, wide, ...attributes } = handle.props;

    return (
      <a
        {...attributes}
        class={buttonClass({
          class: placement,
          variant,
          wide,
        })}
      >
        {children}
      </a>
    );
  };
};
