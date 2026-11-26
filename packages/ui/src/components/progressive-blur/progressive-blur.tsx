import type { Handle } from 'remix/component';

import { classNames } from '#src/lib/class-names.ts';

import styles from '#src/components/progressive-blur/progressive-blur.module.css';

/**
 * Props of {@link ProgressiveBlur}: the class that places and sizes it, and the edge it is strongest at (`top` unless
 * named).
 */
interface ProgressiveBlurProps {
  readonly class?: string;
  readonly edge?: 'bottom' | 'top';
}

/**
 * A blur and a tint over what lies beneath, strongest at one edge and fading out towards the other. It is decoration:
 * hidden from assistive technology and transparent to the pointer. Its owner places and sizes it through `class`.
 */
export const ProgressiveBlur = (handle: Handle<ProgressiveBlurProps>) => {
  return () => {
    const { edge = 'top' } = handle.props;

    return <div aria-hidden="true" class={classNames(styles.blur, handle.props.class)} data-edge={edge} />;
  };
};
