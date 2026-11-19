import type { Handle } from 'remix/component';

import { previewSizes } from '@/features/results/model/result-display';
import { ResultFigureCaption } from '@/features/results/ui/result-figure-caption';
import { DETAIL_PREVIEW_WIDTH, previewImageUrl, previewSourceSet } from '@/shared/lib/preview-images';

import styles from '@/features/results/ui/result-figure.module.css';

/**
 * Props of {@link ResultFigure}: the preview's base URL, the image's width and height, and its format and file size.
 */
interface ResultFigureProps {
  readonly format: string;
  readonly height: number;
  readonly previewBase: string;
  readonly size: string;
  readonly width: number;
}

/**
 * The responsive preview, sized to its native aspect ratio and width through the `--image-aspect` and
 * `--image-width` custom properties, with its format and file size.
 */
export const ResultFigure = (handle: Handle<ResultFigureProps>) => {
  return () => {
    const { props } = handle;

    return (
      <figure class={styles.figure}>
        <div class={styles.preview}>
          <img
            alt="Your completed FLUX person composition"
            class={styles.image}
            fetchpriority="high"
            height={props.height}
            sizes={previewSizes(props.width, props.height)}
            src={previewImageUrl(props.previewBase, DETAIL_PREVIEW_WIDTH)}
            srcset={previewSourceSet(props.previewBase)}
            style={{ '--image-aspect': (props.width / props.height).toFixed(6), '--image-width': `${props.width}px` }}
            width={props.width}
          />
        </div>
        <ResultFigureCaption format={props.format} size={props.size} />
      </figure>
    );
  };
};
