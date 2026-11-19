import { studioRoutes } from '@/shared/routes/studio-routes';

import styles from '@/shared/ui/page-footer.module.css';

/**
 * The footer linking back to the generations collection.
 */
export const PageFooter = () => {
  return () => {
    return (
      <footer class={styles.footer}>
        <span>FLUX Person Compose Studio</span>
        <a data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
          Back to your collection ↑
        </a>
      </footer>
    );
  };
};
