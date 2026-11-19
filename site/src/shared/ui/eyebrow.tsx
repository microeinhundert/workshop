import type { Handle } from 'remix/component';

import { classNames } from '@/shared/ui/class-names';

import styles from '@/shared/ui/eyebrow.module.css';

/**
 * Props of {@link Eyebrow}: its text, whether it uses the smaller size at every width, and the class that places it.
 */
interface EyebrowProps {
  readonly class?: string;
  readonly compact?: boolean;
  readonly text: string;
}

/**
 * The small capitalized line that introduces a heading.
 */
export const Eyebrow = (handle: Handle<EyebrowProps>) => {
  return () => {
    const { props } = handle;

    return <p class={classNames(styles.eyebrow, props.compact === true ? styles.compact : undefined, props.class)}>{props.text}</p>;
  };
};
