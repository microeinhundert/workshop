import { ButtonLink } from '@studio/ui/components/button/button.tsx';
import { PageHeading } from '@studio/ui/components/page-heading/page-heading.tsx';
import type { Handle } from 'remix/component';

import type { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { FavoriteToggle } from '#src/features/generations/ui/favorite-toggle/favorite-toggle.tsx';

import styles from '#src/features/results/ui/result-heading/result-heading.module.css';

/**
 * Props of {@link ResultHeading}: the image's format, the URL that downloads the original and the generation its star
 * marks.
 */
interface ResultHeadingProps {
  readonly downloadHref: string;
  readonly format: string;
  readonly generation: typeof FavoriteStateSchema.Type;
}

/**
 * The page heading with the star and the download button for the original image.
 */
export const ResultHeading = (handle: Handle<ResultHeadingProps>) => {
  return () => {
    const { props } = handle;

    return (
      <PageHeading compact eyebrow="THE FINISHED FRAME" intro="Preview the full image, or save a copy." title="Your composition">
        <div class={styles.actions}>
          <FavoriteToggle generation={props.generation} />
          <ButtonLink class={styles.download} download href={props.downloadHref} variant="primary">
            <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24">
              <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" />
            </svg>
            Download {props.format}
          </ButtonLink>
        </div>
      </PageHeading>
    );
  };
};
