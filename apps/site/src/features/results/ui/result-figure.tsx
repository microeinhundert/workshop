import { PreviewImage } from '@studio/ui/components/preview-image.tsx';
import type { Handle } from 'remix/component';

import { ResultFigureCaption } from '#src/features/results/ui/result-figure-caption.tsx';

import styles from '#src/features/results/ui/result-figure.module.css';

/**
 * Props of {@link ResultFigure}: the presented preview URL, the image's width and height, and its format and file size.
 */
interface ResultFigureProps {
  readonly format: string;
  readonly height: number;
  readonly previewUrl: string;
  readonly size: string;
  readonly width: number;
}

/**
 * The responsive preview at the image's native aspect ratio and width, with its format and file size.
 */
export const ResultFigure = (handle: Handle<ResultFigureProps>) => {
  return () => {
    const { props } = handle;

    return (
      <figure class={styles.figure}>
        <div class={styles.preview}>
          <PreviewImage alt="Your completed FLUX person composition" height={props.height} src={props.previewUrl} variant="result" width={props.width} />
        </div>
        <ResultFigureCaption format={props.format} size={props.size} />
      </figure>
    );
  };
};
