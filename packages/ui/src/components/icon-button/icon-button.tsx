import { Struct } from 'effect';
import type { Handle, MixInput, Props, RemixNode } from 'remix/component';

import { classNames } from '#src/lib/class-names.ts';

import styles from '#src/primitives/icon-button/icon-button.module.css';

/**
 * What every icon button takes besides its element's attributes: the label that names it, since it shows only its
 * icon, its size, whether it destroys something, and the class that places it.
 */
interface IconButtonLook {
  readonly class?: string;
  readonly label: string;
  readonly size?: 'large';
  readonly tone?: 'danger';
}

/**
 * Props of {@link IconButtonLink}: its look, target and icon, plus the link attributes Studio pages use.
 */
interface IconButtonLinkProps extends IconButtonLook {
  readonly children?: RemixNode;
  readonly 'data-rmx-prefetch'?: 'intent';
  readonly href: string;
  readonly id?: string;
  readonly mix?: MixInput<HTMLAnchorElement>;
}

/**
 * The props an icon button reads itself; every other prop goes to its element.
 */
const LOOK_KEYS = ['class', 'label', 'size', 'tone'] satisfies readonly (keyof IconButtonLook)[];

/**
 * The classes of an icon button with the given look.
 */
const iconButtonClass = (look: IconButtonLook) => {
  return classNames(
    styles.button,
    {
      [styles.danger]: look.tone === 'danger',
      [styles.large]: look.size === 'large',
    },
    look.class,
  );
};

/**
 * A round lens of glass holding only an icon, named by its label for screen readers and as its tooltip; every other
 * prop is passed to the `<button>` element.
 */
export const IconButton = (handle: Handle<IconButtonLook & Omit<Props<'button'>, 'aria-label' | 'class' | 'title'>>) => {
  return () => {
    const { label } = handle.props;
    const attributes = Struct.omit(handle.props, LOOK_KEYS);

    return <button {...attributes} aria-label={label} class={iconButtonClass(Struct.pick(handle.props, LOOK_KEYS))} title={label} />;
  };
};

/**
 * A link that looks like an {@link IconButton}; every other prop is passed to the `<a>` element.
 */
export const IconButtonLink = (handle: Handle<IconButtonLinkProps>) => {
  return () => {
    const { children, label } = handle.props;
    const attributes = Struct.omit(handle.props, ['children', ...LOOK_KEYS]);

    return (
      <a {...attributes} aria-label={label} class={iconButtonClass(Struct.pick(handle.props, LOOK_KEYS))} title={label}>
        {children}
      </a>
    );
  };
};
