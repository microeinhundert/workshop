import { PrivacyDot } from '@studio/ui/components/privacy-dot.tsx';
import type { Handle } from 'remix/component';

import styles from '#src/features/results/ui/result-figure-caption.module.css';

/**
 * Props of {@link ResultFigureCaption}: the image's format and file size.
 */
interface ResultFigureCaptionProps {
  readonly format: string;
  readonly size: string;
}

/**
 * The caption below the preview, naming the model, the image format and its file size.
 */
export const ResultFigureCaption = (handle: Handle<ResultFigureCaptionProps>) => {
  return () => {
    return (
      <figcaption class={styles.caption}>
        <span class={styles.credit}>
          <PrivacyDot />
          BFL FLUX 3 Image
        </span>
        <span>
          {handle.props.format} <span class={styles.separator}>/</span> {handle.props.size}
        </span>
      </figcaption>
    );
  };
};
