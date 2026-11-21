import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

import styles from '#src/shared/ui/studio-brand/studio-brand.module.css';

/**
 * The FLUX wordmark linking to the generations library.
 */
export const StudioBrand = () => {
  return () => {
    return (
      <a aria-label="FLUX Person Compose Studio home" class={styles.brand} data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
        <span class={styles.word}>
          FLUX
          <span aria-hidden="true" class={styles.arrow}>
            ↗
          </span>
        </span>
        <span class={styles.caption}>Person Compose Studio</span>
      </a>
    );
  };
};
