import type { Handle } from 'remix/component';

import { classNames } from '#src/lib/class-names.ts';

import styles from '#src/components/skeleton/skeleton.module.css';

/**
 * The form of a {@link Skeleton}: a line of text, a heading, a pill-shaped control or a rounded block.
 */
type SkeletonForm = 'block' | 'heading' | 'line' | 'pill';

/**
 * How much of its row a {@link Skeleton} fills.
 */
export type SkeletonWidth = 'full' | 'half' | 'third' | 'wide';

/**
 * Props of {@link Skeleton}: its form, how much of its row it fills, and the class that places it.
 */
interface SkeletonProps {
  readonly class?: string;
  readonly form: SkeletonForm;
  readonly width?: SkeletonWidth;
}

/**
 * A placeholder in the form of content that is still loading, swept by a sheen that runs across every skeleton of the
 * page in unison; decorative, so the status beside it names what loads.
 */
export const Skeleton = (handle: Handle<SkeletonProps>) => {
  return () => {
    const { props } = handle;

    return <span aria-hidden="true" class={classNames(styles.skeleton, styles[props.form], styles[props.width ?? 'full'], props.class)} />;
  };
};
