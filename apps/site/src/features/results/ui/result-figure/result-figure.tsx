import type { Handle } from 'remix/component';

import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/result-figure/result-figure.module.css';

/**
 * Props of {@link ResultFigure}: the presented preview URL and the image's width and height.
 */
interface ResultFigureProps {
  readonly height: number;
  readonly previewUrl: string;
  readonly width: number;
}

/**
 * The responsive preview on its stage, at the image's native aspect ratio and width.
 */
export const ResultFigure = (handle: Handle<ResultFigureProps>) => {
  return () => {
    const { props } = handle;

    return (
      <figure class={styles.figure}>
        <PreviewImage alt="Your completed FLUX person composition" height={props.height} src={props.previewUrl} variant="result" width={props.width} />
      </figure>
    );
  };
};
